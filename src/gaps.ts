import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readBody, readCallouts } from "./body.js";
import { canonElements } from "./canon-elements.js";
import { MOTIVATOR_SUBTYPES } from "./motivators.js";
import { LinkResolver, listFiles } from "./vault.js";

/**
 * A place canon leaves open that could become a gap issue. Which ones do is a judgement, made by
 * the rules in reference/gaps.md; this only finds them and says why they might matter.
 */
export interface GapCandidate {
  /** Stable across runs: `<file>#<heading>`, `<file>#spark:<question>` or `link:<name>`. Gap issues carry it, to find them again. */
  id: string;
  /**
   * empty-heading: a heading with nothing under it. hook-dependency: one a story motivator depends on.
   * dangling-link: a link to a note that doesn't exist. spark: a question in an element's sparks.
   */
  reason: "empty-heading" | "hook-dependency" | "dangling-link" | "spark";
  file?: string;
  heading?: string;
  /** 1-based line of the heading. */
  line?: number;
  question?: string;
  /** For a dangling link: what it points at, as first written. */
  target?: string;
  /** The motivators that depend on it. Always empty for a spark: whether anything depends on a spark is a judgement (reference/gaps.md). */
  hooks: string[];
  /** The other elements that link to it: to the heading itself, or (for a dangling link) to the missing note. */
  referenced_by: string[];
}

interface Link {
  target: string;
  heading?: string;
}

/** [[target#heading|alias]], but not ![[embeds]]: a missing image is an asset to make, not a question about the world. */
const LINK = /(?<!!)\[\[([^\]|]*?)\\?(?:\|[^\]]*)?\]\]/g;

function parseLinks(text: string): Link[] {
  return [...text.matchAll(LINK)].map((m) => {
    const [target, ...headings] = m[1].split("#");
    const heading = headings.at(-1)?.trim(); // [[Note#Part#Sub]] points at Sub
    return { target: target.trim(), ...(heading ? { heading } : {}) };
  });
}

/** Every string in a frontmatter value, however deep. */
const strings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];

/** Blank out text that renders as no content and holds no links: HTML comments, Templater tags, inline code. */
const blank = (text: string) => text.replace(/[^\n]/g, " ");
const quietText = (text: string) => text.replace(/<!--[\s\S]*?(?:-->|$)|<%[\s\S]*?%>/g, blank).replace(/(`+)[^`\n]*?\1/g, blank);

interface Heading {
  title: string;
  /** 0-based line index. */
  index: number;
  empty: boolean;
}

interface Body {
  lines: string[];
  headings: Heading[];
  sparks: { question: string; index: number }[];
}

const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const THEMATIC_BREAK = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;

/** An element's ## and deeper headings (each marked empty when nothing but blank lines, comments, rules and the sparks sits under it), and its sparks. */
function readElementBody(markdown: string): Body {
  const body = readBody(markdown);
  const callout = readCallouts(body).filter((c) => c.type === "sparks" && c.depth === 1).at(-1);
  const inSparks = (i: number) => callout !== undefined && i >= callout.start && i < callout.end;
  const lines = quietText(body.lines.join("\n")).split("\n").map((l, i) => (inSparks(i) ? "" : l));
  const all = lines.flatMap((line, index) => {
    const m = HEADING.exec(line);
    return m ? [{ title: m[2], level: m[1].length, index }] : [];
  });
  const headings = all
    .filter((h) => h.level >= 2)
    .map((h) => {
      const next = all.find((o) => o.index > h.index && o.level <= h.level)?.index ?? lines.length;
      const content = lines.slice(h.index + 1, next).filter((l) => l.trim() !== "" && !HEADING.test(l) && !THEMATIC_BREAK.test(l));
      return { title: h.title, index: h.index, empty: content.length === 0 };
    });
  const sparks = (callout?.content ?? []).flatMap((text, i) => {
    const question = /^\s*[-*+]\s+(.*\S)\s*$/.exec(text)?.[1];
    return question ? [{ question, index: callout!.start + 1 + i }] : [];
  });
  return { lines, headings, sparks };
}

/** One name per missing note, however it was spelled: [[Ghost.md]], [[ghost]] and [[old/Ghost]] are one. */
const missingKey = (target: string) => (target.split("/").pop() ?? target).replace(/\.md$/i, "").trim().toLowerCase();

/** The questions in an element's sparks callout, as world-check reads them. */
export const readSparks = (markdown: string) => readElementBody(markdown).sparks.map((s) => s.question);

export function findGapCandidates(worldDir: string): GapCandidate[] {
  const links = new LinkResolver(listFiles(worldDir));
  const elements = canonElements(worldDir).map(({ file, fields }) => {
    const body = readElementBody(readFileSync(join(worldDir, file), "utf8"));
    const all = [...strings(fields ?? {}).flatMap(parseLinks), ...parseLinks(body.lines.join("\n"))];
    const { type, subtype } = fields ?? {};
    const isHook = type === "story" && typeof subtype === "string" && MOTIVATOR_SUBTYPES.includes(subtype);
    return { file, body, links: all, isHook };
  });

  // Links to a heading of another element, and to notes that don't exist, with who makes them.
  const headingRefs = new Map<string, Set<string>>();
  const headingHooks = new Map<string, Set<string>>();
  const missing = new Map<string, { target: string; from: Set<string>; hooks: Set<string> }>();
  const add = (map: Map<string, Set<string>>, key: string, value: string) => map.set(key, (map.get(key) ?? new Set()).add(value));
  for (const e of elements) {
    for (const link of e.links) {
      if (!link.target) continue;
      if (!links.resolves(link.target)) {
        const key = missingKey(link.target);
        const entry = missing.get(key) ?? { target: link.target, from: new Set<string>(), hooks: new Set<string>() };
        entry.from.add(e.file);
        if (e.isHook) entry.hooks.add(e.file);
        missing.set(key, entry);
        continue;
      }
      const target = links.resolve(link.target, e.file);
      if (!target || !link.heading || target === e.file) continue;
      const key = `${target}#${link.heading.toLowerCase()}`;
      add(headingRefs, key, e.file);
      if (e.isHook) add(headingHooks, key, e.file);
    }
  }

  const sorted = (s: Set<string> | undefined) => [...(s ?? [])].sort();
  const inFiles = elements.flatMap((e) => {
    const seen = new Map<string, number>();
    const headings = e.body.headings
      .map((h) => {
        // The same heading twice in one file: "Notes", then "Notes (2)", so each has its own id.
        const n = (seen.get(h.title) ?? 0) + 1;
        seen.set(h.title, n);
        return { ...h, name: n === 1 ? h.title : `${h.title} (${n})` };
      })
      .filter((h) => h.empty)
      .map((h) => {
        const key = `${e.file}#${h.title.toLowerCase()}`;
        const hooks = e.isHook ? [e.file, ...sorted(headingHooks.get(key))] : sorted(headingHooks.get(key));
        return {
          at: h.index,
          candidate: {
            id: `${e.file}#${h.name}`,
            reason: hooks.length ? "hook-dependency" : "empty-heading",
            file: e.file,
            heading: h.name,
            line: h.index + 1,
            hooks: [...new Set(hooks)],
            referenced_by: sorted(headingRefs.get(key)),
          } satisfies GapCandidate,
        };
      });
    const sparks = e.body.sparks.map((s) => ({
      at: s.index,
      candidate: { id: `${e.file}#spark:${s.question}`, reason: "spark", file: e.file, question: s.question, hooks: [], referenced_by: [] } satisfies GapCandidate,
    }));
    return [...headings, ...sparks].sort((a, b) => a.at - b.at).map((c) => c.candidate as GapCandidate);
  });
  const dangling = [...missing.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, d]): GapCandidate => ({ id: `link:${key}`, reason: "dangling-link", target: d.target, hooks: sorted(d.hooks), referenced_by: sorted(d.from) }));
  return [...inFiles, ...dangling];
}

/** One readable line per candidate. */
export function formatCandidate(c: GapCandidate): string {
  const why = [
    c.reason === "hook-dependency" ? `hook-dependency: ${c.hooks.join(", ")}` : c.reason,
    ...(c.referenced_by.length ? [`referenced by ${c.referenced_by.join(", ")}`] : []),
  ].join("; ");
  return c.reason === "dangling-link" ? `  [[${c.target}]] (${why})` : `  ${c.id} (${why})`;
}
