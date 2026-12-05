import { describe, expect, it } from "vitest";
import { run, worldWith } from "./helpers.js";

interface Candidate {
  id: string;
  reason: string;
  hooks: string[];
  referenced_by: string[];
}

function gaps(...overlays: string[]) {
  const result = run("world-check", ["gaps", worldWith(...overlays), "--json"]);
  return { ...result, candidates: (result.stdout ? JSON.parse(result.stdout).candidates : []) as Candidate[] };
}

const SPARKS = ["Who profits from this?", "What do children say about it?", "What changed ten years ago?", "Who would destroy it, and why?", "What does it smell like?"];
const sparks = (file: string, hooks: string[] = []) =>
  SPARKS.map((q) => ({ id: `${file}#spark:${q}`, reason: "spark", file, question: q, hooks, referenced_by: [] }));

describe("world-check gaps", () => {
  it("lists every candidate, with its reason, in the order of the files", () => {
    const { status, candidates } = gaps("gaps");
    const guild = "factions/Lantern Guild.md";
    const greyhaven = "places/Greyhaven.md";
    const treaty = "story/The Broken Treaty.md";
    const heading = (file: string, h: string, line: number, reason = "empty-heading", hooks: string[] = [], referenced_by: string[] = []) =>
      ({ id: `${file}#${h}`, reason, file, heading: h, line, hooks, referenced_by });
    expect(candidates).toEqual([
      heading(guild, "Leadership", 13),
      heading(guild, "Assets", 17),
      heading(guild, "Allies", 21),
      ...sparks(guild),
      // Lantern Guild links to [[places/Greyhaven#History]]; the hook links to Greyhaven#Defences.
      heading(greyhaven, "History", 18, "empty-heading", [], [guild]),
      heading(greyhaven, "Defences", 20, "hook-dependency", [treaty], [treaty]),
      ...sparks(greyhaven),
      ...sparks("places/The Fog Isles.md"),
      heading(treaty, "Who Is Involved", 22, "hook-dependency", [treaty]),
      ...sparks(treaty), // its blank "> -" spark is no question; a hook's sparks aren't dependencies by being there
      ...["Who first told this tale?", "What does it get right?"].map((q) => ({ id: `texts/The Fishwife's Tale.md#spark:${q}`, reason: "spark", file: "texts/The Fishwife's Tale.md", question: q, hooks: [], referenced_by: [] })),
      { id: "link:the drowned signatory", reason: "dangling-link", target: "The Drowned Signatory", hooks: [treaty], referenced_by: [treaty] },
      { id: "link:tide wardens", reason: "dangling-link", target: "Tide Wardens", hooks: [], referenced_by: [guild, greyhaven] },
    ]);
    expect(status).toBe(0);
  });

  it("finds only sparks in a world with nothing else left open", () => {
    const { candidates } = gaps();
    expect(candidates.every((c) => c.reason === "spark")).toBe(true);
    expect(candidates).toHaveLength(22);
  });

  it("counts a heading as answered by text, a secret or a filled sub-heading, not by a comment", () => {
    const ids = gaps("gaps").candidates.map((c) => c.id);
    expect(ids).not.toContain("story/The Broken Treaty.md#Stakes"); // a secret
    expect(ids).not.toContain("factions/Lantern Guild.md#Relations"); // its ### Rivals has text
    expect(ids).toContain("factions/Lantern Guild.md#Leadership"); // only a %% comment %%
  });

  it("reads headings and links the way Obsidian does", () => {
    const edge = gaps("gaps-edge").candidates.filter((c) => c.id.startsWith("places/Edge.md#") && c.reason !== "spark" || c.id.startsWith("link:"));
    expect(edge.map((c) => c.id)).toEqual([
      "places/Edge.md#Notes",
      "places/Edge.md#Notes (2)", // the same heading twice: two candidates, two ids
      "places/Edge.md#C#", // a closing # needs a space before it
      "places/Edge.md#Commented", // a multi-line HTML comment is no answer
      "places/Edge.md#Ruled", // nor is a thematic break
      "places/Edge.md#Before H1", // an H1 ends the section
      "places/Edge.md#Depth", // under the H1, empty; the link to it is from its own file, so not a reference
      "link:ghost", // [[Ghost.md]] and [[ghost]] are one missing note
      "link:table ghost", // an alias escaped for a table
    ]);
  });

  it("prints a readable list without --json", () => {
    const result = run("world-check", ["gaps", worldWith("gaps")]);
    expect(result.stdout).toMatch(/^world-check gaps: \d+ gap candidates\./);
    expect(result.stdout).toContain("  places/Greyhaven.md#Defences (hook-dependency: story/The Broken Treaty.md; referenced by story/The Broken Treaty.md)");
    expect(result.stdout).toContain("  [[Tide Wardens]] (dangling-link; referenced by factions/Lantern Guild.md, places/Greyhaven.md)");
    expect(result.stdout).toContain("  places/Greyhaven.md#spark:What does it smell like? (spark)");
    expect(result.status).toBe(0);
  });

  it("is a usage error on a world folder that doesn't exist, or with --fix", () => {
    expect(run("world-check", ["gaps", "/no/such/world"]).status).toBe(2);
    expect(run("world-check", ["gaps", worldWith(), "--fix"]).status).toBe(2);
  });
});
