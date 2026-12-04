import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brokenWorld, checkJson, codesAndFiles, copyFixture, run, tempDir } from "./helpers.js";

describe("world.yaml settings", () => {
  it("reports an unknown generation mode", () => {
    expect(codesAndFiles(checkJson(brokenWorld("settings-invalid")).report)).toEqual([
      { code: "settings-invalid", file: "world.yaml", field: "generation", line: undefined },
    ]);
  });

  it("reports a missing settings file", () => {
    const dir = copyFixture("world-valid");
    rmSync(join(dir, "world.yaml"));
    expect(codesAndFiles(checkJson(dir).report)).toEqual([
      { code: "settings-missing", file: "world.yaml", field: undefined, line: undefined },
    ]);
  });

  it("is scaffolded with manual generation, the fallback", () => {
    const dir = join(tempDir(), "w");
    run("world-scaffold", [dir]);
    expect(readFileSync(join(dir, "world.yaml"), "utf8")).toMatch(/^generation: manual$/m);
  });
});

describe("world-agents", () => {
  it("writes a downstream AGENTS.md with the canon-only, secret-audience and no-invention rules", () => {
    const dir = copyFixture("world-valid");
    expect(run("world-agents", [dir]).status).toBe(0);
    const agents = readFileSync(join(dir, "AGENTS.md"), "utf8");
    expect(agents).toMatch(/only canon/i);
    expect(agents).toMatch(/secret/i);
    expect(agents).toMatch(/audience/i);
    expect(agents).toMatch(/never invent/i);
    expect(agents).toMatch(/question/i);
    expect(agents).toMatch(/locked visual reference/i);
  });

  it("is part of every scaffolded world", () => {
    const dir = join(tempDir(), "w");
    run("world-scaffold", [dir]);
    expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).toMatch(/only canon/i);
  });
});

describe("world-motivators", () => {
  it("lists the world's motivators and exits 0", () => {
    const result = run("world-motivators", [copyFixture("world-valid"), "--json"]);
    expect(JSON.parse(result.stdout)).toEqual({
      ok: true,
      motivators: [{ file: "story/The Broken Treaty.md", name: "The Broken Treaty", subtype: "hook" }],
    });
    expect(result.status).toBe(0);
  });

  it("exits 1 when the world has none", () => {
    const dir = join(tempDir(), "w");
    run("world-scaffold", [dir]);
    const result = run("world-motivators", [dir, "--json"]);
    expect(JSON.parse(result.stdout)).toEqual({ ok: false, motivators: [] });
    expect(result.status).toBe(1);
  });

  it("doesn't count a plot, which isn't a motivator", () => {
    const dir = join(tempDir(), "w");
    run("world-scaffold", [dir]);
    const plot = "---\nname: Plot\ntype: story\nsubtype: plot\n---\n\n> [!sparks]\n> - Why?\n";
    writeFileSync(join(dir, "story", "Plot.md"), plot);
    expect(run("world-motivators", [dir]).status).toBe(1);
  });
});
