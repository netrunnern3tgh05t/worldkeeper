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

export const settingsFile = (generation: GenerationMode = "manual") =>
  `# How this world makes images: live (an image generator the tool calls) or manual (you run prompts yourself).\ngeneration: ${generation}\n`;

/** The world's generation mode, or the problem that keeps it from being read. */
export function readGenerationMode(worldDir: string): { mode: GenerationMode } | { problem: Problem } {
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
  const generation = (data as Record<string, unknown> | null)?.generation;
  if (!GENERATION_MODES.includes(generation as GenerationMode)) {
    return { problem: { code: "settings-invalid", file: SETTINGS_FILE, field: "generation", message: `${SETTINGS_FILE}: "generation" must be ${GENERATION_MODES.join(" or ")}.` } };
  }
  return { mode: generation as GenerationMode };
}

export function checkSettings(worldDir: string): Problem[] {
  const read = readGenerationMode(worldDir);
  return "problem" in read ? [read.problem] : [];
}
