import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readBody, readCallouts } from "./body.js";
import { type Problem, type ProblemCode, formatProblem } from "./problems.js";
import { NON_ELEMENT_CANON_FOLDERS } from "./schema.js";
import { listFiles } from "./vault.js";

/**
 * The visual style bible: one file in visual/, its parts as ## sections. Layers (Global, Region: <name>)
 * and forms (Form: <name>) each hold one `> [!prompt]` block; a prompt is global + region + form + subject.
 * The format is reference/visual.md's.
 */
export const VISUAL_FOLDER = NON_ELEMENT_CANON_FOLDERS[0];
export const STYLE_BIBLE = `${VISUAL_FOLDER}/Style Bible.md`;
const STYLE_BIBLE_LINK = STYLE_BIBLE.replace(/\.md$/, "");
/** The creator's reference images, at the world's root: inspiration, each with a note of what they liked and where it went. Not canon. */
export const REFERENCE_IMAGES_FOLDER = "references";
/** Inside visual/: the locked references (a settled prompt + its chosen image), which are canon. */
export const LOCKED_REFERENCES_FOLDER = `${VISUAL_FOLDER}/references`;
/** Inside visual/: the ignored scratch area for iteration rounds and the baselines the creator brings back. */
export const ITERATIONS_FOLDER = `${VISUAL_FOLDER}/iterations`;
export const HUB_FORM = "Concept Art";
export const SHAPE_LABELS = ["Proportions", "Silhouettes", "Edges", "Dimensions"] as const;
export const MATERIAL_LABELS = ["Base color", "Roughness", "Metallic"] as const;
/** The image files the tool reads: reference images and locked images. */
export const IMAGE_FILE = /\.(png|jpe?g|webp)$/i;

export interface Layer {
  /** "Global", the region's name or the form's name. */
  name: string;
  /** The ## heading, as written: "Region: The Fog Isles". */
  heading: string;
  /** 1-based line of the heading. */
  line: number;
  /** The prompt block's text, its lines joined; undefined when there isn't exactly one. */
  prompt?: string;
  /** The section's text other than its prompt block. */
  text: string[];
}

export interface Material {
  name: string;
  line: number;
  fields: Record<string, string>;
}

export interface StyleBible {
  global?: Layer;
  regions: Layer[];
  forms: Layer[];
  shape: Record<string, string>;
  materials: Material[];
  problems: Problem[];
}

const problem = (code: ProblemCode, field: string | undefined, line: number | undefined, message: string, file = STYLE_BIBLE): Problem => ({
  code,
  file,
  ...(field === undefined ? {} : { field }),
  ...(line === undefined ? {} : { line }),
  message,
});

/** Names that differ only in case, spacing or punctuation are one name, in any script: "Fog-Isles" is "fog isles". */
const nameKey = (name: string) => name.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const sameName = (a: string, b: string) => nameKey(a) === nameKey(b);

/** A section heading's identity: its kind and its name's key, so near-duplicates collide. */
const headingKey = (heading: string) => {
  const m = /^(Region|Form):\s*(.+)$/.exec(heading);
  return m ? `${m[1]}:${nameKey(m[2])}` : heading;
};

/** `- Label: value` list items, keyed by lower-cased label. */
function labelled(lines: string[]): Map<string, string> {
  const items = new Map<string, string>();
  for (const line of lines) {
    const m = /^\s*[-*+]\s+([^:]+):(.*)$/.exec(line);
    if (m) items.set(m[1].trim().toLowerCase(), m[2].trim());
  }
  return items;
}

/** A 0-to-1 value, read from the number it starts with: "0.85 (very rough)" is 0.85. */
const unitValue = (value: string) => {
  const m = /^(\d+(?:\.\d+)?|\.\d+)(?![\d.])/.exec(value);
  const n = m ? Number(m[1]) : NaN;
  return n >= 0 && n <= 1 ? n : undefined;
};

/** Parse the style bible and check its structure. */
export function readStyleBible(markdown: string): StyleBible {
  const body = readBody(markdown);
  const callouts = readCallouts(body).filter((c) => c.type === "prompt" && c.depth === 1);
  const h2 = body.lines.flatMap((l, i) => (/^## (.+)$/.exec(l) ? [{ heading: l.slice(3).trim(), index: i }] : []));
  const bible: StyleBible = { regions: [], forms: [], shape: {}, materials: [], problems: [] };
  const seen = new Set<string>();
  const seenMaterials = new Set<string>();

  h2.forEach(({ heading, index }, n) => {
    const end = h2[n + 1]?.index ?? body.lines.length;
    const line = index + 1;
    const lines = body.lines.slice(index + 1, end);
    if (seen.has(headingKey(heading))) {
      bible.problems.push(problem("visual-duplicate-section", heading, line, `${STYLE_BIBLE} has "## ${heading}" twice (names that differ only in case or punctuation are the same).`));
      return;
    }
    seen.add(headingKey(heading));

    const layer = /^(Region|Form):\s*(.+)$/.exec(heading);
    if (heading === "Global" || layer) {
      const prompts = callouts.filter((c) => c.start > index && c.start < end);
      const text = prompts[0]?.content.map((l) => l.trim()).filter(Boolean).join(" ") ?? "";
      if (prompts.length === 0 || text === "") {
        bible.problems.push(problem("visual-missing-prompt", heading, line, `"## ${heading}" has no prompt: add a "> [!prompt]" block with its text.`));
      } else if (prompts.length > 1) {
        bible.problems.push(problem("visual-extra-prompt", heading, line, `"## ${heading}" has ${prompts.length} prompt blocks; keep one.`));
      }
      const own = lines.filter((_, i) => !prompts.some((c) => index + 1 + i >= c.start && index + 1 + i < c.end));
      const entry: Layer = { name: layer ? layer[2].trim() : "Global", heading, line, ...(prompts.length === 1 && text ? { prompt: text } : {}), text: own };
      if (!layer) bible.global = entry;
      else (layer[1] === "Region" ? bible.regions : bible.forms).push(entry);
    } else if (heading === "Shape Language") {
      const items = labelled(lines);
      for (const label of SHAPE_LABELS) {
        const value = items.get(label.toLowerCase());
        if (value) bible.shape[label] = value;
        else bible.problems.push(problem("visual-shape-missing", label, line, `The shape language doesn't say its ${label.toLowerCase()}: add "- ${label}: ...".`));
      }
    } else if (heading === "Materials") {
      const h3 = lines.flatMap((l, i) => (/^### (.+)$/.exec(l) ? [{ name: l.slice(4).trim(), at: i }] : []));
      if (h3.length === 0) bible.problems.push(problem("visual-material-invalid", "Materials", line, `"## Materials" names no material: add a "### <name>" for each.`));
      h3.forEach(({ name, at }, k) => {
        const materialLine = index + 2 + at;
        if (seenMaterials.has(nameKey(name))) {
          bible.problems.push(problem("visual-duplicate-section", name, materialLine, `The material "${name}" is named twice (names that differ only in case or punctuation are the same).`));
          return;
        }
        seenMaterials.add(nameKey(name));
        const items = labelled(lines.slice(at + 1, h3[k + 1]?.at ?? lines.length));
        const fields: Record<string, string> = {};
        for (const label of MATERIAL_LABELS) {
          const value = items.get(label.toLowerCase()) ?? "";
          const ok = label === "Base color" ? value !== "" : unitValue(value) !== undefined;
          if (ok) fields[label] = value;
          else
            bible.problems.push(
              problem("visual-material-invalid", `${name}: ${label}`, materialLine, label === "Base color" ? `${name} has no base color.` : `${name}'s ${label.toLowerCase()} must start with a number from 0 to 1.`),
            );
        }
        for (const [label, value] of items) if (!MATERIAL_LABELS.some((l) => l.toLowerCase() === label)) fields[label[0].toUpperCase() + label.slice(1)] = value;
        bible.materials.push({ name, line: materialLine, fields });
      });
    } else {
      bible.problems.push(
        problem("visual-unknown-section", heading, line, `"## ${heading}" isn't a style bible section: use Global, Region: <name>, Shape Language, Materials or Form: <name>.`),
      );
    }
  });

  for (const required of ["Global", "Shape Language", "Materials", `Form: ${HUB_FORM}`]) {
    if (!seen.has(headingKey(required))) bible.problems.push(problem("visual-missing-section", required, undefined, `${STYLE_BIBLE} has no "## ${required}" section.`));
  }
  return bible;
}

export const styleBibleExists = (worldDir: string) => existsSync(join(worldDir, STYLE_BIBLE));
export const loadStyleBible = (worldDir: string) => readStyleBible(readFileSync(join(worldDir, STYLE_BIBLE), "utf8"));

/** The bible, if the world has one. */
export const styleBibleOf = (worldDir: string) => (styleBibleExists(worldDir) ? loadStyleBible(worldDir) : undefined);

/** The bible, when there is one world-check accepts; otherwise why there isn't, for a command to print. */
export function usableStyleBible(worldDir: string): StyleBible | { reason: string } {
  const bible = styleBibleOf(worldDir);
  if (!bible) return { reason: `${STYLE_BIBLE} doesn't exist: build the style bible first (the medium-visual skill).` };
  return bible.problems.length > 0 ? { reason: [`${STYLE_BIBLE} has problems; fix them first.`, ...bible.problems.map(formatProblem)].join("\n") } : bible;
}

/** The bible's headings a reference note may link: its ## sections and its materials. */
const anchors = (bible: StyleBible | undefined) =>
  new Set(bible ? [...[bible.global, ...bible.regions, ...bible.forms].flatMap((l) => (l ? [l.heading] : [])), "Shape Language", "Materials", ...bible.materials.map((m) => m.name)] : []);

/** The reference images in `files` (paths under references/), each with the note path it should have. */
const referenceImages = (files: string[]) => files.filter((f) => IMAGE_FILE.test(f)).map((image) => ({ image, note: image.replace(IMAGE_FILE, ".md") }));

/** The reference images that have no note yet: the ones the creator hasn't been asked about. */
export function unreviewedReferences(worldDir: string): string[] {
  const dir = join(worldDir, REFERENCE_IMAGES_FOLDER);
  if (!existsSync(dir)) return [];
  const files = listFiles(worldDir, dir);
  return referenceImages(files).filter(({ note }) => !files.includes(note)).map(({ image }) => image);
}

/**
 * A reference note: its own image is beside it (same name, an image extension), and each liked quality
 * ends with a link to the bible section it went into, or the note says "nothing".
 */
function checkReferenceNote(worldDir: string, file: string, files: string[], bible: StyleBible | undefined): Problem[] {
  const problems: Problem[] = [];
  if (!referenceImages(files).some(({ note }) => note === file)) {
    problems.push(problem("reference-missing-image", undefined, undefined, `${file} has no image of its own beside it (${file.replace(/\.md$/, "")}.png, .jpg or .webp).`, file));
  }
  const lines = readBody(readFileSync(join(worldDir, file), "utf8")).lines;
  const start = lines.findIndex((l) => l.trim() === "## Liked");
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  const liked =
    start < 0 ? [] : lines.slice(start + 1, end < 0 ? lines.length : end).flatMap((l, i) => (/^\s*[-*+]\s+\S/.test(l) ? [{ text: l.replace(/^\s*[-*+]\s+/, "").trim(), line: start + 2 + i }] : []));
  if (liked.length === 0) {
    problems.push(problem("reference-invalid-note", "Liked", undefined, `${file} lists nothing under "## Liked": each quality the creator liked, with the section it went to (or "nothing").`, file));
    return problems;
  }
  if (liked.length === 1 && liked[0].text.toLowerCase() === "nothing") return problems;
  const known = anchors(bible);
  for (const { text, line } of liked) {
    const m = /\[\[([^\]#|]+)#([^\]|]+)(?:\|[^\]]*)?\]\]\s*$/.exec(text);
    const target = m?.[1].trim().replace(/\.md$/, "");
    if (!(m && (target === STYLE_BIBLE_LINK || target === "Style Bible") && known.has(m[2].trim()))) {
      problems.push(
        problem("reference-unresolved-link", undefined, line, `${file}:${line}: "${text}" doesn't end with a link to a section of ${STYLE_BIBLE}, as [[${STYLE_BIBLE_LINK}#<section>]].`, file),
      );
    }
  }
  return problems;
}

/** world-check's visual part: the style bible, what's in the visual folder, and the reference notes. */
export function checkVisual(worldDir: string, bible: StyleBible | undefined): Problem[] {
  const problems = [...(bible?.problems ?? [])];
  const visual = join(worldDir, VISUAL_FOLDER);
  if (existsSync(visual)) {
    for (const f of listFiles(worldDir, visual)) {
      if (f === STYLE_BIBLE || [LOCKED_REFERENCES_FOLDER, ITERATIONS_FOLDER].some((s) => f.startsWith(`${s}/`))) continue;
      problems.push(problem("visual-unexpected-file", undefined, undefined, `${f} doesn't belong in ${VISUAL_FOLDER}/: it holds only ${STYLE_BIBLE}, locked references and iterations.`, f));
    }
  }
  const refs = join(worldDir, REFERENCE_IMAGES_FOLDER);
  if (existsSync(refs)) {
    const files = listFiles(worldDir, refs);
    for (const note of files.filter((f) => f.endsWith(".md"))) problems.push(...checkReferenceNote(worldDir, note, files, bible));
  }
  return problems;
}

export type Block = { layer: "global" | "subject"; text: string } | { layer: "region" | "form"; name: string; text: string };

/** The region's or form's name in assembled blocks; undefined when the prompt has no region. */
export const blockName = (blocks: Block[], layer: "region" | "form") => blocks.find((b): b is Extract<Block, { name: string }> => b.layer === layer)?.name;

/** global + region + form + subject, from a bible with no problems. Throws with what there is when the region or form isn't in it. */
export function assemblePrompt(bible: StyleBible, subject: string, region: string | undefined, form = HUB_FORM): Block[] {
  const pick = (kind: "region" | "form", list: Layer[], wanted: string) => {
    const found = list.find((l) => sameName(l.name, wanted));
    if (!found) throw new Error(`no ${kind} "${wanted}". ${kind === "region" ? "Regions" : "Forms"}: ${list.map((l) => l.name).join(", ") || "none"}.`);
    return found;
  };
  const regionLayer = region === undefined ? undefined : pick("region", bible.regions, region);
  const formLayer = pick("form", bible.forms, form);
  return [
    { layer: "global", text: bible.global!.prompt! },
    ...(regionLayer ? [{ layer: "region" as const, name: regionLayer.name, text: regionLayer.prompt! }] : []),
    { layer: "form", name: formLayer.name, text: formLayer.prompt! },
    { layer: "subject", text: subject.trim() },
  ];
}
