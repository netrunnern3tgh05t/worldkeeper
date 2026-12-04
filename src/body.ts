import { splitFrontmatter } from "./frontmatter.js";

/**
 * An element's lines as Obsidian renders their structure: the frontmatter, %% comments %%
 * and fenced code blocks are blanked, so their text is ignored but line numbers stay true.
 */
export interface Body {
  lines: string[];
}

export interface Callout {
  /** Callout type, lower-cased: "secret" for `> [!secret]`. */
  type: string;
  /** Text after the type on the header line. */
  title: string;
  /** Blockquote depth of the header: 1 for `> [!x]`, 2 for `> > [!x]`. */
  depth: number;
  /** 0-based line index of the header. */
  start: number;
  /** 0-based line index just past the callout's last line. */
  end: number;
  /** The callout's content lines, without their `>` markers. */
  content: string[];
}

const blank = (text: string) => text.replace(/[^\n]/g, " ");
const COMMENT = /%%[\s\S]*?(?:%%|$)/g;
const FENCE = /^\s*(?:```|~~~)/;

export function readBody(markdown: string): Body {
  const lines = markdown.replace(COMMENT, blank).split(/\r?\n/);
  const { bodyStart } = splitFrontmatter(markdown);
  let inFence = false;
  return {
    lines: lines.map((line, i) => {
      if (i < bodyStart) return "";
      if (FENCE.test(line)) {
        inFence = !inFence;
        return "";
      }
      return inFence ? "" : line;
    }),
  };
}

/** A line's blockquote depth and the text after its `>` markers. List markers and indentation are allowed. */
function quoteOf(line: string): { depth: number; text: string } {
  const match = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?((?:>[ \t]?)+)(.*)$/.exec(line);
  return match ? { depth: match[1].split(">").length - 1, text: match[2] } : { depth: 0, text: line };
}

const HEADER = /^\[!([^\]\s]+)\][+-]?(.*)$/;

/**
 * Every callout in the body at any depth, in order. As in Obsidian, a callout header
 * must be the first line of its blockquote; the callout runs while lines stay at least that deep.
 */
export function readCallouts(body: Body): Callout[] {
  const quotes = body.lines.map(quoteOf);
  const callouts: Callout[] = [];
  quotes.forEach(({ depth, text }, i) => {
    const header = depth > 0 ? HEADER.exec(text) : null;
    if (!header || (quotes[i - 1]?.depth ?? 0) >= depth) return;
    let end = i + 1;
    while (end < quotes.length && quotes[end].depth >= depth) end++;
    callouts.push({
      type: header[1].toLowerCase(),
      title: header[2].trim(),
      depth,
      start: i,
      end,
      content: quotes.slice(i + 1, end).map((q) => q.text),
    });
  });
  return callouts;
}

/** Whether nothing but blank lines and block ids (`^id`) follows line `index`. */
export function onlyTrailingAfter(body: Body, index: number): boolean {
  return body.lines.slice(index).every((l) => l.trim() === "" || /^\^[\w-]+$/.test(l.trim()));
}
