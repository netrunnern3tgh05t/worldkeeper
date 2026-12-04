import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkJson, fixture, run, tempDir } from "./helpers.js";

const TEMPLATES = [
  ["place", "places", ["settlement", "building", "geography"]],
  ["faction", "factions", ["organization", "military-unit", "ethnicity"]],
  ["character", "characters", ["person"]],
  ["culture", "cultures", ["tradition", "myth", "profession", "rank"]],
  ["history", "history", ["conflict", "event"]],
  ["story", "story", ["hook", "conflict", "mystery", "cataclysm", "plot"]],
  ["system", "systems", ["spell", "technology", "natural-law", "material"]],
  ["creature", "creatures", ["species"]],
  ["item", "items", ["item"]],
  ["language", "language", ["language"]],
  ["text", "texts", ["artifact"]],
] as const;

const expected = TEMPLATES.flatMap(([type, folder, subtypes]) =>
  subtypes.map((subtype) => ({ file: `${type}-${subtype}.md`, folder })),
);

/** What Templater does when a template is applied to a new note called `title`. */
const render = (template: string, title: string) => template.replaceAll("<% tp.file.title %>", title);

function scaffoldedWorld() {
  const dir = join(tempDir(), "w");
  run("world-scaffold", [dir]);
  copyFileSync(join(fixture("purpose-complete"), "PURPOSE.md"), join(dir, "PURPOSE.md"));
  return dir;
}

describe("Templater templates", () => {
  it("scaffolds exactly one template per subtype", () => {
    const dir = scaffoldedWorld();
    expect(readdirSync(join(dir, "_templates")).filter((f) => !f.startsWith(".")).sort()).toEqual(expected.map((t) => t.file).sort());
  });

  it("gives each template its subtype's prompt headings", () => {
    const settlement = readFileSync(join(scaffoldedWorld(), "_templates", "place-settlement.md"), "utf8");
    expect(settlement).toMatch(/^## Population$/m);
    expect(settlement).toMatch(/^## Points of Interest$/m);
    expect(settlement).not.toMatch(/^## Habitat$/m);
  });

  it("produces valid canon when every template is applied in its folder", () => {
    const dir = scaffoldedWorld();
    for (const { file, folder } of expected) {
      const template = readFileSync(join(dir, "_templates", file), "utf8");
      writeFileSync(join(dir, folder, `New ${file}`), render(template, `New ${file.replace(".md", "")}`));
    }
    expect(checkJson(dir).report).toEqual({ ok: true, problems: [] });
  });

  it("configures Templater to read templates from _templates", () => {
    const dir = scaffoldedWorld();
    const plugins = JSON.parse(readFileSync(join(dir, ".obsidian", "community-plugins.json"), "utf8"));
    const settings = JSON.parse(
      readFileSync(join(dir, ".obsidian", "plugins", "templater-obsidian", "data.json"), "utf8"),
    );
    expect(plugins).toContain("templater-obsidian");
    expect(settings.templates_folder).toBe("_templates");
  });
});

it("adds Templater to an existing community plugin list without dropping other plugins", () => {
  const dir = join(tempDir(), "w");
  mkdirSync(join(dir, ".obsidian"), { recursive: true });
  writeFileSync(join(dir, ".obsidian", "community-plugins.json"), JSON.stringify(["dataview"]));
  run("world-scaffold", [dir]);
  const plugins = JSON.parse(readFileSync(join(dir, ".obsidian", "community-plugins.json"), "utf8"));
  expect(plugins.sort()).toEqual(["dataview", "templater-obsidian"]);
});
