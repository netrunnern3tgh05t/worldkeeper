import { realpathSync } from "node:fs";
import { exec, type ExecResult } from "./exec.js";
import { shellCommand } from "./shell.js";

export interface WorldLabel {
  name: string;
  color: string;
  description: string;
}

/** The labels every world repo's tickets use. Later skills add theirs here. */
export const WORLD_LABELS: readonly WorldLabel[] = [
  { name: "gap", color: "fbca04", description: "A question canon needs answered" },
  { name: "continuity", color: "d93f0b", description: "An answer that contradicts canon" },
  { name: "primary", color: "0e8a16", description: "A gap the primary medium needs answered" },
];

/** Whether the world folder is the top of its own git repo, not a folder inside some other repo. */
export function isOwnRepo(worldDir: string): boolean {
  const top = exec("git", ["-C", worldDir, "rev-parse", "--show-toplevel"]);
  return top.status === 0 && realpathSync(top.stdout.trim()) === realpathSync(worldDir);
}

/** https://github.com/o/r(.git), git@github.com:o/r.git, ssh://git@github.com:22/o/r.git; host case-insensitive. */
const GITHUB_REMOTE =
  /^(?:(?:https?|ssh|git):\/\/)?(?:[^@/\s]+@)?github\.com(?::\d+)?[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;

export type Origin = { kind: "none" } | { kind: "github"; repo: string } | { kind: "other"; url: string };

/** The world repo's origin remote: none, a GitHub repo as `owner/name`, or somewhere else. */
export function originOf(worldDir: string): Origin {
  if (!isOwnRepo(worldDir)) return { kind: "none" };
  const origin = exec("git", ["-C", worldDir, "remote", "get-url", "origin"]);
  if (origin.status !== 0) return { kind: "none" };
  const url = origin.stdout.trim();
  const match = GITHUB_REMOTE.exec(url);
  return match ? { kind: "github", repo: `${match[1]}/${match[2]}` } : { kind: "other", url };
}

export function githubRepoOf(worldDir: string): string | undefined {
  const origin = originOf(worldDir);
  return origin.kind === "github" ? origin.repo : undefined;
}

/** The names of a repo's labels, or the reason they can't be listed. */
export function labelsOf(repo: string): { names: string[] } | { error: string } {
  const result = exec("gh", ["label", "list", "--repo", repo, "--json", "name", "--limit", "500"]);
  if (result.status !== 0) return { error: (result.stderr || result.stdout).trim().split("\n")[0] };
  return { names: (JSON.parse(result.stdout) as { name: string }[]).map((l) => l.name) };
}

const labelArgs = (repo: string, label: WorldLabel) => [
  "label", "create", label.name, "--repo", repo, "--color", label.color, "--description", label.description, "--force",
];

/** Create or update a world label on the repo. */
export const ensureLabel = (repo: string, label: WorldLabel): ExecResult => exec("gh", labelArgs(repo, label));

/** The same, as a command the user can paste. */
export const labelCommand = (repo: string, label: WorldLabel) => shellCommand("gh", labelArgs(repo, label));
