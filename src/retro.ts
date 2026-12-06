import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { parse } from "yaml";
import { StepError, mustRun } from "./exec.js";
import { isFilledString } from "./values.js";

/** What the retro proposes: edits to the tool's skills, roles or references, with the reason and the run that showed the need. */
export interface Proposal {
  skill: string;
  reason: string;
  run: string;
  edits: { file: string; old: string; new: string }[];
}

export type RetroProblemCode =
  | "retro-invalid-file"
  | "retro-missing-reason"
  | "retro-missing-run"
  | "retro-unknown-skill"
  | "retro-no-edits"
  | "retro-file-not-allowed"
  | "retro-edit-not-found"
  | "retro-edit-empty";

export interface RetroProblem {
  code: RetroProblemCode;
  message: string;
}

/** The only folders a retro may change: the instructions agents read, never the code. */
export const RETRO_FOLDERS = ["skills", "agents", "reference"];

/** A proposal read from YAML, checked against the tool's files in `toolDir`. */
export function readProposal(text: string, toolDir: string): { proposal: Proposal } | { problems: RetroProblem[] } {
  let data: unknown;
  try {
    data = parse(text);
  } catch (error) {
    return { problems: [{ code: "retro-invalid-file", message: `The proposal isn't valid YAML: ${String(error).split("\n")[0]}` }] };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { problems: [{ code: "retro-invalid-file", message: "The proposal must be a YAML mapping." }] };
  const p = data as Record<string, unknown>;
  const problems: RetroProblem[] = [];
  const problem = (code: RetroProblemCode, message: string) => problems.push({ code, message });

  if (!isFilledString(p.reason)) problem("retro-missing-reason", `"reason" must say what went wrong or was awkward, and why the change fixes it.`);
  if (!isFilledString(p.run)) problem("retro-missing-run", `"run" must point to the run that showed the need: a commit, session log, issue or seed doc.`);
  const skills = existsSync(join(toolDir, "skills")) ? readdirSync(join(toolDir, "skills")) : [];
  if (!isFilledString(p.skill) || !skills.includes(p.skill)) problem("retro-unknown-skill", `"skill" must be one of the tool's skills: ${skills.join(", ")}.`);
  const edits = Array.isArray(p.edits) ? p.edits : [];
  if (edits.length === 0) problem("retro-no-edits", `"edits" must list at least one change: {file, old, new}.`);
  // Each edit is checked against the file as the edits before it left it.
  const texts = new Map<string, string>();
  for (const e of edits as Record<string, unknown>[]) {
    const file = isFilledString(e?.file) ? normalize(e.file).split("\\").join("/") : "";
    const path = join(toolDir, file);
    if (!RETRO_FOLDERS.some((f) => file.startsWith(`${f}/`)) || !existsSync(path) || !statSync(path).isFile()) {
      problem("retro-file-not-allowed", `${String(e?.file)}: a retro may only change existing files in ${RETRO_FOLDERS.map((f) => `${f}/`).join(", ")}.`);
      continue;
    }
    const text = texts.get(file) ?? readFileSync(path, "utf8");
    const old = typeof e.old === "string" ? e.old : "";
    const count = old ? text.split(old).length - 1 : 0;
    if (count !== 1) problem("retro-edit-not-found", `${file}: "old" must occur exactly once in the file as the edits before it leave it (found ${count} times).`);
    else if (typeof e.new !== "string" || e.new === old) problem("retro-edit-empty", `${file}: "new" must change the text.`);
    else texts.set(file, text.replace(old, () => e.new as string));
  }
  if (problems.length) return { problems };
  return { proposal: { skill: p.skill as string, reason: (p.reason as string).trim(), run: (p.run as string).trim(), edits: edits as Proposal["edits"] } };
}

/** Apply the edits, in order, to the tool's files in `toolDir`; the proposal must have been read against the same files. */
function applyEdits(proposal: Proposal, toolDir: string): void {
  for (const e of proposal.edits) {
    const path = join(toolDir, e.file);
    writeFileSync(path, readFileSync(path, "utf8").replace(e.old, () => e.new));
  }
}

/** The edits as a readable diff. */
export function renderDiff(proposal: Proposal): string {
  const lines = (prefix: string, text: string) => text.split("\n").map((l) => `${prefix}${l}`);
  return proposal.edits.map((e) => [`--- a/${e.file}`, `+++ b/${e.file}`, ...lines("-", e.old), ...lines("+", e.new)].join("\n")).join("\n");
}

/** A fresh branch name: retro/<skill>-<UTC yyyymmddHHMMSS>-<4 random hex digits>, so two retros never share one. */
export const retroBranch = (skill: string, now = new Date()) =>
  `retro/${skill}-${now.toISOString().replace(/[-:T]/g, "").slice(0, 14)}-${randomBytes(2).toString("hex")}`;

/** `owner/name`, the only form of tool repo world-retro-pr takes. */
export const isRepoSlug = (repo: string) => /^[\w.-]+\/[\w.-]+$/.test(repo);

export function prBody(proposal: Proposal): string {
  return [
    "Proposed by the retro role at the end of a skill run. Review it; nothing changes until you merge.",
    "",
    "## Why",
    "",
    proposal.reason,
    "",
    "## The run that showed the need",
    "",
    proposal.run,
  ].join("\n");
}

/**
 * Open the proposal as a PR on the tool repo: a fresh clone, the edits committed on a new retro/ branch,
 * that branch pushed, and a PR against the default branch. Nothing is pushed to the default branch,
 * and nothing is merged.
 */
export function openRetroPr(repo: string, text: string): { problems: RetroProblem[] } | { url: string; branch: string } {
  if (!isRepoSlug(repo)) throw new StepError(`the tool repo must be owner/name, not "${repo}"`);
  const scratch = mkdtempSync(join(tmpdir(), "world-retro-"));
  try {
    return openFromClone(repo, text, join(scratch, "tool"));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function openFromClone(repo: string, text: string, clone: string): { problems: RetroProblem[] } | { url: string; branch: string } {
  mustRun("gh", ["repo", "clone", repo, clone, "--", "--depth", "1", "-q"], `clone ${repo}`);
  const read = readProposal(text, clone);
  if ("problems" in read) return read;
  const { proposal } = read;
  const git = (args: string[], what: string) => mustRun("git", ["-C", clone, ...args], what).trim();
  const base = git(["rev-parse", "--abbrev-ref", "HEAD"], "read the default branch");
  const branch = retroBranch(proposal.skill);
  git(["switch", "-q", "-c", branch], "make the branch");
  applyEdits(proposal, clone);
  git(["add", "--", ...proposal.edits.map((e) => e.file)], "stage the edits");
  git(["-c", "user.name=world-tool retro", "-c", "user.email=retro@world-tool.invalid", "commit", "-q", "-m", `Retro: ${proposal.skill}\n\n${proposal.reason}`], "commit");
  git(["push", "-q", "origin", `HEAD:refs/heads/${branch}`], "push the branch");
  const title = `Retro: ${proposal.skill}: ${proposal.reason.split(/(?<=[.!?])\s/)[0].slice(0, 80)}`;
  const url = mustRun("gh", ["pr", "create", "--repo", repo, "--base", base, "--head", branch, "--title", title, "--body", prBody(proposal)], "open the PR").trim().split("\n").pop()!;
  return { url, branch };
}
