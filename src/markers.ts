import { splitFrontmatter } from "./frontmatter.js";
import { type Problem, problemAt } from "./problems.js";

/** Words that mark material as inferred or unconfirmed. Canon holds only what the creator confirmed. */
export const MARKER_WORDS = [
  "inferred",
  "inference",
  "unconfirmed",
  "unverified",
  "assumed",
  "assumption",
  "speculative",
  "speculation",
  "guess",
  "guessed",
  "placeholder",
  "tbd",
  "todo",
];

const WORDS = MARKER_WORDS.join("|");
const isMarkerWord = (value: unknown) => typeof value === "string" && MARKER_WORDS.includes(value.trim().toLowerCase());

/** Marker forms, chosen so in-world prose using the same words ("the priests assumed") is left alone. */
const MARKERS: RegExp[] = [
  // The bare word, or the word and a colon, in brackets: [inferred], (unconfirmed), [speculation: ...], > [!inferred].
  // Not "(assumed dead)", not a link text, not a wikilink such as [[Assumption Bay]].
  new RegExp(`(?<!\\[)[\\[(](?!\\[)\\s*!?\\s*(?:${WORDS})\\s*(?::[^\\])\\n]*)?[\\])]`, "i"),
  // #assumption
  new RegExp(`(?:^|\\s)#(?:${WORDS})\\b`, "i"),
  // TBD, TODO, FIXME in capitals.
  /\b(?:TBD|TODO|FIXME)\b/,
];

/** A marker word standing alone as a YAML value or list item. */
const MARKER_VALUE = new RegExp(`(?:^|[\\s\\[,:"'-])(?:${WORDS})(?:$|[\\s\\],"'])`, "i");

/** Frontmatter fields whose values say how settled an element is, so a marker word there is a marker. */
const SETTLEDNESS_FIELDS = ["status", "tags"];

/**
 * One problem for each line of an element that marks material as unconfirmed: anywhere in the
 * file, comments and code included, plus marker words as `status` or `tags` values.
 */
export function checkMarkers(file: string, markdown: string, fields: Record<string, unknown>): Problem[] {
  const lines = markdown.split(/\r?\n/);
  const marked = new Set<number>();
  lines.forEach((text, i) => {
    if (MARKERS.some((p) => p.test(text))) marked.add(i);
  });
  const { bodyStart } = splitFrontmatter(markdown);
  for (const key of SETTLEDNESS_FIELDS) {
    const value = fields[key];
    if (!(Array.isArray(value) ? value.some(isMarkerWord) : isMarkerWord(value))) continue;
    // Report the line holding the marker word, so a line the scan above already marked counts once.
    const keyLine = lines.findIndex((l, i) => i < bodyStart && l.startsWith(`${key}:`));
    const wordLine = lines.findIndex((l, i) => i >= keyLine && i < bodyStart && MARKER_VALUE.test(l));
    marked.add(Math.max(wordLine, keyLine, 0));
  }
  return [...marked]
    .sort((a, b) => a - b)
    .map((i) =>
      problemAt("inferred-marker", file, i + 1, "marks material as inferred or unconfirmed. Canon holds only confirmed material: move it into a gap ticket."),
    );
}
