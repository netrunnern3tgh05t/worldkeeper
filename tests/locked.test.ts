import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkJson, codesAndFiles, fixture, run, worldWith } from "./helpers.js";

const REFS = "visual/references";
const ICON_FORM = "\n## Form: Icon\n\n> [!prompt]\n> flat game icon, single centred object\n";
/** world-valid with the style bible, and the locked concept art and icon made from it. */
const lockedWorld = () => worldWith("visual-valid", "visual-locked");
/** world-valid with the style bible (an Icon form included) and nothing locked yet. */
const unlockedWorld = () => {
  const dir = worldWith("visual-valid");
  writeFileSync(join(dir, "visual", "Style Bible.md"), readFileSync(join(dir, "visual", "Style Bible.md"), "utf8") + ICON_FORM);
  return dir;
};
const codes = (dir: string) => codesAndFiles(checkJson(dir).report);
const edit = (dir: string, file: string, change: (text: string) => string) => writeFileSync(join(dir, file), change(readFileSync(join(dir, file), "utf8")));
/** A baseline image the creator brought back, in the iteration scratch area. */
function baseline(dir: string, name = "harbour-v7.png") {
  mkdirSync(join(dir, "visual", "iterations"), { recursive: true });
  cpSync(join(fixture("visual-valid"), "references", "harbour-at-dusk.png"), join(dir, "visual", "iterations", name));
  return join(dir, "visual", "iterations", name);
}

describe("world-check: locked references", () => {
  it("accepts locked concept art and a derived form made from it, each a note with its image", () => {
    expect(codes(lockedWorld())).toEqual([]);
  });

  it("pairs every locked note with its image, and every locked image with its note", () => {
    const dir = lockedWorld();
    rmSync(join(dir, REFS, "Guild Lantern Icon.png"));
    cpSync(join(dir, REFS, "Harbour at Dusk.png"), join(dir, REFS, "Stray.png"));
    expect(codes(dir)).toEqual([
      { code: "locked-missing-image", file: `${REFS}/Guild Lantern Icon.md`, field: undefined, line: undefined },
      { code: "locked-missing-note", file: `${REFS}/Stray.png`, field: undefined, line: undefined },
    ]);
  });

  it("flags a locked note with more than one image of its name", () => {
    const dir = lockedWorld();
    cpSync(join(dir, REFS, "Harbour at Dusk.png"), join(dir, REFS, "Harbour at Dusk.jpg"));
    expect(codes(dir)).toEqual([{ code: "locked-invalid-note", file: `${REFS}/Harbour at Dusk.md`, field: "image", line: undefined }]);
  });

  it("needs a subject, a form and exactly one prompt block", () => {
    const dir = lockedWorld();
    edit(dir, `${REFS}/Harbour at Dusk.md`, (t) => t.replace(/^subject: .*\n/m, "").replace("> [!prompt]", "> [!prompt]\n> extra\n\n> [!prompt]"));
    edit(dir, `${REFS}/Guild Lantern Icon.md`, (t) => t.replace(/^form: .*\n/m, ""));
    expect(codes(dir)).toEqual([
      { code: "locked-invalid-note", file: `${REFS}/Guild Lantern Icon.md`, field: "form", line: undefined },
      { code: "locked-invalid-note", file: `${REFS}/Harbour at Dusk.md`, field: "subject", line: undefined },
      { code: "locked-invalid-note", file: `${REFS}/Harbour at Dusk.md`, field: "prompt", line: undefined },
    ]);
  });

  it("names a form or region the style bible doesn't have", () => {
    const dir = lockedWorld();
    edit(dir, `${REFS}/Harbour at Dusk.md`, (t) => t.replace("region: The Fog Isles", "region: The Ash Coast"));
    edit(dir, `${REFS}/Guild Lantern Icon.md`, (t) => t.replace("form: Icon", "form: Sketch"));
    expect(codes(dir)).toEqual([
      { code: "locked-unknown-name", file: `${REFS}/Guild Lantern Icon.md`, field: "form", line: undefined },
      { code: "locked-unknown-name", file: `${REFS}/Harbour at Dusk.md`, field: "region", line: undefined },
    ]);
  });

  it("needs a derived form to come from a locked concept art piece", () => {
    const dir = lockedWorld();
    edit(dir, `${REFS}/Guild Lantern Icon.md`, (t) => t.replace(/^from: .*\n/m, ""));
    cpSync(join(dir, REFS, "Guild Lantern Icon.md"), join(dir, REFS, "Second Icon.md"));
    cpSync(join(dir, REFS, "Guild Lantern Icon.png"), join(dir, REFS, "Second Icon.png"));
    edit(dir, `${REFS}/Second Icon.md`, (t) => t.replace("form: Icon", "form: Icon\nfrom: Guild Lantern Icon"));
    expect(codes(dir)).toEqual([
      { code: "locked-derived-without-concept-art", file: `${REFS}/Guild Lantern Icon.md`, field: "from", line: undefined },
      { code: "locked-derived-without-concept-art", file: `${REFS}/Second Icon.md`, field: "from", line: undefined },
    ]);
  });
});

describe("world-generate (manual mode)", () => {
  const generate = (dir: string, ...args: string[]) => run("world-generate", [dir, ...args]);

  it("writes the assembled prompt to a new round in the iteration folder, and says where to drop the results", () => {
    const dir = unlockedWorld();
    const first = generate(dir, "the harbour at dusk", "--region", "The Fog Isles");
    expect(first.status).toBe(0);
    const prompt = run("world-prompt", [dir, "the harbour at dusk", "--region", "The Fog Isles"]).stdout.trim();
    expect(readFileSync(join(dir, "visual", "iterations", "round-1", "prompt.txt"), "utf8").trim()).toBe(prompt);
    expect(first.stdout).toContain(prompt);
    expect(first.stdout).toContain(join(dir, "visual", "iterations", "round-1"));
    const second = JSON.parse(generate(dir, "the harbour at dusk", "--json").stdout);
    expect(second).toMatchObject({ mode: "manual", dir: join(dir, "visual", "iterations", "round-2"), references: [] });
  });

  it("keeps the iteration scratch out of git", () => {
    const dir = unlockedWorld();
    generate(dir, "the harbour at dusk");
    spawnSync("git", ["init", "-q", dir]);
    const ignored = spawnSync("git", ["-C", dir, "check-ignore", "-q", "visual/iterations/round-1/prompt.txt"]);
    expect(ignored.status).toBe(0);
  });

  it("asks for a locked concept art piece before a derived form", () => {
    const none = unlockedWorld();
    const refused = generate(none, "a Lantern Guild lamp", "--form", "Icon");
    expect(refused.status).toBe(1);
    expect(refused.stdout).toMatch(/no locked concept art yet/i);
    expect(existsSync(join(none, "visual", "iterations"))).toBe(false);

    const dir = lockedWorld();
    expect(generate(dir, "a Lantern Guild lamp", "--form", "Icon").stdout).toMatch(/--from.*Harbour at Dusk/s);
    expect(generate(dir, "a Lantern Guild lamp", "--form", "Icon", "--from", "Guild Lantern Icon").status).toBe(1);
    const made = JSON.parse(generate(dir, "a Lantern Guild lamp", "--form", "Icon", "--from", "harbour at dusk", "--json").stdout);
    expect(made.references).toEqual([join(dir, REFS, "Harbour at Dusk.png")]);
    expect(readFileSync(join(made.dir, "references.txt"), "utf8").trim()).toBe(join(dir, REFS, "Harbour at Dusk.png"));
  });

  it("runs manually, saying so, when the world is set to live but no live generator is available", () => {
    const dir = unlockedWorld();
    edit(dir, "world.yaml", (t) => t.replace("generation: manual", "generation: live"));
    const result = generate(dir, "the harbour at dusk");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/no live generator/i);
    expect(existsSync(join(dir, "visual", "iterations", "round-1", "prompt.txt"))).toBe(true);
  });

  it("needs its reference images to exist, and to be images", () => {
    const dir = unlockedWorld();
    expect(generate(dir, "the harbour", "--ref", join(dir, "nope.png")).status).toBe(1);
    expect(generate(dir, "the harbour", "--ref", join(dir, "world.yaml")).status).toBe(1);
  });

  it("copies the reference images into the round, with the prompt", () => {
    const dir = lockedWorld();
    const made = JSON.parse(generate(dir, "a lamp", "--form", "Icon", "--from", "Harbour at Dusk", "--json").stdout);
    expect(readdirSync(join(made.dir, "references"))).toEqual(["Harbour at Dusk.png"]);
  });

  it("reports a world.yaml it can't read, instead of crashing", () => {
    const dir = unlockedWorld();
    writeFileSync(join(dir, "world.yaml"), "generation: [\n");
    const result = generate(dir, "the harbour");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("world.yaml");
    expect(result.stderr).toBe("");
  });
});

describe("world-lock", () => {
  const lock = (dir: string, ...args: string[]) => run("world-lock", [dir, ...args]);

  it("won't take a name an image in the locked folder already has", () => {
    const dir = lockedWorld();
    cpSync(join(dir, REFS, "Harbour at Dusk.png"), join(dir, REFS, "Owl.jpg"));
    expect(lock(dir, baseline(dir), "--name", "Owl", "--subject", "an owl").status).toBe(1);
    expect(existsSync(join(dir, REFS, "Owl.md"))).toBe(false);
  });

  it("checks --from as world-generate does: a locked concept art piece with its image", () => {
    const dir = lockedWorld();
    rmSync(join(dir, REFS, "Harbour at Dusk.png"));
    const image = baseline(dir, "lamp-v2.png");
    expect(lock(dir, image, "--name", "Lamp Icon", "--subject", "a lamp", "--form", "Icon", "--from", "Harbour at Dusk").status).toBe(1);
    expect(run("world-generate", [dir, "a lamp", "--form", "Icon", "--from", "Harbour at Dusk"]).status).toBe(1);
  });

  it("locks the chosen image as concept art: the image and a note with the assembled prompt, which world-check accepts", () => {
    const dir = unlockedWorld();
    const image = baseline(dir);
    const result = lock(dir, image, "--name", "Harbour at Dusk", "--subject", "the harbour at dusk", "--region", "the fog isles");
    expect(result.status).toBe(0);
    expect(readFileSync(join(dir, REFS, "Harbour at Dusk.png"))).toEqual(readFileSync(image));
    const note = readFileSync(join(dir, REFS, "Harbour at Dusk.md"), "utf8");
    expect(note).toContain("form: Concept Art");
    expect(note).toContain("region: The Fog Isles");
    const prompt = run("world-prompt", [dir, "the harbour at dusk", "--region", "The Fog Isles"]).stdout.trim();
    expect(note).toContain(prompt.split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n"));
    expect(codes(dir)).toEqual([]);
  });

  it("locks a derived form from a locked concept art piece", () => {
    const dir = lockedWorld();
    const image = baseline(dir, "lamp-v2.png");
    expect(lock(dir, image, "--name", "Lamp Icon", "--subject", "a lamp", "--form", "icon", "--from", "Harbour at Dusk").status).toBe(0);
    expect(readFileSync(join(dir, REFS, "Lamp Icon.md"), "utf8")).toMatch(/^form: Icon\nfrom: Harbour at Dusk$/m);
    expect(codes(dir)).toEqual([]);
  });

  it("writes nothing when it can't lock: a derived form without concept art, a name taken, an unknown form, a missing image", () => {
    const dir = lockedWorld();
    const image = baseline(dir);
    const before = readdirSync(join(dir, REFS)).sort();
    for (const args of [
      [image, "--name", "Lamp Icon", "--subject", "a lamp", "--form", "Icon"],
      [image, "--name", "harbour at dusk", "--subject", "the harbour"],
      [image, "--name", "Lamp Sketch", "--subject", "a lamp", "--form", "Sketch"],
      [join(dir, "nope.png"), "--name", "Nope", "--subject", "nothing"],
      [image, "--name", "Wolf.", "--subject", "a wolf"],
      [image, "--name", ".hidden", "--subject", "a wolf"],
      [image, "--name", "con", "--subject", "a wolf"],
    ]) {
      expect(lock(dir, ...args).status, args.join(" ")).toBe(1);
    }
    expect(readdirSync(join(dir, REFS)).sort()).toEqual(before);
  });
});
