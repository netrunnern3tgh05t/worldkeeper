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
    ["secret-malformed", [{ code: "secret-malformed", file: "story/Loose Truth.md", field: undefined, line: 11 }]],
    ["secret-missing-audience", [{ code: "secret-missing-audience", file: "story/Open Secret.md", field: undefined, line: 9 }]],
    ["secret-unknown-audience", [{ code: "secret-unknown-audience", file: "story/Wrong Ears.md", field: undefined, line: 9 }]],
    ["text-missing-narrator", [{ code: "element-missing-field", file: "texts/Rumour.md", field: "narrator" }]],
    ["text-missing-reliability", [{ code: "element-missing-field", file: "texts/Rumour.md", field: "reliability" }]],
    ["text-missing-truth", [{ code: "element-missing-field", file: "texts/Rumour.md", field: "truth" }]],
    ["inferred-marker", [{ code: "inferred-marker", file: "story/The Drowned Bell.md", field: undefined, line: 10 }]],
    ["sparks-missing", [{ code: "sparks-missing", file: "places/Sparkless.md", field: undefined }]],
    ["sparks-not-last", [{ code: "sparks-not-last", file: "places/Afterword.md", field: undefined, line: 9 }]],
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
  const element = (fields: string) =>
    `---\nname: X\ntype: place\nsubtype: building\n${fields}\n---\n\n> [!sparks]\n> - Why here?\n`;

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

describe("world-check: secrets", () => {
  const element = (body: string) =>
    `---\nname: X\ntype: place\nsubtype: building\n---\n\n${body}\n\n> [!sparks]\n> - Why here?\n`;
  const problemsFor = (body: string) => {
    const dir = worldWith();
    writeFileSync(join(dir, "places", "X.md"), element(body));
    return checkJson(dir).report.problems;
  };

  it("reports an empty secret callout as malformed", () => {
    expect(problemsFor("> [!secret] audience: gm")).toEqual([expect.objectContaining({ code: "secret-malformed" })]);
  });

  it.each(["> [!secret audience: gm\n> Truth.", "> [!Secret]audience gm\n> Truth."])(
    "reports a secret header it can't read as malformed: %s",
    (body) => {
      expect(problemsFor(body).map((p: { code: string }) => p.code)).toEqual(["secret-malformed"]);
    },
  );

  it("names the unknown audience", () => {
    const [problem] = problemsFor("> [!secret] audience: gm, everyone\n> Truth.");
    expect(problem).toEqual(expect.objectContaining({ code: "secret-unknown-audience" }));
    expect(problem.message).toContain("everyone");
  });

  it.each([
    ["nested in another callout", "> [!note] Rumour\n> > [!secret] audience: everyone\n> > The truth."],
    ["inside a callout in a list item", "- > [!secret] audience: everyone\n  > The truth."],
  ])("checks a secret %s", (_where, body) => {
    expect(problemsFor(body).map((p: { code: string }) => p.code)).toEqual(["secret-unknown-audience"]);
  });

  it("reports a secret header in the middle of a blockquote, which Obsidian shows as plain text", () => {
    const problems = problemsFor("> [!note] Rumour\n> People say things.\n> [!secret] audience: gm\n> The truth.");
    expect(problems.map((p: { code: string }) => p.code)).toEqual(["secret-malformed"]);
  });

  it.each([
    ["indented", "  > [!secret] audience: gm\n  > The truth."],
    ["with a capitalised audience", "> [!secret] Audience: GM, Players\n> The truth."],
    ["inside a fenced code block", "```\n> [!secret] audience: nobody\n```"],
  ])("accepts a secret %s", (_how, body) => {
    expect(problemsFor(body)).toEqual([]);
  });

  it("ignores a secret example inside an Obsidian comment", () => {
    expect(problemsFor("%%\n> [!secret] audience: nobody\n%%")).toEqual([]);
  });
});

describe("world-check: texts", () => {
  const text = (fields: string) =>
    `---\nname: T\ntype: text\nsubtype: artifact\nnarrator: a sailor\n${fields}\n---\n\n> [!sparks]\n> - Who?\n`;
  const problemsFor = (fields: string) => {
    const dir = worldWith();
    writeFileSync(join(dir, "texts", "T.md"), text(fields));
    return codesAndFiles(checkJson(dir).report);
  };

  it.each(["true", "false", "partial", '"true"'])("accepts reliability %s", (value) => {
    expect(problemsFor(`reliability: ${value}\ntruth: "[[The Broken Treaty]]"`)).toEqual([]);
  });

  it("rejects any other reliability", () => {
    expect(problemsFor('reliability: mostly\ntruth: "[[The Broken Treaty]]"')).toEqual([
      { code: "element-invalid-field", file: "texts/T.md", field: "reliability" },
    ]);
  });

  it("requires the truth link to resolve", () => {
    expect(problemsFor('reliability: true\ntruth: "[[Nowhere]]"')).toEqual([
      { code: "element-unresolved-link", file: "texts/T.md", field: "truth" },
    ]);
  });

  it("doesn't ask other types for text fields", () => {
    expect(checkJson(worldWith()).report.ok).toBe(true);
  });
});

describe("world-check: unconfirmed material", () => {
  const problemsFor = (frontmatter: string, body: string) => {
    const dir = worldWith();
    writeFileSync(
      join(dir, "places", "X.md"),
      `---\nname: X\ntype: place\nsubtype: building\n${frontmatter}\n---\n\n${body}\n\n> [!sparks]\n> - Why here?\n`,
    );
    return checkJson(dir).report.problems;
  };

  it.each([
    "Built by sailors (unconfirmed).",
    "Built by sailors. #assumption",
    "Founded in TBD.",
    "TODO: who rules here?",
    "> [!inferred]\n> Probably sailors.",
    "Built by sailors [speculation: from the fishwife's tale].",
    "%% guessed: (unverified) %%",
  ])("reports a marker in: %s", (body) => {
    expect(problemsFor("", body).map((p: { code: string }) => p.code)).toEqual(["inferred-marker"]);
  });

  it.each(["status: unconfirmed", "tags: [inferred]", "tags:\n  - harbour\n  - TBD"])(
    "reports a marker in frontmatter: %s",
    (frontmatter) => {
      expect(problemsFor(frontmatter, "Text.").map((p: { code: string }) => p.code)).toEqual(["inferred-marker"]);
    },
  );

  it.each([
    "The priest (assumed dead) returned.",
    "They drank at the (Placeholder Inn).",
    "Read [Guess the Riddle](https://example.com) for more.",
    "Lessons were held at [[Assumption Bay]].",
  ])("leaves brackets that merely start with a marker word alone: %s", (body) => {
    expect(problemsFor("", body)).toEqual([]);
  });

  it("leaves a name that is a marker word alone", () => {
    const dir = worldWith();
    writeFileSync(
      join(dir, "places", "Assumption.md"),
      "---\nname: Assumption\ntype: place\nsubtype: building\nrelated: [\"[[Greyhaven]]\"]\n---\n\n> [!sparks]\n> - Who?\n",
    );
    expect(checkJson(dir).report.problems).toEqual([]);
  });

  it("leaves in-world prose that uses the same words alone", () => {
    expect(problemsFor("", "The priests assumed the fog was a punishment. Their todo lists were long; speculation ran wild.")).toEqual([]);
  });
});
