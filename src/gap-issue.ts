import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { parse } from "yaml";
import { mustRun } from "./exec.js";
import { findGapCandidates } from "./gaps.js";
import { type Issue, blobLink, listIssues, requireRepo } from "./issues.js";
import { markedKind } from "./tool-marks.js";
import { isFilledString } from "./values.js";

/** A gap issue, as reference/gaps.md describes it. */
export interface Gap {
  /** The candidate's id, from world-check gaps. */
  id: string;
  question: string;
  /** What canon already says around the question. */
  context: string;
  /** Which priority rule applies, and what it links to. */
  why: string;
  /** What was assumed to keep working, if anything. */
  assumption?: string;
  affected: string[];
  /** Whether the primary medium needs it. */
  primary: boolean;
}

export type GapProblemCode = "gap-invalid-file" | "gap-unknown-candidate" | "gap-not-a-question" | "gap-missing-why" | "gap-missing-context" | "gap-affected-missing";

/** Read and check a gap file: its id must be a current candidate, and its affected canon must exist. */
export function readGap(worldDir: string, path: string): { gap: Gap } | { problems: { code: GapProblemCode; message: string }[] } {
  let data: unknown;
  try {
    data = parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { problems: [{ code: "gap-invalid-file", message: `${path} can't be read as YAML: ${String(error).split("\n")[0]}` }] };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { problems: [{ code: "gap-invalid-file", message: `${path} must be a YAML mapping.` }] };
  const g = data as Record<string, unknown>;
  const problems: { code: GapProblemCode; message: string }[] = [];
  const problem = (code: GapProblemCode, message: string) => problems.push({ code, message });
  if (!isFilledString(g.id) || !findGapCandidates(worldDir).some((c) => c.id === g.id)) {
    problem("gap-unknown-candidate", `"id" must be the id of a current candidate; run world-check gaps --json.`);
  }
  if (!isFilledString(g.question) || !g.question.trim().endsWith("?")) problem("gap-not-a-question", `"question" must be a question, ending in "?".`);
  if (!isFilledString(g.context)) problem("gap-missing-context", `"context" must say what canon already says around the question.`);
  if (!isFilledString(g.why)) problem("gap-missing-why", `"why" must say which priority rule applies, and link it.`);
  const affected = Array.isArray(g.affected) ? g.affected : [];
  const inWorld = (f: unknown) => isFilledString(f) && resolve(worldDir, f).startsWith(resolve(worldDir) + sep) && existsSync(resolve(worldDir, f));
  if (affected.length === 0 || !affected.every(inWorld)) problem("gap-affected-missing", `"affected" must list the canon files the answer changes, each in the world.`);
  if (problems.length) return { problems };
  return {
    gap: {
      id: (g.id as string).trim(),
      question: (g.question as string).trim(),
      context: (g.context as string).trim(),
      why: (g.why as string).trim(),
      ...(isFilledString(g.assumption) ? { assumption: g.assumption.trim() } : {}),
      affected: affected as string[],
      primary: g.primary === true,
    },
  };
}

export const gapMark = (id: string) => `<!-- gap: ${id} -->`;

export function gapBody(g: Gap): string {
  return [
    g.context,
    `**Why it matters:** ${g.why}`,
    ...(g.assumption ? [`**I assumed:** ${g.assumption}`] : []),
    `**Affected canon:** ${g.affected.map(blobLink).join(", ")}`,
    "Answer in a comment, then close the issue. The next sync writes it into canon.",
    gapMark(g.id),
  ].join("\n\n");
}

/** Whether the issue is the gap's and still in play: open, or closed with its answer not yet synced. */
export const gapInPlay = (issue: Issue, id: string) =>
  issue.body.includes(gapMark(id)) && (issue.state === "OPEN" || !issue.comments.some((c) => markedKind(c.body) === "synced"));

/**
 * Open the gap issue, unless one with the gap's id is still in play: open, or closed with its answer
 * not yet synced. A closed one whose answer is in canon is done; if the gap is back, it gets a new issue.
 */
export function openGap(worldDir: string, g: Gap): { number: number; url: string; created: boolean } {
  const repo = requireRepo(worldDir);
  const existing = listIssues(repo).find((i) => gapInPlay(i, g.id));
  if (existing) return { number: existing.number, url: existing.url, created: false };
  const labels = ["gap", ...(g.primary ? ["primary"] : [])].flatMap((l) => ["--label", l]);
  const url = mustRun("gh", ["issue", "create", "--repo", repo, "--title", g.question, ...labels, "--body", gapBody(g)], "open the issue").trim().split("\n").pop()!;
  return { number: Number(url.split("/").pop()), url, created: true };
}
