import { parse } from "yaml";
import { MOTIVATOR_SUBTYPES } from "./motivators.js";
import { PURPOSE_FIELDS, isAnswered } from "./purpose.js";

/** The seed doc world-explore writes and world-new starts from. Its format: reference/seed.md. */
export interface Seed {
  title: string;
  concept: string;
  /** The PURPOSE fields the exploration settled (primary_medium at least); the world-new interview asks for the rest. */
  purpose: Record<string, string | string[]>;
  motivators: { name: string; subtype: string; text: string }[];
  questions: string[];
}

export type SeedProblemCode =
  | "seed-missing-title"
  | "seed-missing-section"
  | "seed-duplicate-section"
  | "seed-concept-empty"
  | "seed-purpose-invalid"
  | "seed-motivator-invalid"
  | "seed-question-invalid";

export interface SeedProblem {
  code: SeedProblemCode;
  /** The 1-based line at fault, when there is one. */
  line?: number;
  message: string;
}

type Report = (code: SeedProblemCode, message: string, line?: number) => void;

export const SEED_SECTIONS = ["Concept", "Draft purpose", "Motivators", "Open questions"] as const;

/** A run of lines; `line` is the 1-based number of the first. */
interface Lines {
  line: number;
  lines: string[];
}

/** Which lines are inside fenced code: a fence closes only with the marker that opened it. */
function fencedLines(lines: string[]): boolean[] {
  let open: string | undefined;
  return lines.map((text) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
    if (marker && open === undefined) {
      open = marker;
      return true;
    }
    if (marker && open !== undefined && marker[0] === open[0] && marker.length >= open.length && /^\s*[`~]+\s*$/.test(text)) {
      open = undefined;
      return true;
    }
    return open !== undefined;
  });
}

/** The heading text of `level` (#, ## or ###) on an unfenced line. */
const heading = (text: string, fenced: boolean, level: number) =>
  fenced ? undefined : new RegExp(`^${"#".repeat(level)} (.+?)\\s*#*\\s*$`).exec(text)?.[1];

const blank = (lines: string[]) => lines.every((l) => !l.trim());
const trimmed = (lines: string[]) => lines.join("\n").trim();

function readPurpose(section: Lines, report: Report): Seed["purpose"] {
  const text = section.lines.join("\n");
  const blocks = [...text.matchAll(/^```ya?ml\s*\n([\s\S]*?)^```\s*$/gm)];
  const rest = text.replace(/^```ya?ml\s*\n[\s\S]*?^```\s*$/gm, "");
  if (blocks.length !== 1 || rest.trim()) {
    report("seed-purpose-invalid", "The draft purpose must be one ```yaml block of PURPOSE fields, and nothing else.", section.line);
    return {};
  }
  let data: unknown;
  try {
    data = parse(blocks[0][1]) ?? {};
  } catch (error) {
    report("seed-purpose-invalid", `The draft purpose isn't valid YAML: ${String(error).split("\n")[0]}`, section.line);
    return {};
  }
  if (typeof data !== "object" || Array.isArray(data)) {
    report("seed-purpose-invalid", "The draft purpose must be a mapping of PURPOSE fields.", section.line);
    return {};
  }
  const purpose: Seed["purpose"] = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const field = PURPOSE_FIELDS.find((f) => f.key === key);
    if (!field) report("seed-purpose-invalid", `"${key}" isn't a PURPOSE field; they are ${PURPOSE_FIELDS.map((f) => f.key).join(", ")}.`, section.line);
    else if (Array.isArray(value) !== (field.list === true) || !isAnswered(field, value)) {
      report("seed-purpose-invalid", `"${key}" must be ${field.list ? "a list of texts" : "one text"}.`, section.line);
    } else purpose[key] = value as string | string[];
  }
  if (!("primary_medium" in purpose) && !("primary_medium" in (data as object))) {
    report("seed-purpose-invalid", "The draft purpose needs the primary_medium: exploring settles it.", section.line);
  }
  return purpose;
}

function readMotivators(section: Lines, fenced: boolean[], report: Report): Seed["motivators"] {
  const parts: (Lines & { name: string })[] = [];
  section.lines.forEach((text, i) => {
    const name = heading(text, fenced[section.line + i], 3);
    if (name) parts.push({ name, line: section.line + 1 + i, lines: [] });
    else parts.at(-1)?.lines.push(text);
  });
  return parts.flatMap(({ name, line, lines }) => {
    const at = lines.findIndex((l) => /^Subtype:/i.test(l.trim()));
    const subtype = at < 0 ? "" : lines[at].trim().replace(/^Subtype:\s*/i, "").toLowerCase();
    const text = trimmed(lines.filter((_, i) => i !== at));
    if (!MOTIVATOR_SUBTYPES.includes(subtype)) report("seed-motivator-invalid", `Motivator "${name}" needs a line "Subtype: ${MOTIVATOR_SUBTYPES.join("|")}".`, line);
    else if (!text) report("seed-motivator-invalid", `Motivator "${name}" needs a description: what it is.`, line);
    else return [{ name, subtype, text }];
    return [];
  });
}

function readQuestions(section: Lines, report: Report): string[] {
  return section.lines.flatMap((text, i) => {
    const line = section.line + 1 + i;
    if (!text.trim()) return [];
    const item = /^\s*[-*+]\s+(.+?)\s*$/.exec(text)?.[1];
    if (item === undefined) report("seed-question-invalid", "Write each open question as a list item.", line);
    else if (!item.endsWith("?")) report("seed-question-invalid", `"${item}" isn't a question: end it with "?".`, line);
    else return [item];
    return [];
  });
}

/** Read a seed doc; problems name what doesn't follow reference/seed.md. */
export function readSeed(markdown: string): { seed: Seed } | { problems: SeedProblem[] } {
  const problems: SeedProblem[] = [];
  const report: Report = (code, message, line) => problems.push({ code, message, ...(line ? { line } : {}) });
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const fenced = fencedLines(lines);

  const title = lines.map((l, i) => heading(l, fenced[i], 1)).find((t) => t !== undefined);
  if (!title) report("seed-missing-title", "A seed doc starts with a # title: the world's working title.");
  const found = new Map<string, Lines>();
  let current: Lines | undefined;
  lines.forEach((text, i) => {
    const name = heading(text, fenced[i], 2)?.toLowerCase();
    if (name === undefined) return void current?.lines.push(text);
    if (found.has(name)) report("seed-duplicate-section", `"## ${heading(text, false, 2)}" is given twice: merge them.`, i + 1);
    current = { line: i + 1, lines: [] };
    if (!found.has(name)) found.set(name, current);
  });
  for (const name of SEED_SECTIONS) if (!found.has(name.toLowerCase())) report("seed-missing-section", `The seed doc needs a "## ${name}" section.`);

  const section = (name: (typeof SEED_SECTIONS)[number]) => found.get(name.toLowerCase());
  const concept = section("Concept");
  if (concept && blank(concept.lines)) report("seed-concept-empty", "The concept section is empty: say what the world is.", concept.line);
  const purpose = section("Draft purpose") ? readPurpose(section("Draft purpose")!, report) : {};
  const motivators = section("Motivators") ? readMotivators(section("Motivators")!, fenced, report) : [];
  const questions = section("Open questions") ? readQuestions(section("Open questions")!, report) : [];
  if (problems.length) return { problems };
  return { seed: { title: title!, concept: trimmed(concept!.lines), purpose, motivators, questions } };
}
