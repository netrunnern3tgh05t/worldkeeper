import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CANON_FOLDERS } from "./canon.js";
import { REFERENCE_IMAGES_FOLDER } from "./visual.js";
import { PURPOSE_FIELDS, PURPOSE_FILE } from "./purpose.js";
import { writeAgentsFile } from "./agents-md.js";
import { gitattributes, gitignore } from "./repo-setup.js";
import { SETTINGS_FILE, settingsFile } from "./settings.js";
import { BUILT_IN_TYPES } from "./schema.js";
import { writeObsidianConfig } from "./obsidian.js";
import { writeTemplates } from "./templates.js";

function purposeStub(): string {
  const fields = PURPOSE_FIELDS.map((f) => `# ${f.description}\n${f.key}:`).join("\n");
  return `---\n${fields}\n---\n\n# Purpose\n\nWhat this world is for. Every later decision is judged against this file.\n`;
}

/** Create an empty world: the canon folders, Templater templates, Obsidian config, LFS and ignore rules, settings, the downstream AGENTS.md and a PURPOSE stub. Throws if a world already exists there. */
export function scaffoldWorld(worldDir: string): void {
  if (existsSync(join(worldDir, PURPOSE_FILE))) {
    throw new Error(`${PURPOSE_FILE} already exists in ${worldDir}; refusing to scaffold over an existing world.`);
  }
  mkdirSync(worldDir, { recursive: true });
  // The canon folders, and references/: where the creator drops reference images for the style bible.
  for (const folder of [...CANON_FOLDERS, REFERENCE_IMAGES_FOLDER]) {
    mkdirSync(join(worldDir, folder), { recursive: true });
    const keep = join(worldDir, folder, ".gitkeep");
    if (!existsSync(keep)) writeFileSync(keep, "");
  }
  writeTemplates(worldDir, BUILT_IN_TYPES);
  writeObsidianConfig(worldDir);
  writeFileSync(join(worldDir, PURPOSE_FILE), purposeStub());
  writeFileSync(join(worldDir, ".gitattributes"), gitattributes());
  writeFileSync(join(worldDir, ".gitignore"), gitignore());
  writeFileSync(join(worldDir, SETTINGS_FILE), settingsFile());
  writeAgentsFile(worldDir, BUILT_IN_TYPES);
}
