import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkJson, codesAndFiles, copyFixture, fixture, run } from "./helpers.js";

const BIBLE = "visual/Style Bible.md";

/** world-valid with the visual-valid overlay: a style bible and one reviewed reference. `edit` rewrites the bible. */
function visualWorld(edit?: (bible: string) => string) {
  const dir = copyFixture("world-valid");
  cpSync(fixture("visual-valid"), dir, { recursive: true });
  if (edit) writeFileSync(join(dir, BIBLE), edit(readFileSync(join(dir, BIBLE), "utf8")));
  return dir;
}

const codes = (dir: string) => codesAndFiles(checkJson(dir).report);

describe("world-check on the visual folder", () => {
  it("accepts a complete style bible and a reviewed reference", () => {
    const { status, report } = checkJson(visualWorld());
    expect(report.problems).toEqual([]);
    expect(status).toBe(0);
  });

  it("asks nothing of a world with no style bible", () => {
    expect(checkJson(copyFixture("world-valid")).report.problems).toEqual([]);
  });

  it("requires the global layer, the shape language, the materials and the concept art form", () => {
    const dir = visualWorld((b) => b.replace(/## Global[\s\S]*?(?=## Region)/, "").replace(/## Shape Language[\s\S]*?(?=## Materials)/, "").replace(/## Form: Concept Art[\s\S]*$/, ""));
    expect(codes(dir)).toEqual([
      { code: "visual-missing-section", file: BIBLE, field: "Global", line: undefined },
      { code: "visual-missing-section", file: BIBLE, field: "Shape Language", line: undefined },
      { code: "visual-missing-section", file: BIBLE, field: "Form: Concept Art", line: undefined },
      // The reference's quality went into the global layer, which is gone.
      { code: "reference-unresolved-link", file: "references/harbour-at-dusk.md", field: undefined, line: 5 },
      { code: "reference-unresolved-link", file: "references/harbour-at-dusk.md", field: undefined, line: 6 },
    ]);
  });

  it("names a section it doesn't know, and one given twice", () => {
    const dir = visualWorld((b) => b.replace("## Shape Language", "## Palette\n\nGrey.\n\n## Region: The Fog Isles\n\n> [!prompt]\n> fog\n\n## Shape Language"));
    expect(codes(dir)).toEqual([
      { code: "visual-unknown-section", file: BIBLE, field: "Palette", line: 17 },
      { code: "visual-duplicate-section", file: BIBLE, field: "Region: The Fog Isles", line: 21 },
    ]);
  });

  it("counts sections and materials whose names differ only in case or punctuation as the same", () => {
    const dir = visualWorld((b) => b.replace("## Shape Language", "## Region: the fog-isles\n\n> [!prompt]\n> fog\n\n## Shape Language").replace("### Lamp Brass", "### salt bleached oak"));
    expect(codes(dir)).toEqual([
      { code: "visual-duplicate-section", file: BIBLE, field: "Region: the fog-isles", line: 17 },
      { code: "visual-duplicate-section", file: BIBLE, field: "salt bleached oak", line: 38 },
    ]);
  });

  it("reads a roughness or metallic that has words after its number", () => {
    const dir = visualWorld((b) => b.replace("- Roughness: 0.85", "- Roughness: 0.85 (very rough)").replace("- Metallic: 1", "- Metallic: 1, polished where handled"));
    expect(codes(dir)).toEqual([]);
  });

  it("needs exactly one prompt in each layer and form", () => {
    const dir = visualWorld((b) =>
      b
        .replace("> [!prompt]\n> dense low fog, silhouettes fading with distance, soft lost edges, damp stone and timber\n", "")
        .replace("## Form: Concept Art\n", "## Form: Concept Art\n\n> [!prompt]\n> a second prompt\n"),
    );
    expect(codes(dir)).toEqual([
      { code: "visual-missing-prompt", file: BIBLE, field: "Region: The Fog Isles", line: 10 },
      { code: "visual-extra-prompt", file: BIBLE, field: "Form: Concept Art", line: 37 },
    ]);
  });

  it("counts an empty prompt as missing", () => {
    const dir = visualWorld((b) => b.replace("> muted grey-blue sea palette, overcast diffuse light, a single warm lamp glow as the focal accent, weathered surfaces\n", ""));
    expect(codes(dir)).toEqual([{ code: "visual-missing-prompt", file: BIBLE, field: "Global", line: 3 }]);
  });

  it("needs proportions, silhouettes, edges and dimensions in the shape language", () => {
    const dir = visualWorld((b) => b.replace("- Edges: worn and rounded, never sharp\n", "").replace("- Dimensions: buildings two storeys at most, towers the exception\n", "- Dimensions:\n"));
    expect(codes(dir)).toEqual([
      { code: "visual-shape-missing", file: BIBLE, field: "Edges", line: 17 },
      { code: "visual-shape-missing", file: BIBLE, field: "Dimensions", line: 17 },
    ]);
  });

  it("needs at least one named material, each with a base color, and roughness and metallic from 0 to 1", () => {
    const dir = visualWorld((b) => b.replace("- Roughness: 0.85\n", "").replace("- Metallic: 1\n", "- Metallic: shiny\n").replace("- Base color: warm dull gold, #a8823c\n", ""));
    expect(codes(dir)).toEqual([
      { code: "visual-material-invalid", file: BIBLE, field: "Salt-Bleached Oak: Roughness", line: 26 },
      { code: "visual-material-invalid", file: BIBLE, field: "Lamp Brass: Base color", line: 32 },
      { code: "visual-material-invalid", file: BIBLE, field: "Lamp Brass: Metallic", line: 32 },
    ]);
    const none = visualWorld((b) => b.replace(/### Salt-Bleached Oak[\s\S]*?(?=## Form)/, ""));
    expect(codes(none)).toEqual([{ code: "visual-material-invalid", file: BIBLE, field: "Materials", line: 24 }]);
  });

  it("keeps the visual folder to the style bible, locked references and iterations", () => {
    const dir = visualWorld();
    writeFileSync(join(dir, "visual", "Notes.md"), "# Notes\n");
    cpSync(join(dir, "references", "harbour-at-dusk.png"), join(dir, "visual", "harbour.png"));
    mkdirSync(join(dir, "visual", "references"), { recursive: true });
    writeFileSync(join(dir, "visual", "references", "Lamp-Keeper.md"), "# Lamp-Keeper\n");
    mkdirSync(join(dir, "visual", "iterations"), { recursive: true });
    writeFileSync(join(dir, "visual", "iterations", "try-3.png"), "");
    expect(codes(dir)).toEqual([
      { code: "visual-unexpected-file", file: "visual/Notes.md", field: undefined, line: undefined },
      { code: "visual-unexpected-file", file: "visual/harbour.png", field: undefined, line: undefined },
    ]);
  });

  it("checks a reference note: its own image is beside it, and each liked quality links the style bible section it went to", () => {
    const dir = visualWorld();
    const note = join(dir, "references", "harbour-at-dusk.md");
    // Line 7 resolves; line 8 names no section; line 9 names one the bible doesn't have.
    writeFileSync(note, readFileSync(note, "utf8") + "- the fog: [[visual/Style Bible#Region: The Fog Isles]]\n- the warm light\n- rim light: [[visual/Style Bible#Lighting]]\n");
    // An image whose name only starts with the note's is not its image.
    writeFileSync(join(dir, "references", "lost.cliffs.png"), "");
    writeFileSync(join(dir, "references", "lost.md"), "# lost.png\n\n## Liked\n\n- the fog: [[visual/Style Bible#Global]]\n");
    // A reference the creator liked nothing in says so.
    writeFileSync(join(dir, "references", "dull.png"), "");
    writeFileSync(join(dir, "references", "dull.md"), "# dull.png\n\n## Liked\n\n- nothing\n");
    writeFileSync(join(dir, "references", "empty.png"), "");
    writeFileSync(join(dir, "references", "empty.md"), "# empty.png\n\n## Liked\n");
    expect(codes(dir)).toEqual([
      { code: "reference-invalid-note", file: "references/empty.md", field: "Liked", line: undefined },
      { code: "reference-unresolved-link", file: "references/harbour-at-dusk.md", field: undefined, line: 8 },
      { code: "reference-unresolved-link", file: "references/harbour-at-dusk.md", field: undefined, line: 9 },
      { code: "reference-missing-image", file: "references/lost.md", field: undefined, line: undefined },
    ]);
  });
});

describe("world-prompt", () => {
  const prompt = (dir: string, ...args: string[]) => run("world-prompt", [dir, ...args]);

  it("assembles global + region + form + subject, in that order", () => {
    const dir = visualWorld();
    const result = prompt(dir, "a harbour lamp-keeper", "--region", "The Fog Isles", "--form", "Concept Art", "--json");
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const { blocks, prompt: text } = JSON.parse(result.stdout);
    expect(blocks).toEqual([
      { layer: "global", text: "muted grey-blue sea palette, overcast diffuse light, a single warm lamp glow as the focal accent, weathered surfaces" },
      { layer: "region", name: "The Fog Isles", text: "dense low fog, silhouettes fading with distance, soft lost edges, damp stone and timber" },
      { layer: "form", name: "Concept Art", text: "painterly concept art, full scene, readable silhouettes, muted values with one warm accent" },
      { layer: "subject", text: "a harbour lamp-keeper" },
    ]);
    expect(text).toBe(blocks.map((b: { text: string }) => b.text).join("\n\n"));
    expect(prompt(dir, "a harbour lamp-keeper", "--region", "The Fog Isles").stdout).toBe(text + "\n");
  });

  it("uses the concept art form by default, and no region block when none is asked for", () => {
    const { blocks } = JSON.parse(prompt(visualWorld(), "a lighthouse", "--json").stdout);
    expect(blocks.map((b: { layer: string; name?: string }) => [b.layer, b.name])).toEqual([
      ["global", undefined],
      ["form", "Concept Art"],
      ["subject", undefined],
    ]);
  });

  it("matches region and form names whatever their case, and the form's slug", () => {
    const { blocks } = JSON.parse(prompt(visualWorld(), "a lighthouse", "--region", "the fog isles", "--form", "concept-art", "--json").stdout);
    expect(blocks.map((b: { name?: string }) => b.name)).toEqual([undefined, "The Fog Isles", "Concept Art", undefined]);
  });

  it("names the regions and forms there are when asked for one that isn't", () => {
    const dir = visualWorld();
    const region = prompt(dir, "a lighthouse", "--region", "Greyhaven");
    expect(region.status).toBe(1);
    expect(region.stdout).toContain('no region "Greyhaven". Regions: The Fog Isles.');
    const form = prompt(dir, "a lighthouse", "--form", "Icon");
    expect(form.status).toBe(1);
    expect(form.stdout).toContain('no form "Icon". Forms: Concept Art.');
  });

  it("refuses without a style bible, or with one that world-check rejects", () => {
    const none = prompt(copyFixture("world-valid"), "a lighthouse");
    expect(none.status).toBe(1);
    expect(none.stdout).toContain("visual/Style Bible.md doesn't exist");
    const broken = prompt(visualWorld((b) => b.replace(/> \[!prompt\]\n> muted.*\n/, "")), "a lighthouse");
    expect(broken.status).toBe(1);
    expect(broken.stdout).toContain("visual-missing-prompt");
  });

  it("tells region and form names apart in any script", () => {
    const dir = visualWorld((b) => b + "\n## Region: 霧の島\n\n> [!prompt]\n> mist\n\n## Region: 火の山\n\n> [!prompt]\n> ash\n");
    const { blocks } = JSON.parse(prompt(dir, "a lighthouse", "--region", "火の山", "--json").stdout);
    expect(blocks[1]).toEqual({ layer: "region", name: "火の山", text: "ash" });
  });

  it("needs a subject, and a world folder that exists", () => {
    expect(run("world-prompt", []).status).toBe(2);
    expect(run("world-prompt", ["/no/such/world", "a lighthouse"]).status).toBe(2);
  });
});

describe("world-agents and VISUAL.md", () => {
  it("writes VISUAL.md from the style bible, and points AGENTS.md to it", () => {
    const dir = visualWorld();
    expect(run("world-agents", [dir]).status).toBe(0);
    const guide = readFileSync(join(dir, "VISUAL.md"), "utf8");
    // How to assemble a prompt for any subject, from the blocks there are.
    for (const text of ["## Global", "> [!prompt]", "The Fog Isles", "Concept Art", "world-prompt", "Salt-Bleached Oak"]) expect(guide).toContain(text);
    expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).toContain("VISUAL.md");
  });

  it("rewrites VISUAL.md when the style bible changes, and removes it with the bible", () => {
    const dir = visualWorld();
    run("world-agents", [dir]);
    const before = readFileSync(join(dir, "VISUAL.md"), "utf8");
    writeFileSync(join(dir, BIBLE), readFileSync(join(dir, BIBLE), "utf8") + "\n## Region: Greyhaven\n\n> [!prompt]\n> lamplit wet cobbles\n");
    run("world-agents", [dir]);
    const after = readFileSync(join(dir, "VISUAL.md"), "utf8");
    expect(after).not.toBe(before);
    expect(after).toContain("Greyhaven");
    rmSync(join(dir, BIBLE));
    run("world-agents", [dir]);
    expect(existsSync(join(dir, "VISUAL.md"))).toBe(false);
    expect(readFileSync(join(dir, "AGENTS.md"), "utf8")).not.toContain("VISUAL.md");
  });

  it("writes no VISUAL.md for a style bible world-check rejects", () => {
    const dir = visualWorld((b) => b.replace("## Global", "## Globals"));
    const result = run("world-agents", [dir]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("visual-");
    expect(existsSync(join(dir, "VISUAL.md"))).toBe(false);
  });
});
