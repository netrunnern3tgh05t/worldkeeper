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
  `# How this world makes images: live (an image generator the tool calls) or manual (you run prompts yourself).\n# Live needs an API key: run world-key in your own terminal. Add "image_model: <id>" to pick another Google image model.\ngeneration: ${generation}\n`;

export interface Settings {
  generation: GenerationMode;
  /** The image model live generation uses, when the world names one; otherwise the adapter's default. */
  imageModel?: string;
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
  const model = fields.image_model;
  if (model !== undefined && (typeof model !== "string" || !/^[\w.-]+$/.test(model))) {
    return { problem: { code: "settings-invalid", file: SETTINGS_FILE, field: "image_model", message: `${SETTINGS_FILE}: "image_model" must be a model id, such as gemini-3-pro-image.` } };
  }
  return { settings: { generation: fields.generation as GenerationMode, ...(model ? { imageModel: model as string } : {}) } };
}

export function checkSettings(worldDir: string): Problem[] {
  const read = readSettings(worldDir);
  return "problem" in read ? [read.problem] : [];
}
