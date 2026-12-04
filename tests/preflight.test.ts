import { execFileSync } from "node:child_process";
import { cpSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyFixture, fixture, loggedOutEnv, run, tempDir } from "./helpers.js";

const codes = (stdout: string) => JSON.parse(stdout).problems.map((p: { code: string }) => p.code);

describe("world-preflight", () => {
  it("fails with a fix instruction when gh isn't logged in", () => {
    const result = run("world-preflight", [copyFixture("world-valid"), "--json"], loggedOutEnv());
    const report = JSON.parse(result.stdout);
    expect(report.ok).toBe(false);
    expect(report.problems).toContainEqual(
      expect.objectContaining({ code: "gh-unauthenticated", fix: expect.stringContaining("gh auth login") }),
    );
    expect(result.status).toBe(1);
  });

  it("prints each problem with its fix by default", () => {
    const result = run("world-preflight", [copyFixture("world-valid")], loggedOutEnv());
    expect(result.stdout).toMatch(/gh-unauthenticated/);
    expect(result.stdout).toMatch(/Fix: .*gh auth login/);
  });

  it("reports no GitHub remote for a world with no git repo", () => {
    expect(codes(run("world-preflight", [copyFixture("world-valid"), "--json"], loggedOutEnv()).stdout)).toContain(
      "no-github-remote",
    );
  });

  it("doesn't borrow the remote of a repo the world happens to sit inside", () => {
    const outer = tempDir();
    execFileSync("git", ["init", "-q", outer]);
    execFileSync("git", ["-C", outer, "remote", "add", "origin", "https://github.com/someone/something.git"]);
    const world = join(outer, "my-world");
    cpSync(fixture("world-valid"), world, { recursive: true });
    expect(codes(run("world-preflight", [world, "--json"], loggedOutEnv()).stdout)).toContain("no-github-remote");
  });

  it("exits 2 when the path is not a directory", () => {
    expect(run("world-preflight", ["/nonexistent/world"]).status).toBe(2);
  });
});

describe("world-publish", () => {
  it("stops with the fix when gh isn't logged in, without touching the world", () => {
    const world = copyFixture("world-valid");
    const result = run("world-publish", [world, "my-world"], loggedOutEnv());
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/gh auth login/);
    expect(() => execFileSync("git", ["-C", world, "rev-parse", "--show-toplevel"], { stdio: "pipe" })).toThrow();
  });
});

describe("GitHub remotes", () => {
  function worldWithOrigin(url: string, name = "world") {
    const world = join(tempDir(), name);
    cpSync(fixture("world-valid"), world, { recursive: true });
    execFileSync("git", ["init", "-q", world]);
    execFileSync("git", ["-C", world, "remote", "add", "origin", url]);
    return world;
  }

  it.each([
    "https://notgithub.com/owner/repo.git",
    "https://gitlab.com/github.com/owner/repo.git",
    "https://github.com/owner/$(id)",
    "git@gitlab.com:owner/repo.git",
  ])("doesn't take %s for a GitHub remote", (url) => {
    const report = JSON.parse(run("world-preflight", [worldWithOrigin(url), "--json"], loggedOutEnv()).stdout);
    expect(report.repo).toBeUndefined();
    expect(report.problems).toContainEqual(
      expect.objectContaining({ code: "no-github-remote", message: expect.stringContaining("not on GitHub") }),
    );
  });

  it.each([
    ["https://github.com/owner/repo.git", "owner/repo"],
    ["https://GitHub.com/owner/repo", "owner/repo"],
    ["git@github.com:owner/my.repo.git", "owner/my.repo"],
    ["ssh://git@github.com:22/owner/repo.git", "owner/repo"],
  ])("reads %s as %s", (url, repo) => {
    expect(JSON.parse(run("world-preflight", [worldWithOrigin(url), "--json"], loggedOutEnv()).stdout).repo).toBe(repo);
  });

  it("quotes the world path in fix commands", () => {
    const world = join(tempDir(), "my world");
    cpSync(fixture("world-valid"), world, { recursive: true });
    const report = JSON.parse(run("world-preflight", [world, "--json"], loggedOutEnv()).stdout);
    const fix = report.problems.find((p: { code: string }) => p.code === "no-github-remote").fix;
    expect(fix).toContain(`'${world}'`);
  });

  it("world-publish stops before creating anything when origin isn't on GitHub", () => {
    const world = worldWithOrigin("https://gitlab.com/owner/repo.git");
    const result = run("world-publish", [world, "my-world"], loggedOutEnv());
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/origin.*gitlab\.com.*not on GitHub/);
    expect(result.stderr).toMatch(/git -C .* remote rename origin/);
  });
});
