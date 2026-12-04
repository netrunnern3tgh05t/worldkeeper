import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TEMPLATES_FOLDER } from "./layout.js";

const TEMPLATER = "templater-obsidian";

/**
 * Enable Templater in the vault and point it at _templates. The plugin itself is
 * installed from Obsidian. Existing plugins and existing Templater settings are kept.
 */
export function writeObsidianConfig(worldDir: string): void {
  const obsidian = join(worldDir, ".obsidian");
  const pluginDir = join(obsidian, "plugins", TEMPLATER);
  mkdirSync(pluginDir, { recursive: true });

  const pluginList = join(obsidian, "community-plugins.json");
  let plugins: unknown = [];
  if (existsSync(pluginList)) {
    try {
      plugins = JSON.parse(readFileSync(pluginList, "utf8"));
    } catch {
      return; // Leave a config we can't read alone rather than overwrite it.
    }
  }
  if (Array.isArray(plugins) && !plugins.includes(TEMPLATER)) {
    writeFileSync(pluginList, JSON.stringify([...plugins, TEMPLATER], null, 2) + "\n");
  }

  const settings = join(pluginDir, "data.json");
  if (!existsSync(settings)) {
    writeFileSync(settings, JSON.stringify({ templates_folder: TEMPLATES_FOLDER }, null, 2) + "\n");
  }
}
