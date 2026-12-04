/**
 * Runs against real GitHub with a throwaway private sandbox repo, created and deleted here.
 * Needs gh logged in with the delete_repo scope, and Git LFS. Run with: npm run test:github
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { copyFixture, fixture, run, tempDir } from "./helpers.js";

const enabled = process.env.WORLD_GITHUB_TESTS === "1";
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8" }).trim();
const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();

describe.skipIf(!enabled)("on GitHub, with a sandbox repo", () => {
  const owner = enabled ? gh("api", "user", "--jq", ".login") : "";
  const repo = `${owner}/world-tool-sandbox-${Date.now()}`;
  const world = join(tempDir(), "world");
  const exists = () => {
    try {
      gh("repo", "view", repo, "--json", "name");
      return true;
    } catch {
      return false;
    }
  };

  // Refuse to create a sandbox this run couldn't delete.
  beforeAll(() => {
    const status = execFileSync("gh", ["auth", "status", "--hostname", "github.com"], { encoding: "utf8" });
    if (!status.includes("delete_repo")) {
      throw new Error("gh lacks the delete_repo scope. Run: gh auth refresh -h github.com -s delete_repo");
    }
    execFileSync("git", ["lfs", "version"]);
  });

  // Delete the sandbox whatever happened, so no manual cleanup is ever needed.
  afterAll(() => {
    if (exists()) gh("repo", "delete", repo, "--yes");
    expect(exists()).toBe(false);
  }, 60_000);

  it("world-publish creates a private repo with the labels and pushes the first commit", () => {
    run("world-scaffold", [world]);
    copyFileSync(join(fixture("purpose-complete"), "PURPOSE.md"), join(world, "PURPOSE.md"));
    const result = run("world-publish", [world, repo.split("/")[1]]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    expect(JSON.parse(gh("repo", "view", repo, "--json", "visibility")).visibility).toBe("PRIVATE");
    const labels = JSON.parse(gh("label", "list", "--repo", repo, "--json", "name")).map((l: { name: string }) => l.name);
    expect(labels).toEqual(expect.arrayContaining(["gap", "continuity", "primary"]));
    expect(gh("api", `repos/${repo}/commits`, "--jq", "length")).toBe("1");
    expect(git(world, "rev-parse", "--abbrev-ref", "@{u}")).toBe("origin/main");
    expect(git(world, "rev-parse", "@{u}")).toBe(git(world, "rev-parse", "HEAD"));
  }, 120_000);

  it("tracks images with Git LFS", () => {
    writeFileSync(join(world, "visual", "anchor.png"), Buffer.from("89504e470d0a1a0a", "hex"));
    git(world, "add", "visual/anchor.png");
    git(world, "commit", "-q", "-m", "Lock a reference");
    git(world, "push", "-q");
    expect(git(world, "lfs", "ls-files", "--name-only")).toContain("visual/anchor.png");
    // On GitHub the file itself is an LFS pointer, not the image.
    const stored = gh("api", `repos/${repo}/contents/visual/anchor.png`, "--jq", ".content");
    expect(Buffer.from(stored, "base64").toString("utf8")).toMatch(/^version https:\/\/git-lfs\.github\.com\/spec\/v1/);
  }, 120_000);

  it("world-preflight passes on the published world", () => {
    const result = run("world-preflight", [world, "--json"]);
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, repo, problems: [] });
    expect(result.status).toBe(0);
  }, 60_000);

  it("world-preflight fails with a fix when a label is missing, and world-publish restores it", () => {
    gh("label", "delete", "gap", "--repo", repo, "--yes");
    const result = run("world-preflight", [world, "--json"]);
    expect(JSON.parse(result.stdout).problems).toEqual([
      expect.objectContaining({ code: "labels-missing", fix: expect.stringContaining("gh label create gap") }),
    ]);
    expect(result.status).toBe(1);

    expect(run("world-publish", [world]).status).toBe(0);
    expect(run("world-preflight", [world]).status).toBe(0);
  }, 120_000);

  it("world-motivators --open-ticket opens the motivator gap ticket once", () => {
    const first = run("world-motivators", [world, "--open-ticket", "--json"]);
    expect(first.status).toBe(1);
    const url = JSON.parse(first.stdout).ticket;
    expect(url).toMatch(/\/issues\/1$/);
    // GitHub's issue listing catches up a moment after a create; wait for it, as a later run would.
    for (let i = 0; i < 30 && gh("api", `repos/${repo}/issues?state=open`, "--jq", "length") === "0"; i++) {
      execFileSync("sleep", ["1"]);
    }
    expect(JSON.parse(run("world-motivators", [world, "--open-ticket", "--json"]).stdout).ticket).toBe(url);

    const issues = JSON.parse(gh("issue", "list", "--repo", repo, "--state", "all", "--json", "title,labels"));
    expect(issues).toEqual([
      { title: "What makes this world worth exploring?", labels: [expect.objectContaining({ name: "gap" })] },
    ]);
  }, 60_000);

  it("world-conflict opens a continuity issue assigned to the creator, quoting canon", () => {
    mkdirSync(join(world, "places"), { recursive: true });
    writeFileSync(join(world, "places", "Greyhaven.md"), "---\nname: Greyhaven\n---\n\nThe only harbour that ships can find by night.\n");
    git(world, "add", "places/Greyhaven.md");
    git(world, "commit", "-q", "-m", "Add Greyhaven");
    const input = join(tempDir(), "conflict.yaml");
    writeFileSync(
      input,
      JSON.stringify({
        title: "Greyhaven: harbour or beach?",
        change: "A hand edit says Greyhaven has no harbour.",
        conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour that ships can find by night." }],
        fixes: ["Keep the harbour.", "Drop the harbour."],
      }),
    );
    const result = run("world-conflict", [world, input, "--json"]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const { number, reopened } = JSON.parse(result.stdout);
    expect(reopened).toBe(false);

    const issue = JSON.parse(gh("issue", "view", String(number), "--repo", repo, "--json", "state,labels,assignees,body"));
    expect(issue.state).toBe("OPEN");
    expect(issue.labels.map((l: { name: string }) => l.name)).toEqual(["continuity"]);
    expect(issue.assignees.map((a: { login: string }) => a.login)).toEqual([owner]);
    expect(issue.body).toContain("The only harbour that ships can find by night.");
    expect(issue.body).toContain("places/Greyhaven.md");
    expect(issue.body).toMatch(/1\. Keep the harbour\.\n2\. Drop the harbour\./);
  }, 60_000);

  it("world-conflict reopens an answered issue, labels and assigns it, and comments", () => {
    const url = gh("issue", "create", "--repo", repo, "--title", "Who rules Greyhaven?", "--label", "gap", "--body", "A question.");
    const number = url.split("/").pop()!;
    gh("issue", "close", number, "--repo", repo, "--comment", "Nobody: it has no harbour.");
    const input = join(tempDir(), "conflict.yaml");
    writeFileSync(
      input,
      JSON.stringify({
        issue: Number(number),
        change: "The answer says Greyhaven has no harbour.",
        conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour" }],
        fixes: ["Keep the harbour.", "Drop the harbour.", "Both: the harbour silted up."],
      }),
    );
    const result = run("world-conflict", [world, input, "--json"]);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, number: Number(number), url, reopened: true });

    const issue = JSON.parse(gh("issue", "view", number, "--repo", repo, "--json", "state,labels,assignees,comments"));
    expect(issue.state).toBe("OPEN");
    expect(issue.labels.map((l: { name: string }) => l.name).sort()).toEqual(["continuity", "gap"]);
    expect(issue.assignees.map((a: { login: string }) => a.login)).toEqual([owner]);
    expect(issue.comments.at(-1).body).toContain("The only harbour");
    expect(issue.comments.at(-1).body).toContain("3. Both: the harbour silted up.");
  }, 60_000);

  it("world-conflict quotes another answer by its issue, and refuses a quote that answer doesn't hold", () => {
    const url = gh("issue", "create", "--repo", repo, "--title", "Are Greyhaven's lights ever out?", "--label", "gap", "--body", "A question.");
    const answer = Number(url.split("/").pop());
    gh("issue", "comment", String(answer), "--repo", repo, "--body", "Greyhaven's lights never go out.");
    const conflict = (quote: string) => {
      const input = join(tempDir(), "conflict.yaml");
      writeFileSync(input, JSON.stringify({
        title: "Dark harbour or eternal lights?",
        change: "One answer says the harbour went dark.",
        conflicts: [{ issue: answer, quote }],
        fixes: ["Keep the lights.", "Keep the dark."],
      }));
      return run("world-conflict", [world, input, "--json"]);
    };
    expect(JSON.parse(conflict("The lights flicker.").stdout).problems.map((p: { code: string }) => p.code)).toEqual(["conflict-quote-not-found"]);
    const raised = conflict("Greyhaven's lights never go out.");
    expect(raised.stderr).toBe("");
    const { number } = JSON.parse(raised.stdout);
    expect(gh("issue", "view", String(number), "--repo", repo, "--json", "body", "--jq", ".body")).toContain(`The answer in #${answer}`);
  }, 60_000);

  it("world-preflight says when it can't read a repo's labels, rather than calling them missing", () => {
    const orphan = copyFixture("world-valid");
    git(orphan, "init", "-q");
    git(orphan, "remote", "add", "origin", `https://github.com/${owner}/world-tool-no-such-repo-${Date.now()}.git`);
    const report = JSON.parse(run("world-preflight", [orphan, "--json"]).stdout);
    expect(report.problems).toEqual([
      expect.objectContaining({ code: "labels-unreadable", fix: expect.stringContaining("gh repo view") }),
    ]);
  }, 60_000);
});
