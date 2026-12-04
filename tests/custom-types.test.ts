import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brokenWorld, checkJson, codesAndFiles, run, worldWith } from "./helpers.js";

describe("world-defined types", () => {
  it("accepts elements of a new type and of a new subtype for a built-in type", () => {
    expect(checkJson(worldWith("custom-types")).report).toEqual({ ok: true, problems: [] });
  });

  it("still reports the new subtype outside its own type", () => {
    const dir = worldWith("custom-types");
    writeFileSync(
      join(dir, "places", "Shipyard.md"),
      "---\nname: Shipyard\ntype: place\nsubtype: ship\n---\n\n> [!sparks]\n> - Who works here?\n",
    );
    expect(codesAndFiles(checkJson(dir).report)).toEqual([
      { code: "element-unknown-subtype", file: "places/Shipyard.md", field: "subtype" },
    ]);
  });

  it("world-templates writes templates for the world's own types, which produce valid canon", () => {
    const dir = worldWith("custom-types");
    expect(run("world-templates", [dir]).status).toBe(0);
    const templates = readdirSync(join(dir, "_templates"));
    expect(templates).toContain("vehicle-ship.md");
    expect(templates).toContain("culture-ritual.md");
    expect(templates).toContain("place-settlement.md");

    const ship = readFileSync(join(dir, "_templates", "vehicle-ship.md"), "utf8");
    expect(ship).toMatch(/^## Route$/m);
    writeFileSync(join(dir, "vehicles", "Second Ship.md"), ship.replaceAll("<% tp.file.title %>", "Second Ship"));
    expect(checkJson(dir).report).toEqual({ ok: true, problems: [] });
  });

  it.each([
    ["schema-invalid", "a new type without a folder"],
    ["schema-folder-clash", "a new type in another type's folder"],
  ])("reports %s (%s)", (defect) => {
    const { status, report } = checkJson(brokenWorld(defect));
    expect(codesAndFiles(report)).toEqual([{ code: "schema-invalid", file: "_schema/types.yaml", field: undefined }]);
    expect(status).toBe(1);
  });

  it("world-templates refuses an invalid schema and writes nothing", () => {
    const dir = brokenWorld("schema-invalid");
    const result = run("world-templates", [dir]);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/schema-invalid/);
    expect(() => readdirSync(join(dir, "_templates"))).toThrow();
  });
});

it("world-templates exits 2 when the path is not a directory", () => {
  const result = run("world-templates", [join(worldWith(), "nope")]);
  expect(result.status).toBe(2);
  expect(result.stderr).toMatch(/not a directory/);
});

it("world-templates removes templates it wrote for subtypes that no longer exist, and keeps the creator's own", () => {
  const dir = worldWith("custom-types");
  run("world-templates", [dir]);
  writeFileSync(join(dir, "_templates", "my-own-template.md"), "mine");
  const schema = join(dir, "_schema", "types.yaml");
  writeFileSync(schema, readFileSync(schema, "utf8").replace("name: ship", "name: cart"));
  expect(run("world-templates", [dir]).status).toBe(0);
  const templates = readdirSync(join(dir, "_templates"));
  expect(templates).toContain("vehicle-cart.md");
  expect(templates).not.toContain("vehicle-ship.md");
  expect(templates).toContain("my-own-template.md");
});
