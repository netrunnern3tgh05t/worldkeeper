import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkJson, run, tempDir } from "./helpers.js";

const CANON_FOLDERS = [
  "places",
  "factions",
  "characters",
  "cultures",
  "history",
  "story",
  "systems",
  "creatures",
  "items",
  "language",
  "texts",
  "visual",
];

describe("world-scaffold", () => {
  it("creates an empty world whose only problems are the unanswered PURPOSE fields", () => {
    const dir = join(tempDir(), "my-world");
    expect(run("world-scaffold", [dir]).status).toBe(0);

    const { status, report } = checkJson(dir);
    expect(report.problems.map((p: { code: string; field: string }) => [p.code, p.field])).toEqual([
      ["purpose-missing-field", "primary_medium"],
      ["purpose-missing-field", "secondary_media"],
      ["purpose-missing-field", "audience"],
      ["purpose-missing-field", "rating"],
      ["purpose-missing-field", "touchstones"],
      ["purpose-missing-field", "scope"],
      ["purpose-missing-field", "gap_priority_rule"],
    ]);
    expect(status).toBe(1);
  });

  it("creates every canon folder", () => {
    const dir = tempDir();
    run("world-scaffold", [dir]);
    for (const folder of CANON_FOLDERS) {
      expect(statSync(join(dir, folder)).isDirectory(), folder).toBe(true);
    }
  });

  it("creates the references folder, where the creator drops reference images, kept in git while empty", () => {
    const dir = tempDir();
    run("world-scaffold", [dir]);
    expect(existsSync(join(dir, "references", ".gitkeep"))).toBe(true);
  });

  it("refuses to overwrite an existing world", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "PURPOSE.md"), "mine");
    const result = run("world-scaffold", [dir]);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/PURPOSE\.md already exists/);
    expect(existsSync(join(dir, "places"))).toBe(false);
  });
});

describe("world-scaffold: arguments", () => {
  it("exits 2 with a message when the target is a file", () => {
    const file = join(tempDir(), "a-file");
    writeFileSync(file, "");
    const result = run("world-scaffold", [file]);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/world-scaffold: /);
    expect(result.stderr).not.toMatch(/at .*\.js/);
  });

  it.each([[[]], [["a", "b"]], [["a", "--json"]]])("exits 2 with usage on bad arguments %j", (args) => {
    const result = run("world-scaffold", args);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Usage: world-scaffold/);
  });

  it("prints usage on --help and exits 0", () => {
    const result = run("world-scaffold", ["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/Usage: world-scaffold/);
  });
});
