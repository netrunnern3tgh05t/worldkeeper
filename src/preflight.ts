import { exec } from "./exec.js";
import { WORLD_LABELS, labelCommand, labelsOf, originOf } from "./github.js";
import { shellCommand } from "./shell.js";

export type PreflightCode =
  | "gh-missing"
  | "gh-unauthenticated"
  | "git-lfs-missing"
  | "no-github-remote"
  | "labels-missing"
  | "labels-unreadable";

export interface PreflightProblem {
  code: PreflightCode;
  message: string;
  /** Exactly what to run or do to fix it. */
  fix: string;
}

export interface PreflightReport {
  ok: boolean;
  /** The world repo's GitHub `owner/name`, when it has one. */
  repo?: string;
  problems: PreflightProblem[];
}

export const formatPreflightProblem = (p: PreflightProblem) => `  [${p.code}] ${p.message}\n    Fix: ${p.fix}`;

/** The problem for a world whose origin remote is somewhere other than GitHub, if it is. */
export function foreignOriginProblem(worldDir: string): PreflightProblem | undefined {
  const origin = originOf(worldDir);
  if (origin.kind !== "other") return undefined;
  return {
    code: "no-github-remote",
    message: `origin points at ${origin.url}, which is not on GitHub (or not a GitHub repo URL).`,
    fix: `Move it aside with: ${shellCommand("git", ["-C", worldDir, "remote", "rename", "origin", "old-origin"])}, then: ${shellCommand("world-publish", [worldDir, "<repo-name>"])}`,
  };
}

/**
 * Check that a world's tickets can live on GitHub: gh is installed and logged in, Git LFS is
 * installed, the repo has a GitHub remote, and the world labels exist. Never falls back to local tickets.
 */
export function preflight(worldDir: string): PreflightReport {
  const problems: PreflightProblem[] = [];
  const gh = exec("gh", ["--version"]);
  const ghReady = gh.status === 0 && exec("gh", ["auth", "status", "--hostname", "github.com"]).status === 0;
  if (gh.status === null) {
    problems.push({
      code: "gh-missing",
      message: "The GitHub CLI (gh) isn't installed.",
      fix: "Install it from https://cli.github.com (on Arch: sudo pacman -S github-cli), then run: gh auth login",
    });
  } else if (!ghReady) {
    problems.push({ code: "gh-unauthenticated", message: "gh isn't logged in to github.com.", fix: "Run: gh auth login" });
  }

  if (exec("git", ["lfs", "version"]).status !== 0) {
    problems.push({
      code: "git-lfs-missing",
      message: "Git LFS isn't installed, so locked images and 3D files can't be pushed.",
      fix: "Install it from https://git-lfs.com (on Arch: sudo pacman -S git-lfs).",
    });
  }

  const origin = originOf(worldDir);
  if (origin.kind === "other") {
    problems.push(foreignOriginProblem(worldDir)!);
  } else if (origin.kind === "none") {
    problems.push({
      code: "no-github-remote",
      message: "The world folder isn't a git repo with a GitHub remote called origin.",
      fix: `Publish it with: ${shellCommand("world-publish", [worldDir, "<repo-name>"])}`,
    });
  } else if (ghReady) {
    const labels = labelsOf(origin.repo);
    if ("error" in labels) {
      problems.push({
        code: "labels-unreadable",
        message: `Can't read the labels of ${origin.repo}: ${labels.error}`,
        fix: `Check that the repo exists and you can open it: ${shellCommand("gh", ["repo", "view", origin.repo])}`,
      });
    } else {
      const missing = WORLD_LABELS.filter((l) => !labels.names.includes(l.name));
      if (missing.length > 0) {
        problems.push({
          code: "labels-missing",
          message: `${origin.repo} is missing the label${missing.length === 1 ? "" : "s"} ${missing.map((l) => l.name).join(", ")}.`,
          fix: `Run: ${shellCommand("world-publish", [worldDir])} (it creates the labels), or: ${missing.map((l) => labelCommand(origin.repo, l)).join(" && ")}`,
        });
      }
    }
  }
  return { ok: problems.length === 0, ...(origin.kind === "github" ? { repo: origin.repo } : {}), problems };
}
