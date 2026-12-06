import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { GenerationMode } from "./settings.js";
import { ITERATIONS_FOLDER } from "./visual.js";

/** What to generate: an assembled prompt, and the images it should start from (a locked concept art piece, for a derived form). */
export interface GenerateRequest {
  prompt: string;
  /** Absolute paths of reference images. */
  references: string[];
  /** The round's folder: the request is saved there, and the results go there. */
  dir: string;
}

/**
 * The result: live generators return the images they made, in the round's folder; manual mode returns
 * what the creator does instead (run the prompt in their own generator and drop the images into the folder).
 */
export type GenerateResult = { mode: "live"; images: string[] } | { mode: "manual"; instructions: string };

/**
 * The generator adapter interface. world.yaml's `generation` picks the implementation: `manual`, or `live`
 * with an adapter for an image model. Every implementation saves the request in the round's folder.
 */
export interface Generator {
  generate(request: GenerateRequest): Promise<GenerateResult>;
}

/** Save the request in the round's folder: prompt.txt, the reference images in references/, and references.txt listing where they came from. */
function saveRequest({ prompt, references, dir }: GenerateRequest) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "prompt.txt"), `${prompt}\n`);
  if (references.length === 0) return;
  mkdirSync(join(dir, "references"));
  for (const ref of references) copyFileSync(ref, join(dir, "references", basename(ref)));
  writeFileSync(join(dir, "references.txt"), `${references.join("\n")}\n`);
}

/** Manual mode: the creator runs the prompt in their own generator, and brings the results back into the round's folder. */
export const manualGenerator: Generator = {
  async generate(request) {
    saveRequest(request);
    const refs =
      request.references.length > 0 ? `\nGive it these reference images too (copied into the round's references/ folder):\n${request.references.map((r) => `  ${r}`).join("\n")}\n` : "";
    return {
      mode: "manual",
      instructions:
        `Run this prompt in your image generator:\n\n${request.prompt}\n${refs}\n` +
        `Then drop the images you like into ${request.dir}\n` +
        `(the prompt is saved there as prompt.txt). If you change the prompt, save your version beside each image as <image-name>.txt.`,
    };
  },
};

/** The live adapter for an image model, when one is available. None yet: the Google image adapter goes here. */
const liveAdapter = (): Generator | undefined => undefined;

/** The generator for a generation mode, and a note when live falls back to manual. */
export function generatorFor(mode: GenerationMode): { generator: Generator; note?: string } {
  if (mode === "manual") return { generator: manualGenerator };
  const live = liveAdapter();
  return live ? { generator: live } : { generator: manualGenerator, note: "This world is set to live generation, but no live generator is available yet: running manually." };
}

/** The next round's folder: visual/iterations/round-<n>, one past the highest there is. */
export function nextRound(worldDir: string): string {
  const dir = join(worldDir, ITERATIONS_FOLDER);
  const taken = existsSync(dir) ? readdirSync(dir).flatMap((d) => /^round-(\d+)$/.exec(d)?.slice(1).map(Number) ?? []) : [];
  return join(dir, `round-${Math.max(0, ...taken) + 1}`);
}
