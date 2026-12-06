import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyFixture, fixture, run, tempDir } from "./helpers.js";

const status = (dir: string) => {
  const result = run("world-status", [dir, "--json"]);
  return { ...result, report: result.status === 0 ? JSON.parse(result.stdout) : undefined };
};

describe("world-status: where the creator is, and the skill that comes next", () => {
  it("sends a folder with no world and no seed doc to world-explore", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "notes.md"), "# Some notes\n\nA lighthouse that eats fog.\n");
    expect(status(dir).report).toMatchObject({ state: "no-world", next: ["world-explore"] });
  });

  it("treats a folder that doesn't exist yet as no world, and skips folders named like markdown", () => {
    const dir = tempDir();
    mkdirSync(join(dir, "odd.md"));
    expect(status(join(dir, "new-world")).report).toMatchObject({ state: "no-world", next: ["world-explore"] });
    expect(status(dir).report).toMatchObject({ state: "no-world" });
  });

  it("finds a seed doc beside a world folder that doesn't exist yet", () => {
    const dir = tempDir();
    cpSync(join(fixture("seeds"), "fog-treaty-seed.md"), join(dir, "fog-treaty-seed.md"));
    expect(status(join(dir, "fog-treaty")).report).toMatchObject({ state: "seed", seed_docs: ["../fog-treaty-seed.md"] });
  });

  it("lists the worlds in a folder's subfolders, rather than starting a new one", () => {
    const parent = tempDir();
    expect(run("world-scaffold", [join(parent, "harbour")]).status).toBe(0);
    expect(status(parent).report).toMatchObject({ state: "worlds-inside", next: [], worlds: ["harbour"] });
  });

  it("sends a folder with a seed doc to world-new, naming it", () => {
    const dir = tempDir();
    cpSync(join(fixture("seeds"), "fog-treaty-seed.md"), join(dir, "fog-treaty-seed.md"));
    writeFileSync(join(dir, "notes.md"), "# Some notes\n");
    expect(status(dir).report).toMatchObject({ state: "seed", next: ["world-new"], seed_docs: ["fog-treaty-seed.md"] });
  });

  it("sends a scaffolded world that world-check doesn't pass back to world-new", () => {
    const parent = tempDir();
    const dir = join(parent, "world");
    expect(run("world-scaffold", [dir]).status).toBe(0);
    expect(status(dir).report).toMatchObject({ state: "unfinished", next: ["world-new"] });
  });

  it("sends a world that world-check passes, but isn't on GitHub yet, back to world-new to publish it", () => {
    expect(status(copyFixture("world-valid")).report).toMatchObject({ state: "unpublished", next: ["world-new"] });
  });

});
