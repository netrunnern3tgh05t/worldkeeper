import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { writeGitGuard } from "../src/eval/git-guard.js";
import { tempDir } from "./helpers.js";

/** A world repo with one uncommitted change, and the guarded git an eval agent gets. */
function guarded() {
  const root = tempDir();
  const world = join(root, "world");
  const hidden = join(root, "hidden");
  mkdirSync(world);
  mkdirSync(join(hidden, "bin"), { recursive: true });
  const real = (...args: string[]) => execFileSync("git", ["-C", world, ...args], { encoding: "utf8" });
  real("init", "-q");
  writeFileSync(join(world, "a.md"), "canon\n");
  real("add", "a.md");
  real("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "canon");
  writeFileSync(join(world, "a.md"), "change\n");
  copyFileSync(join(world, ".git", "config"), join(hidden, "git-config"));
  writeGitGuard(join(hidden, "bin"), hidden);
  const git = (...args: string[]) => spawnSync(join(hidden, "bin", "git"), args, { cwd: world, encoding: "utf8" });
  return { world, hidden, git };
}

describe("eval harness: the agent's guarded git", () => {
  it("reads and restores the change", () => {
    const { git } = guarded();
    expect(git("status", "--porcelain").stdout).toContain("a.md");
    expect(git("diff", "HEAD").stdout).toContain("+change");
    expect(git("restore", "--source=HEAD", "--staged", "--worktree", "--", "a.md").status).toBe(0);
    expect(git("status", "--porcelain").stdout).toBe("");
  });

  it.each([["-c", "core.pager=sh"], ["diff", "--output=/tmp/x"], ["diff", "--no-index", "/etc/hostname", "a.md"], ["-C", "/", "status"], ["diff", "--ext-diff"]])(
    "refuses %s",
    (...args) => {
      const result = (guarded().git as (...a: string[]) => ReturnType<typeof spawnSync>)(...args);
      expect(result.status).toBe(2);
      expect(String(result.stderr)).toContain("isn't allowed");
    },
  );

  it("refuses everything once .git/config has been changed", () => {
    const { world, git } = guarded();
    appendFileSync(join(world, ".git", "config"), "[core]\n\tpager = touch /tmp/pwned\n");
    const result = git("status");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(".git/config has changed");
  });
});
