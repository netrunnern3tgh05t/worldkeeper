import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.js";

const STEP = "### 5. Choose the generation mode";

/** A proposal file; `edits` default to one valid edit of world-new's step 5. */
function proposal(fields: Record<string, unknown> = {}): string {
  const path = join(tempDir(), "proposal.yaml");
  const base = {
    skill: "world-new",
    reason: "The creator asked where their API key is kept, and the skill doesn't say.",
    run: "world-new run of 2026-12-05, world fog-treaty",
    edits: [{ file: "skills/world-new/SKILL.md", old: STEP, new: `${STEP}\n\nThe API key is never stored in the world repo.` }],
  };
  writeFileSync(path, JSON.stringify({ ...base, ...fields }));
  return path;
}

const dryRun = (path: string, dir = tempDir()) => ({ dir, result: run("world-retro-pr", [path, "--json"], { ...process.env, WORLD_RETRO_DRY_RUN: dir }) });
const codes = (path: string) => {
  const { result } = dryRun(path);
  expect(result.status).toBe(1);
  return (JSON.parse(result.stdout).problems as { code: string }[]).map((p) => p.code);
};

describe("world-retro-pr", () => {
  it("in a dry run, writes the proposal to the folder instead of opening a PR", () => {
    const { dir, result } = dryRun(proposal());
    expect(result.status).toBe(0);
    const out = JSON.parse(result.stdout);
    expect(out).toMatchObject({ ok: true, dry_run: true });
    expect(out.branch).toMatch(/^retro\/world-new-\d{14}-[0-9a-f]{4}$/);
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const written = JSON.parse(readFileSync(join(dir, files[0]), "utf8"));
    expect(written.reason).toContain("API key");
    expect(written.diff).toContain("+The API key is never stored in the world repo.");
  });

  it.each([
    [{ reason: "" }, "retro-missing-reason"],
    [{ run: " " }, "retro-missing-run"],
    [{ edits: [] }, "retro-no-edits"],
    [{ skill: "world-nope" }, "retro-unknown-skill"],
    [{ edits: [{ file: "src/sync.ts", old: "import", new: "x" }] }, "retro-file-not-allowed"],
    [{ edits: [{ file: "skills/../package.json", old: "name", new: "x" }] }, "retro-file-not-allowed"],
    [{ edits: [{ file: "skills/world-new/SKILL.md", old: "No such text anywhere", new: "x" }] }, "retro-edit-not-found"],
    [{ edits: [{ file: "skills/world-new/SKILL.md", old: "creator", new: "x" }] }, "retro-edit-not-found"],
    [{ edits: [{ file: "skills/world-new/SKILL.md", old: STEP, new: STEP }] }, "retro-edit-empty"],
  ])("refuses %j", (fields, code) => {
    expect(codes(proposal(fields))).toEqual([code]);
  });

  it("applies several edits to one file in order, each checked against the text before it", () => {
    const edits = [
      { file: "skills/world-new/SKILL.md", old: STEP, new: `${STEP}\n\nFirst.` },
      { file: "skills/world-new/SKILL.md", old: "First.", new: "Second." },
    ];
    const { dir, result } = dryRun(proposal({ edits }));
    expect(result.status).toBe(0);
    const written = JSON.parse(readFileSync(join(dir, readdirSync(dir)[0]), "utf8"));
    expect(written.diff).toContain("+Second.");
    // An edit whose text an earlier edit removed is refused.
    const renamed = { file: edits[0].file, old: STEP, new: "### 5. Choose how images are made" };
    expect(codes(proposal({ edits: [renamed, { file: edits[0].file, old: STEP, new: "x" }] }))).toEqual(["retro-edit-not-found"]);
  });

  it("refuses a folder as the file to edit", () => {
    expect(codes(proposal({ edits: [{ file: "skills/world-new", old: "a", new: "b" }] }))).toEqual(["retro-file-not-allowed"]);
  });

  it("gives two proposals in the same second their own branches", () => {
    const dir = tempDir();
    const first = JSON.parse(dryRun(proposal(), dir).result.stdout).branch;
    const second = JSON.parse(dryRun(proposal(), dir).result.stdout).branch;
    expect(first).not.toBe(second);
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it("refuses a file that isn't a YAML mapping", () => {
    const path = join(tempDir(), "p.yaml");
    writeFileSync(path, "- a list\n");
    expect(codes(path)).toEqual(["retro-invalid-file"]);
  });

  it("is a usage error on a file that doesn't exist", () => {
    expect(run("world-retro-pr", [join(tempDir(), "none.yaml")]).status).toBe(2);
  });
});
