import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkJson, codesAndFiles, run, worldWith } from "./helpers.js";

/** world-check --fix --json on a copy of world-valid with the autofix overlay. */
function fix(overlay: string) {
  const dir = worldWith(`autofix/${overlay}`);
  const result = run("world-check", [dir, "--fix", "--json"]);
  return { dir, ...result, report: JSON.parse(result.stdout) };
}

const frontmatter = (dir: string, file: string) => readFileSync(join(dir, file), "utf8").split("---")[1];

describe("world-check --fix: repairs what is mechanical", () => {
  it.each([
    ["unquoted-links", "places/Pier.md"],
    ["bare-names", "places/Pier.md"],
    ["single-related", "places/Pier.md"],
    ["letter-case", "places/Pier.md"],
    ["missing-name-type", "places/Pier.md"],
    ["near-miss-links", "places/Pier.md"],
    ["blank-keys", "places/Pier.md"],
    ["comments", "places/Pier.md"],
  ])("%s: the world passes afterwards, and a plain check agrees", (overlay) => {
    const { dir, status, report } = fix(overlay);
    expect(report.problems).toEqual([]);
    expect(report.ok).toBe(true);
    expect(status).toBe(0);
    expect(checkJson(dir).report).toEqual({ ok: true, problems: [] });
  });

  it("quotes unquoted wikilinks", () => {
    const { dir } = fix("unquoted-links");
    expect(frontmatter(dir, "places/Pier.md")).toContain('parent: "[[Greyhaven]]"');
    expect(frontmatter(dir, "places/Pier.md")).toMatch(/- "\[\[Lantern Guild\]\]"\n\s+- "\[\[The Fog Isles\]\]"/);
  });

  it("turns a bare element name into a link to it", () => {
    const { dir } = fix("bare-names");
    expect(frontmatter(dir, "places/Pier.md")).toContain('parent: "[[Greyhaven]]"');
    expect(frontmatter(dir, "places/Pier.md")).toContain('- "[[Lantern Guild]]"');
  });

  it("wraps a single related link in a list", () => {
    const { dir } = fix("single-related");
    expect(frontmatter(dir, "places/Pier.md")).toMatch(/related:\n\s+- "\[\[Greyhaven\]\]"/);
  });

  it("fixes the letter case of types, subtypes and choices", () => {
    const { dir } = fix("letter-case");
    expect(frontmatter(dir, "places/Pier.md")).toContain("type: place\nsubtype: building");
    expect(frontmatter(dir, "texts/Ledger.md")).toContain("subtype: artifact");
    expect(frontmatter(dir, "texts/Ledger.md")).toContain("reliability: partial");
  });

  it("fills a missing name from the file name and a missing type from the folder", () => {
    const { dir } = fix("missing-name-type");
    expect(frontmatter(dir, "places/Pier.md")).toMatch(/^\nname: Pier\ntype: place\nsubtype: building\n/);
  });

  it("repoints a near-miss link at its only match, keeping its heading and alias", () => {
    const { dir } = fix("near-miss-links");
    const fm = frontmatter(dir, "places/Pier.md");
    expect(fm).toContain('parent: "[[Greyhaven]]"');
    expect(fm).toContain('- "[[Lantern Guild#Dues|the guild]]"');
    expect(fm).toContain('- "[[The Fog Isles]]"');
  });

  it("fills a blank name or type in place, never adding a second key", () => {
    const { dir } = fix("blank-keys");
    expect(frontmatter(dir, "places/Pier.md")).toBe("\nname: Pier\ntype: place\nsubtype: building\n");
  });

  it("keeps comments on the fields it repairs", () => {
    const { dir } = fix("comments");
    expect(frontmatter(dir, "places/Pier.md")).toContain('# where it stands\nparent: "[[Greyhaven]]" # the town');
  });

  it("says what it did when an unquoted link is also repointed", () => {
    const dir = worldWith("autofix/comments");
    const path = join(dir, "places/Pier.md");
    writeFileSync(path, readFileSync(path, "utf8").replace('"[[Grey-haven]]"', "[[Grey-haven|town]]"));
    const report = JSON.parse(run("world-check", [dir, "--fix", "--json"]).stdout);
    expect(report.fixed[0].message).toContain("repointed [[Grey-haven]] at [[Greyhaven]]");
    expect(frontmatter(dir, "places/Pier.md")).toContain('parent: "[[Greyhaven|town]]"');
  });

  it("leaves a heading-only link for the creator, rather than reading it as a name", () => {
    const { dir, report } = fix("heading-link");
    expect(report.fixed).toEqual([]);
    expect(frontmatter(dir, "places/Pier.md")).toContain('parent: "[[#Grey-haven]]"');
  });

  it("lists each repair it made", () => {
    const { report } = fix("unquoted-links");
    expect(codesAndFiles({ problems: report.fixed })).toEqual([
      { code: "element-invalid-field", file: "places/Pier.md", field: "parent", line: undefined },
      { code: "element-invalid-field", file: "places/Pier.md", field: "related", line: undefined },
    ]);
  });

  it("keeps the body and the field order", () => {
    const { dir } = fix("unquoted-links");
    const text = readFileSync(join(dir, "places/Pier.md"), "utf8");
    expect(text).toMatch(/^---\nname: Pier\ntype: place\nsubtype: building\nparent: /);
    expect(text).toContain("\n---\n\n# Pier\n\nWhere the lantern boats tie up.\n\n> [!sparks]");
  });

  it("leaves a valid world byte-for-byte alone", () => {
    const dir = worldWith();
    const before = readFileSync(join(dir, "places/Greyhaven.md"), "utf8");
    const report = JSON.parse(run("world-check", [dir, "--fix", "--json"]).stdout);
    expect(report).toEqual({ ok: true, problems: [], fixed: [] });
    expect(readFileSync(join(dir, "places/Greyhaven.md"), "utf8")).toBe(before);
  });
});

describe("world-check --fix: reports what is ambiguous", () => {
  it("leaves ambiguous problems as they were, and changes no file", () => {
    const { dir, status, report } = fix("ambiguous");
    expect(codesAndFiles(report)).toEqual([
      { code: "element-wrong-type", file: "places/Booth.md", field: "type", line: undefined },
      { code: "element-unresolved-link", file: "places/Pier.md", field: "parent", line: undefined },
      { code: "element-invalid-field", file: "places/Pier.md", field: "related", line: undefined },
      { code: "element-missing-field", file: "places/Stall.md", field: "subtype", line: undefined },
      { code: "element-unresolved-link", file: "places/Stall.md", field: "related", line: undefined },
    ]);
    expect(report.fixed).toEqual([]);
    expect(status).toBe(1);
    expect(frontmatter(dir, "places/Pier.md")).toContain('parent: "[[Oldtown]]"');
  });

  it("names every candidate for a link with more than one match", () => {
    const { report } = fix("ambiguous");
    const oldtown = report.problems.find((p: { field?: string; code: string }) => p.code === "element-unresolved-link" && p.field === "parent");
    expect(oldtown.candidates).toEqual(["factions/Old-Town.md", "places/Old Town.md"]);
    expect(oldtown.message).toContain("[[Old Town]]");
    expect(oldtown.message).toContain("[[Old-Town]]");
  });

  it("gives no candidates when nothing comes close", () => {
    const { report } = fix("ambiguous");
    const harbour = report.problems.find((p: { field?: string; code: string }) => p.code === "element-unresolved-link" && p.field === "related");
    expect(harbour.candidates).toBeUndefined();
  });

  it("without --fix, reports the same problems and changes nothing", () => {
    const dir = worldWith("autofix/unquoted-links");
    const before = readFileSync(join(dir, "places/Pier.md"), "utf8");
    const { report } = checkJson(dir);
    expect(report.ok).toBe(false);
    expect(report.fixed).toBeUndefined();
    expect(readFileSync(join(dir, "places/Pier.md"), "utf8")).toBe(before);
  });
});
