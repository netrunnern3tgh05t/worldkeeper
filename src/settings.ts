import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { Problem } from "./problems.js";
import { firstLine } from "./values.js";

/** The tool's settings for one world. PURPOSE.md says what the world is for; this says how the tool works on it. */
export const SETTINGS_FILE = "world.yaml";

/** live: the tool calls an image generator during sessions. manual: the creator runs prompts by hand (the fallback). */
export const GENERATION_MODES = ["live", "manual"] as const;
export type GenerationMode = (typeof GENERATION_MODES)[number];

/**
 * The generators live mode can call: the creator's own Antigravity or Codex, on their Google or ChatGPT subscription,
 * through the CLI they're logged into. No API keys. A live world that names none uses Antigravity.
 */
export const IMAGE_GENERATORS = ["antigravity", "codex"] as const;
export type ImageGenerator = (typeof IMAGE_GENERATORS)[number];

export const settingsFile = (generation: GenerationMode = "manual") =>
  "# How this world makes images: live (an image generator the tool calls) or manual (you run prompts yourself).\n" +
  "# Live uses image_generator: antigravity (the default) or codex, the CLI you're logged into on this computer.\n" +
  `generation: ${generation}\n`;

export interface Settings {
  generation: GenerationMode;
  /** The generator live mode calls: antigravity when the world names none. */
  imageGenerator: ImageGenerator;
}

/** The world's settings, or the problem that keeps them from being read. */
export function readSettings(worldDir: string): { settings: Settings } | { problem: Problem } {
  const path = join(worldDir, SETTINGS_FILE);
  if (!existsSync(path)) {
    return { problem: { code: "settings-missing", file: SETTINGS_FILE, message: `${SETTINGS_FILE} does not exist. It holds the tool's settings, such as "generation: manual".` } };
  }
  let data: unknown;
  try {
    data = parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { problem: { code: "settings-invalid", file: SETTINGS_FILE, message: `${SETTINGS_FILE} is not valid YAML: ${firstLine(error)}` } };
  }
  const fields = (data as Record<string, unknown> | null) ?? {};
  if (!GENERATION_MODES.includes(fields.generation as GenerationMode)) {
    return { problem: { code: "settings-invalid", file: SETTINGS_FILE, field: "generation", message: `${SETTINGS_FILE}: "generation" must be ${GENERATION_MODES.join(" or ")}.` } };
  }
  const generator = fields.image_generator ?? "antigravity";
  if (!IMAGE_GENERATORS.includes(generator as ImageGenerator)) {
    const removed = generator === "google" ? ' Google\'s API route was removed: "antigravity" makes images with Google\'s image model on your own login, with no API key.' : "";
    return { problem: { code: "settings-invalid", file: SETTINGS_FILE, field: "image_generator", message: `${SETTINGS_FILE}: "image_generator" must be ${IMAGE_GENERATORS.join(" or ")}.${removed}` } };
  }
  return { settings: { generation: fields.generation as GenerationMode, imageGenerator: generator as ImageGenerator } };
}

export function checkSettings(worldDir: string): Problem[] {
  const read = readSettings(worldDir);
  return "problem" in read ? [read.problem] : [];
}
