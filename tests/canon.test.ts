import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brokenWorld, checkJson, codesAndFiles, fixture, worldWith } from "./helpers.js";

describe("world-check: canon elements", () => {
  it("passes the valid fixture world", () => {
    const { status, report } = checkJson(fixture("world-valid"));
    expect(report).toEqual({ ok: true, problems: [] });
    expect(status).toBe(0);
  });

  it.each([
    ["no-frontmatter", [{ code: "element-invalid-frontmatter", file: "places/Bare.md", field: undefined }]],
    ["missing-field", [{ code: "element-missing-field", file: "places/Nameless.md", field: "name" }]],
    ["wrong-type", [{ code: "element-wrong-type", file: "places/Misfiled.md", field: "type" }]],
    ["unknown-subtype", [{ code: "element-unknown-subtype", file: "places/Odd.md", field: "subtype" }]],
    ["invalid-field", [{ code: "element-invalid-field", file: "places/Shapeless.md", field: "parent" }]],
    ["unresolved-parent", [{ code: "element-unresolved-link", file: "places/Orphan.md", field: "parent" }]],
    ["unresolved-related", [{ code: "element-unresolved-link", file: "factions/Loner.md", field: "related" }]],
  ])("reports %s exactly", (defect, expected) => {
    const { status, report } = checkJson(brokenWorld(defect));
    expect(codesAndFiles(report)).toEqual(expected);
    expect(status).toBe(1);
  });

  it("names the unresolved link target in the message", () => {
    const { report } = checkJson(brokenWorld("unresolved-related"));
    expect(report.problems[0].message).toContain("Nobody Here");
  });
});

describe("world-check: links and field shapes", () => {
  const element = (fields: string) => `---\nname: X\ntype: place\nsubtype: building\n${fields}\n---\n`;

  it("resolves a partial-path wikilink, as Obsidian writes when names clash", () => {
    const dir = worldWith();
    mkdirSync(join(dir, "places", "Fog Isles"));
    writeFileSync(join(dir, "places", "Fog Isles", "Lighthouse.md"), element(""));
    writeFileSync(join(dir, "places", "Tower.md"), element('parent: "[[Fog Isles/Lighthouse]]"'));
    expect(checkJson(dir).report).toEqual({ ok: true, problems: [] });
  });

  it("does not resolve a partial path that only matches the end of a folder name", () => {
    const dir = worldWith();
    writeFileSync(join(dir, "places", "Tower.md"), element('parent: "[[aces/Greyhaven]]"'));
    expect(codesAndFiles(checkJson(dir).report)).toEqual([
      { code: "element-unresolved-link", file: "places/Tower.md", field: "parent" },
    ]);
  });

  it("tells the creator to quote an unquoted wikilink", () => {
    const dir = worldWith();
    writeFileSync(join(dir, "places", "Tower.md"), element("parent: [[Greyhaven]]"));
    const { report } = checkJson(dir);
    expect(codesAndFiles(report)).toEqual([{ code: "element-invalid-field", file: "places/Tower.md", field: "parent" }]);
    expect(report.problems[0].message).toMatch(/quote/i);
  });

  it("accepts a single tag written as text", () => {
    const dir = worldWith();
    writeFileSync(join(dir, "places", "Tower.md"), element("tags: harbour"));
    expect(checkJson(dir).report).toEqual({ ok: true, problems: [] });
  });
});
