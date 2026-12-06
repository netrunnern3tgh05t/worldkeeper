import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { stringify } from "yaml";
import { readBody, readCallouts } from "./body.js";
import { readFrontmatter } from "./frontmatter.js";
import type { Problem, ProblemCode } from "./problems.js";
import { listFiles, noteName } from "./vault.js";
import { type Block, HUB_FORM, IMAGE_FILE, LOCKED_REFERENCES_FOLDER, STYLE_BIBLE, type StyleBible, assemblePrompt, blockName, sameName } from "./visual.js";

/**
 * A locked reference: a settled prompt and the image the creator chose for it, canon under visual/references/.
 * `<Name>.md` holds its subject, form, region (if any), the locked concept art it came from (derived forms),
 * and the assembled prompt as one `> [!prompt]` block; `<Name>.png|.jpg|.webp` beside it is the image.
 */
export interface LockedReference {
  name: string;
  /** The note, relative to the world. */
  file: string;
  /** The images of its name beside it, relative to the world: exactly one when the reference is whole. */
  images: string[];
  subject?: string;
  form?: string;
  region?: string;
  from?: string;
  prompt?: string;
}

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : undefined);
const stem = (file: string) => file.replace(/\.[^./]+$/, "");
const isConceptArt = (ref: LockedReference) => ref.form !== undefined && sameName(ref.form, HUB_FORM);

const problem = (code: ProblemCode, field: string | undefined, message: string, file: string): Problem => ({
  code,
  file,
  ...(field === undefined ? {} : { field }),
  message,
});

/** Each locked note's parts, from the files in visual/references/. */
function readLocked(worldDir: string, files: string[]): LockedReference[] {
  return files
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const markdown = readFileSync(join(worldDir, file), "utf8");
      const front = readFrontmatter(markdown);
      const fields = "fields" in front ? front.fields : {};
      const prompts = readCallouts(readBody(markdown)).filter((c) => c.type === "prompt" && c.depth === 1);
      const prompt = prompts.length === 1 ? prompts[0].content.join("\n").trim() : "";
      return {
        name: noteName(file),
        file,
        images: files.filter((f) => IMAGE_FILE.test(f) && stem(f) === stem(file)),
        subject: text(fields.subject),
        form: text(fields.form),
        region: text(fields.region),
        from: text(fields.from),
        ...(prompt ? { prompt } : {}),
      };
    });
}

/** The world's locked references, read from visual/references/. */
export function lockedReferences(worldDir: string): LockedReference[] {
  const dir = join(worldDir, LOCKED_REFERENCES_FOLDER);
  return existsSync(dir) ? readLocked(worldDir, listFiles(worldDir, dir)) : [];
}

/**
 * The locked concept art a derived form starts from: `from` must name a locked Concept Art piece with its image.
 * Throws with what to do instead: lock concept art first, or name one.
 */
export function derivedSource(refs: LockedReference[], form: string, from: string | undefined): LockedReference & { image: string } {
  const concept = refs.filter((r) => isConceptArt(r) && r.images.length === 1);
  if (concept.length === 0) throw new Error(`${form} is a derived form, and there is no locked concept art yet: iterate a ${HUB_FORM} piece and lock it first (world-lock).`);
  const source = from === undefined ? undefined : concept.find((r) => sameName(r.name, from));
  if (!source) {
    const named = from === undefined ? "" : `"${from}" isn't a locked ${HUB_FORM} piece with its image. `;
    throw new Error(`${named}${form} is a derived form: name the locked concept art it starts from with --from (one of ${concept.map((r) => `"${r.name}"`).join(", ")}).`);
  }
  return { ...source, image: source.images[0] };
}

/** world-check's part for visual/references/: notes and images in pairs, names the bible knows, derived forms from concept art. */
export function checkLocked(worldDir: string, bible: StyleBible | undefined): Problem[] {
  const dir = join(worldDir, LOCKED_REFERENCES_FOLDER);
  if (!existsSync(dir)) return [];
  const files = listFiles(worldDir, dir);
  const refs = readLocked(worldDir, files);
  const problems: Problem[] = [];
  for (const file of files) {
    if (IMAGE_FILE.test(file) && !files.includes(`${stem(file)}.md`)) {
      problems.push(problem("locked-missing-note", undefined, `${file} has no note beside it (${stem(file)}.md): a locked image is canon only with the prompt it was settled with.`, file));
    } else if (!IMAGE_FILE.test(file) && !file.endsWith(".md")) {
      problems.push(problem("visual-unexpected-file", undefined, `${file} doesn't belong in ${LOCKED_REFERENCES_FOLDER}/: it holds locked notes and their images.`, file));
    }
    const ref = refs.find((r) => r.file === file);
    if (!ref) continue;
    if (ref.images.length === 0) problems.push(problem("locked-missing-image", undefined, `${file} has no image of its own beside it (${ref.name}.png, .jpg or .webp).`, file));
    if (ref.images.length > 1) problems.push(problem("locked-invalid-note", "image", `${file} has ${ref.images.length} images of its name (${ref.images.join(", ")}); keep the one that was locked.`, file));
    for (const field of ["subject", "form"] as const) {
      if (!ref[field]) problems.push(problem("locked-invalid-note", field, `${file} has no ${field}: a locked reference records its subject, its form and the prompt it was settled with.`, file));
    }
    if (!ref.prompt) problems.push(problem("locked-invalid-note", "prompt", `${file} needs exactly one "> [!prompt]" block, holding the prompt it was settled with.`, file));
    const known = (kind: "form" | "region", name: string | undefined, layers: { name: string }[] | undefined) => {
      if (name === undefined || layers?.some((l) => sameName(l.name, name))) return;
      const why = bible ? `the style bible has no "## ${kind === "form" ? "Form" : "Region"}: ${name}"` : `there is no ${STYLE_BIBLE} to find its ${kind} in`;
      problems.push(problem("locked-unknown-name", kind, `${file}: ${why}.`, file));
    };
    known("form", ref.form, bible?.forms);
    known("region", ref.region, bible?.regions);
    if (ref.form && !isConceptArt(ref) && !(ref.from && refs.some((r) => isConceptArt(r) && sameName(r.name, ref.from!)))) {
      problems.push(problem("locked-derived-without-concept-art", "from", `${file} is a ${ref.form}, a derived form: its "from" must name a locked ${HUB_FORM} piece in ${LOCKED_REFERENCES_FOLDER}/.`, file));
    }
  }
  return problems;
}

/** The prompt as a callout block: each line quoted, blank lines kept as ">". */
const asCallout = (prompt: string) => ["> [!prompt]", ...prompt.split("\n").map((l) => (l ? `> ${l}` : ">"))].join("\n");

/** Why a name can't be a file name on every OS a world is opened on (Windows is the strictest), or undefined. */
function badFileName(name: string): string | undefined {
  if (!/^[^/\\:*?"<>|#^[\]]+$/.test(name)) return 'leave out / \\ : * ? " < > | # ^ [ ]';
  if (/^[.\s]|[.\s]$/.test(name)) return "it can't start or end with a dot or a space";
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) return "Windows reserves it";
  return undefined;
}

export interface LockRequest {
  image: string;
  name: string;
  subject: string;
  region?: string;
  form?: string;
  from?: string;
}

/**
 * Lock an image as a reference: copy it into visual/references/<name> and write its note with the prompt
 * assembled from the (problem-free) bible. Throws, writing nothing, when it can't.
 */
export function lockReference(worldDir: string, bible: StyleBible, request: LockRequest): { note: string; image: string; blocks: Block[] } {
  const why = badFileName(request.name);
  if (why) throw new Error(`"${request.name}" can't be a reference's name: ${why}.`);
  const name = request.name;
  if (!existsSync(request.image) || !IMAGE_FILE.test(request.image)) throw new Error(`${request.image} isn't an image (.png, .jpg or .webp).`);
  const dir = join(worldDir, LOCKED_REFERENCES_FOLDER);
  const taken = existsSync(dir) ? listFiles(worldDir, dir).find((f) => sameName(noteName(stem(f)), name)) : undefined;
  if (taken) throw new Error(`the name "${name}" is taken in ${LOCKED_REFERENCES_FOLDER}/ (${taken}).`);
  const blocks = assemblePrompt(bible, request.subject, request.region, request.form);
  const form = blockName(blocks, "form")!;
  const region = blockName(blocks, "region");
  const from = sameName(form, HUB_FORM) ? undefined : derivedSource(lockedReferences(worldDir), form, request.from).name;
  const note = `${LOCKED_REFERENCES_FOLDER}/${name}.md`;
  const image = `${LOCKED_REFERENCES_FOLDER}/${name}${extname(request.image).toLowerCase()}`;
  const fields = { subject: request.subject.trim(), form, ...(region ? { region } : {}), ...(from ? { from } : {}) };
  mkdirSync(dir, { recursive: true });
  copyFileSync(request.image, join(worldDir, image));
  writeFileSync(join(worldDir, note), `---\n${stringify(fields)}---\n\n# ${name}\n\n${asCallout(blocks.map((b) => b.text).join("\n\n"))}\n`);
  return { note, image, blocks };
}
