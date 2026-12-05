import { exec, type ExecResult, succeeds } from "./exec.js";
import { WORLD_LABELS, ensureLabel, githubRepoOf, isOwnRepo } from "./github.js";
import { toolTrailer } from "./tool-marks.js";
import { foreignOriginProblem, formatPreflightProblem, preflight } from "./preflight.js";

export class PublishError extends Error {}

function mustSucceed(step: string, result: ExecResult): string {
  if (result.status !== 0) throw new PublishError(`${step} failed:\n${(result.stderr || result.stdout).trim()}`);
  return result.stdout.trim();
}

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Put a world on GitHub: make it a git repo with LFS, commit it if it has no commits yet,
 * create a private GitHub repo and push, then create the world labels. Safe to run again:
 * an existing remote is pushed to, and labels are updated in place.
 *
 * `repoName` is `name` or `owner/name`; it may be left out when the world already has a remote.
 */
export function publishWorld(worldDir: string, repoName?: string): { repo: string; created: boolean } {
  // Checked first: with origin elsewhere, gh repo create would make the repo and then fail to add the remote.
  const foreign = foreignOriginProblem(worldDir);
  const blocking = foreign
    ? [foreign]
    : preflight(worldDir).problems.filter((p) => p.code === "gh-missing" || p.code === "gh-unauthenticated" || p.code === "git-lfs-missing");
  if (blocking.length > 0) throw new PublishError(`not ready.\n${blocking.map(formatPreflightProblem).join("\n")}`);

  if (!isOwnRepo(worldDir)) mustSucceed("git init", exec("git", ["init", "-q", "-b", "main", worldDir]));
  mustSucceed("git lfs install", exec("git", ["-C", worldDir, "lfs", "install", "--local"]));
  if (!succeeds("git", ["-C", worldDir, "rev-parse", "--verify", "-q", "HEAD"])) {
    mustSucceed("git add", exec("git", ["-C", worldDir, "add", "-A"]));
    mustSucceed("git commit", exec("git", ["-C", worldDir, "commit", "-q", "--allow-empty", "-m", `Create the world\n\n${toolTrailer("publish")}`]));
  }

  let repo = githubRepoOf(worldDir);
  const created = !repo;
  if (repo) {
    if (repoName && !sameRepo(repoName, repo) && !sameRepo(repoName, repo.split("/")[1])) {
      throw new PublishError(`the world already has the GitHub remote ${repo}, not ${repoName}.`);
    }
    mustSucceed("git push", exec("git", ["-C", worldDir, "push", "-q", "-u", "origin", "HEAD"]));
  } else {
    if (!repoName) throw new PublishError("the world has no GitHub remote yet: give a repo name.");
    const owner = repoName.includes("/") ? "" : `${mustSucceed("gh api user", exec("gh", ["api", "user", "--jq", ".login"]))}/`;
    repo = `${owner}${repoName}`;
    mustSucceed(
      "gh repo create",
      exec("gh", ["repo", "create", repo, "--private", "--source", worldDir, "--remote", "origin", "--push"]),
    );
  }

  for (const label of WORLD_LABELS) mustSucceed(`creating the label ${label.name}`, ensureLabel(repo, label));
  return { repo, created };
}
