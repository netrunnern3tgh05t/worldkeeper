import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brokenWorld, checkJson, codesAndFiles, copyFixture, fixture, run, tempDir } from "./helpers.js";

const REQUIRED_FIELDS = [
  "primary_medium",
  "secondary_media",
  "audience",
  "rating",
  "touchstones",
  "scope",
  "gap_priority_rule",
];

function withoutField(field: string) {
  const dir = copyFixture("purpose-complete");
  const path = join(dir, "PURPOSE.md");
  const kept = readFileSync(path, "utf8")
    .split("\n")
    .filter((line, i, lines) => {
      // Drop the field's own line and any indented list items under it.
      if (line.startsWith(`${field}:`)) return false;
      if (line.startsWith("  - ")) {
        const owner = lines.slice(0, i).reverse().find((l) => !l.startsWith("  - "));
        return !owner?.startsWith(`${field}:`);
      }
      return true;
    });
  writeFileSync(path, kept.join("\n"));
  return dir;
}

describe("world-check: PURPOSE", () => {
  it("passes a world whose PURPOSE has every required field", () => {
    const { status, report } = checkJson(fixture("purpose-complete"));
    expect(report).toEqual({ ok: true, problems: [] });
    expect(status).toBe(0);
  });

  it.each(REQUIRED_FIELDS)("reports a missing %s by name", (field) => {
    const { status, report } = checkJson(withoutField(field));
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([
      expect.objectContaining({ code: "purpose-missing-field", file: "PURPOSE.md", field }),
    ]);
    expect(status).toBe(1);
  });
});

describe("world-check: output and usage", () => {
  it("prints a readable summary naming each problem by default", () => {
    const result = run("world-check", [withoutField("scope")]);
    expect(result.stdout).toContain("PURPOSE.md");
    expect(result.stdout).toContain("scope");
    expect(result.stdout).toMatch(/1 problem/);
    expect(result.status).toBe(1);
  });

  it("prints a readable all-clear for a valid world", () => {
    const result = run("world-check", [fixture("purpose-complete")]);
    expect(result.stdout).toMatch(/no problems/i);
    expect(result.status).toBe(0);
  });

  it("exits 2 with a message when the path is not a directory", () => {
    const result = run("world-check", [join(fixture("purpose-complete"), "nope"), "--json"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/not a directory/);
  });

  it("reports a world with no PURPOSE.md", () => {
    const dir = copyFixture("purpose-complete");
    rmSync(join(dir, "PURPOSE.md"));
    const { status, report } = checkJson(dir);
    expect(report.problems).toEqual([expect.objectContaining({ code: "purpose-missing", file: "PURPOSE.md" })]);
    expect(status).toBe(1);
  });
});

describe("world-check: malformed PURPOSE", () => {
  function purposeWith(content: string) {
    const dir = copyFixture("purpose-complete");
    writeFileSync(join(dir, "PURPOSE.md"), content);
    return dir;
  }
  const complete = () => readFileSync(join(fixture("purpose-complete"), "PURPOSE.md"), "utf8");

  it.each([
    ["no frontmatter", "# Purpose\n"],
    ["invalid YAML", "---\nscope: [unclosed\n---\n"],
    ["a non-mapping block", "---\n- a\n- b\n---\n"],
  ])("reports invalid frontmatter for %s", (_name, content) => {
    const { status, report } = checkJson(purposeWith(content));
    expect(report.problems).toEqual([expect.objectContaining({ code: "purpose-invalid-frontmatter" })]);
    expect(status).toBe(1);
  });

  it("treats an empty frontmatter block as every field missing", () => {
    const { report } = checkJson(purposeWith("---\n---\n"));
    expect(report.problems.map((p: { field: string }) => p.field)).toEqual(REQUIRED_FIELDS);
  });

  it("reads a PURPOSE.md that starts with a byte-order mark", () => {
    expect(checkJson(purposeWith("﻿" + complete())).report).toEqual({ ok: true, problems: [] });
  });

  it.each([
    ["an empty mapping", "audience", "{}"],
    ["false", "rating", "false"],
    ["a list of blank strings", "touchstones", '[""]'],
  ])("reports a field whose value is %s as missing", (_name, field, value) => {
    const content = complete().replace(new RegExp(`^${field}:.*$`, "m"), `${field}: ${value}`).replace(/^  - .*\n/gm, "");
    const { report } = checkJson(purposeWith(content.replace(/^(secondary_media|touchstones):$/gm, "$1: [x]")));
    expect(report.problems).toEqual([expect.objectContaining({ code: "purpose-missing-field", field })]);
  });

  it("accepts an explicit empty list of secondary media", () => {
    const content = complete().replace(/^secondary_media:\n  - ttrpg$/m, "secondary_media: []");
    expect(checkJson(purposeWith(content)).report.ok).toBe(true);
  });
});

describe("world-check: arguments", () => {
  it.each([["--jsno"], ["a", "b"]])("exits 2 on bad arguments %s", (...args) => {
    const result = run("world-check", args);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Usage: world-check/);
  });

  it("prints usage on --help and exits 0", () => {
    const result = run("world-check", ["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/Usage: world-check/);
  });
});

describe("world-check: repo setup", () => {
  it.each([
    ["lfs-missing-tracking", ".gitattributes", ["*.webp", "*.glb"]],
    ["ignore-missing-rule", ".gitignore", ["visual/iterations/"]],
  ])("reports %s, naming what is missing", (defect, file, missing) => {
    const { status, report } = checkJson(brokenWorld(defect));
    expect(codesAndFiles(report)).toEqual([{ code: defect, file, field: undefined, line: undefined }]);
    for (const m of missing) expect(report.problems[0].message).toContain(m);
    expect(status).toBe(1);
  });

  it("reports both when the files don't exist", () => {
    const dir = copyFixture("world-valid");
    rmSync(join(dir, ".gitattributes"));
    rmSync(join(dir, ".gitignore"));
    expect(checkJson(dir).report.problems.map((p: { code: string }) => p.code)).toEqual([
      "lfs-missing-tracking",
      "ignore-missing-rule",
    ]);
  });

  it("accepts equivalent ignore rules", () => {
    const dir = copyFixture("world-valid");
    writeFileSync(join(dir, ".gitignore"), "/visual/iterations\n/.env\n");
    expect(checkJson(dir).report.ok).toBe(true);
  });
});
