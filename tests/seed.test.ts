import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixture, run, tempDir } from "./helpers.js";

const valid = fixture("seeds/fog-treaty-seed.md");
const text = readFileSync(valid, "utf8");

/** The valid seed doc with one edit, written to a temp file. */
function seedWith(from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`fixture lacks: ${from}`);
  const path = join(tempDir(), "seed.md");
  writeFileSync(path, text.replace(from, to));
  return path;
}

const codes = (path: string) => {
  const result = run("world-seed", [path, "--json"]);
  expect(result.status).toBe(1);
  return (JSON.parse(result.stdout).problems as { code: string }[]).map((p) => p.code);
};

describe("world-seed", () => {
  it("reads a valid seed doc: title, concept, draft purpose, motivators, open questions", () => {
    const result = run("world-seed", [valid, "--json"]);
    expect(result.status).toBe(0);
    const seed = JSON.parse(result.stdout);
    expect(seed.ok).toBe(true);
    expect(seed.title).toBe("The Fog Treaty");
    expect(seed.concept).toMatch(/^A fog-bound archipelago/);
    expect(seed.purpose).toEqual({
      primary_medium: "novel",
      secondary_media: ["tabletop RPG"],
      rating: "mature",
      touchstones: ["The Name of the Wind", "Disco Elysium"],
      scope: "one archipelago",
    });
    expect(seed.motivators).toEqual([
      { name: "The Broken Treaty", subtype: "hook", text: expect.stringMatching(/^Ten years ago.*signing it\.$/s) },
      { name: "The Last Lighthouse", subtype: "mystery", text: "One lighthouse still burns on the outer isle, and nobody tends it." },
    ]);
    expect(seed.questions).toEqual(["Who signed the treaty?", "What does the fog take from people who stay in it?"]);
  });

  it("prints a one-line summary without --json", () => {
    const result = run("world-seed", [valid]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("The Fog Treaty: 2 motivators, 2 open questions");
  });

  it.each([
    ["## Concept", "## Idea", "seed-missing-section"],
    ["## Open questions", "## Questions", "seed-missing-section"],
    ["# The Fog Treaty\n", "", "seed-missing-title"],
  ])("needs each section: %j → %j", (from, to, code) => {
    expect(codes(seedWith(from, to))).toContain(code);
  });

  it("needs a concept with something in it", () => {
    expect(codes(seedWith(text.slice(text.indexOf("A fog-bound"), text.indexOf("## Draft purpose")), "\n"))).toEqual(["seed-concept-empty"]);
  });

  it.each([
    ["primary_medium: novel", "primary_medium: [novel, game]"],
    ["scope: one archipelago", "size: one archipelago"],
    ["rating: mature", "rating: [mature"],
  ])("refuses a draft purpose with %j → %j", (from, to) => {
    expect(codes(seedWith(from, to))).toEqual(["seed-purpose-invalid"]);
  });

  it("takes a partial draft purpose: the interview fills the rest", () => {
    const result = run("world-seed", [seedWith("rating: mature\n", ""), "--json"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).purpose.rating).toBeUndefined();
  });

  it("needs each motivator's subtype to be a motivator subtype", () => {
    expect(codes(seedWith("Subtype: mystery", "Subtype: legend"))).toEqual(["seed-motivator-invalid"]);
    expect(codes(seedWith("Subtype: hook\n", ""))).toEqual(["seed-motivator-invalid"]);
  });

  it("takes a seed with no motivators yet", () => {
    const start = text.indexOf("### The Broken Treaty");
    const path = seedWith(text.slice(start, text.indexOf("## Open questions")), "None yet.\n\n");
    expect(JSON.parse(run("world-seed", [path, "--json"]).stdout).motivators).toEqual([]);
  });

  it("needs open questions to be questions", () => {
    expect(codes(seedWith("- Who signed the treaty?", "- The signatories"))).toEqual(["seed-question-invalid"]);
  });

  it("refuses a section given twice", () => {
    expect(codes(seedWith("## Open questions", "## Open questions\n\n- Why?\n\n## Open questions"))).toEqual(["seed-duplicate-section"]);
  });

  it("reads headings inside fenced code as code, whatever the fence", () => {
    const path = seedWith("## Draft purpose", "~~~\n# Not the title\n```\n## Concept\n### Not a motivator\n~~~\n\n## Draft purpose");
    const seed = JSON.parse(run("world-seed", [path, "--json"]).stdout);
    expect(seed.title).toBe("The Fog Treaty");
    expect(seed.motivators.map((m: { name: string }) => m.name)).toEqual(["The Broken Treaty", "The Last Lighthouse"]);
  });

  it.each([
    ["```yaml\nprimary", "Some prose.\n\n```yaml\nprimary"],
    ["scope: one archipelago\n```", "scope: one archipelago\n```\n\n```yaml\nrating: teen\n```"],
  ])("needs the draft purpose to be one yaml block and nothing else: %j", (from, to) => {
    expect(codes(seedWith(from, to))).toEqual(["seed-purpose-invalid"]);
  });

  it("needs a primary medium in the draft purpose", () => {
    expect(codes(seedWith("primary_medium: novel\n", ""))).toEqual(["seed-purpose-invalid"]);
  });

  it("needs a motivator to say what it is", () => {
    expect(codes(seedWith("One lighthouse still burns on the outer isle, and nobody tends it.", ""))).toEqual(["seed-motivator-invalid"]);
  });

  it("needs open questions as a list", () => {
    expect(codes(seedWith("- Who signed the treaty?", "Who signed the treaty?"))).toEqual(["seed-question-invalid"]);
  });

  it("is a usage error on a file that doesn't exist", () => {
    expect(run("world-seed", [join(tempDir(), "none.md")]).status).toBe(2);
  });
});
