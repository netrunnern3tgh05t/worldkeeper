import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir, worldWith } from "./helpers.js";

const codes = (stdout: string) => (JSON.parse(stdout).problems as { code: string }[]).map((p) => p.code);

/** A world that is its own git repo, committed, with no remote. */
function gitWorld(...overlays: string[]) {
  const world = worldWith(...overlays);
  const git = (...args: string[]) => execFileSync("git", ["-C", world, ...args], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "canon");
  return { world, git };
}

function gapFile(gap: Record<string, unknown>) {
  const path = join(tempDir(), "gap.yaml");
  writeFileSync(path, JSON.stringify(gap));
  return path;
}

const GAP = {
  id: "places/Greyhaven.md#History",
  question: "What happened to Greyhaven's harbour ten years ago?",
  context: "Greyhaven's history is empty.",
  why: "The Lantern Guild links to it.",
  affected: ["places/Greyhaven.md"],
};

describe("world-gap: refuses a gap it can't stand behind, before touching GitHub", () => {
  const gap = (input: Record<string, unknown>) => run("world-gap", [worldWith("gaps"), gapFile(input), "--json"]);

  it("when the id isn't a current candidate of world-check gaps", () => {
    const result = gap({ ...GAP, id: "places/Greyhaven.md#Made Up" });
    expect(codes(result.stdout)).toEqual(["gap-unknown-candidate"]);
    expect(result.status).toBe(1);
  });

  it("when the question isn't one, why is missing, or affected canon doesn't exist", () => {
    const { why: _, ...noWhy } = GAP;
    const result = gap({ ...noWhy, question: "Greyhaven's harbour", affected: ["places/Atlantis.md"] });
    expect(codes(result.stdout)).toEqual(["gap-not-a-question", "gap-missing-why", "gap-affected-missing"]);
  });

  it("stops with exit 2 when a valid gap's world has no GitHub remote", () => {
    const result = gap(GAP);
    expect(result.stderr).toContain("Run world-publish first");
    expect(result.status).toBe(2);
  });
});

describe("world-commit: commits only a valid world", () => {
  it("refuses, committing nothing, while world-check fails", () => {
    const { world, git } = gitWorld();
    writeFileSync(join(world, "places", "Broken.md"), "no frontmatter\n");
    const head = git("rev-parse", "HEAD");
    const result = run("world-commit", [world, "--json"]);
    expect(codes(result.stdout)).toEqual(["element-invalid-frontmatter"]);
    expect(result.status).toBe(1);
    expect(git("rev-parse", "HEAD")).toBe(head);
  });

  it("stops with exit 2 when the world has no GitHub remote", () => {
    const { world } = gitWorld();
    const result = run("world-commit", [world, "--issues", "1"]);
    expect(result.stderr).toContain("Run world-publish first");
    expect(result.status).toBe(2);
  });

  it.each([[["--issues", "one"]], [["--issues"]], [["--issues", "1", "--issues", "2"]], [["--issues=1,x"]]])("rejects bad --issues %j", (args) => {
    expect(run("world-commit", [gitWorld().world, ...args]).status).toBe(2);
  });

  it("takes --issues=1,2 as well as --issues 1,2", () => {
    const result = run("world-commit", [gitWorld().world, "--issues=1,2"]);
    expect(result.stderr).toContain("Run world-publish first");
  });
});

describe("world-inbox", () => {
  it("stops with exit 2 when the world has no GitHub remote", () => {
    const result = run("world-inbox", [gitWorld().world]);
    expect(result.stderr).toContain("Run world-publish first");
    expect(result.status).toBe(2);
  });
});
