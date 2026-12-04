import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot, run, tempDir, worldWith } from "./helpers.js";

/** A conflict file, as the reviewer writes it. */
function conflictFile(conflict: Record<string, unknown>) {
  const path = join(tempDir(), "conflict.yaml");
  writeFileSync(path, JSON.stringify(conflict)); // JSON is YAML
  return path;
}

const VALID = {
  issue: 7,
  change: "Answer to #7: Greyhaven has no harbour; ships land on the beach.",
  conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour that ships can find by night." }],
  fixes: ["Keep the harbour; the beach landing is a smugglers' habit.", "Drop the harbour and rewrite Greyhaven's opening line."],
};

function conflict(input: Record<string, unknown>) {
  const result = run("world-conflict", [worldWith(), conflictFile(input), "--json"]);
  return { ...result, report: result.stdout ? JSON.parse(result.stdout) : undefined };
}

const codes = (report: { problems: { code: string }[] }) => report.problems.map((p) => p.code);

describe("world-conflict: refuses a conflict it can't stand behind", () => {
  it("when a quote isn't in the file it cites", () => {
    const { status, report } = conflict({ ...VALID, conflicts: [{ file: "places/Greyhaven.md", quote: "Greyhaven has a beach." }] });
    expect(codes(report)).toEqual(["conflict-quote-not-found"]);
    expect(report.problems[0].message).toContain("places/Greyhaven.md");
    expect(status).toBe(1);
  });

  it("when a cited file doesn't exist", () => {
    const { status, report } = conflict({ ...VALID, conflicts: [{ file: "places/Atlantis.md", quote: "x" }] });
    expect(codes(report)).toEqual(["conflict-file-missing"]);
    expect(status).toBe(1);
  });

  it("when a quote is empty once callout markers are set aside", () => {
    const { report } = conflict({ ...VALID, conflicts: [{ file: "places/Greyhaven.md", quote: "> " }] });
    expect(codes(report)).toEqual(["conflict-no-quotes"]);
  });

  it("when a cited file is outside the world", () => {
    const { report } = conflict({ ...VALID, conflicts: [{ file: "../world-valid/places/Greyhaven.md", quote: "harbour" }] });
    expect(codes(report)).toEqual(["conflict-file-missing"]);
  });

  it("when no conflicting quote is given", () => {
    expect(codes(conflict({ ...VALID, conflicts: [] }).report)).toEqual(["conflict-no-quotes"]);
  });

  it.each([[["only one"]], [["a", "b", "c", "d"]]])("when it doesn't offer 2-3 fixes (%j)", (fixes) => {
    expect(codes(conflict({ ...VALID, fixes }).report)).toEqual(["conflict-fixes-count"]);
  });

  it("when it says neither what changed nor where the issue goes", () => {
    const { issue: _, change: __, ...rest } = VALID;
    expect(codes(conflict(rest).report)).toEqual(["conflict-missing-change", "conflict-missing-issue-or-title"]);
  });

  it("when the file isn't a YAML mapping", () => {
    const path = join(tempDir(), "conflict.yaml");
    writeFileSync(path, "- just\n- a list\n");
    const result = run("world-conflict", [worldWith(), path, "--json"]);
    expect(codes(JSON.parse(result.stdout))).toEqual(["conflict-invalid-file"]);
    expect(result.status).toBe(1);
  });
});

describe("world-conflict: quotes", () => {
  it("matches a quote across line breaks, extra spaces and callout markers", () => {
    const quote = "The fog is the treaty.   Each signatory\ngave up a memory to summon it.";
    const { status, stderr } = conflict({ ...VALID, conflicts: [{ file: "story/The Broken Treaty.md", quote }] });
    // Valid: it gets as far as GitHub, which this world doesn't have.
    expect(stderr).toContain("no GitHub remote");
    expect(status).toBe(2);
  });
});

describe("world-conflict: canon is what's committed", () => {
  it("in a git world, refuses a quote that only the uncommitted change contains", () => {
    const world = worldWith();
    execFileSync("git", ["-C", world, "init", "-q"]);
    execFileSync("git", ["-C", world, "add", "-A"]);
    execFileSync("git", ["-C", world, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "canon"]);
    appendFileSync(join(world, "places/Greyhaven.md"), "\nShips land on the beach.\n");
    const result = run("world-conflict", [world, conflictFile({ ...VALID, conflicts: [{ file: "places/Greyhaven.md", quote: "Ships land on the beach." }] }), "--json"]);
    expect(codes(JSON.parse(result.stdout))).toEqual(["conflict-quote-not-found"]);
    expect(result.status).toBe(1);
  });
});

describe("world-conflict: usage", () => {
  it("needs a conflict file", () => {
    expect(run("world-conflict", []).status).toBe(2);
  });

  it("takes the world from the current directory when only the conflict file is given", () => {
    const world = worldWith();
    const result = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "world-conflict.js"), conflictFile(VALID)], { cwd: world, encoding: "utf8" });
    expect(result.stderr).toContain("Run world-publish first");
    expect(result.status).toBe(2);
  });

  it("stops with exit 2 when the world has no GitHub remote", () => {
    const { status, stderr } = conflict(VALID);
    expect(stderr).toContain("Run world-publish first");
    expect(status).toBe(2);
  });
});
