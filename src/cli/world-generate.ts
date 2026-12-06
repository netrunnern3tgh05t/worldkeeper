#!/usr/bin/env node
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { generatorFor, manualGenerator, nextRound, saveRequest } from "../generator.js";
import { derivedSource, lockedReferences } from "../locked-reference.js";
import { formatProblem } from "../problems.js";
import { apiUrlProblem } from "../google-image.js";
import { readSettings } from "../settings.js";
import { HUB_FORM, IMAGE_FILE, STYLE_BIBLE, assemblePrompt, blockName, sameName, usableStyleBible } from "../visual.js";
import { parseArgs, requireDirectory, usageError } from "./args.js";

const spec = {
  usage:
    'Usage: world-generate [world-dir] "<subject>" [--region <name>] [--form <name>] [--from <locked concept art>] [--ref <image>]... [--json]\n\n' +
    `Generates images for one iteration round: assembles the prompt from ${STYLE_BIBLE} (as world-prompt does)\n` +
    "and hands it to the world's generator (world.yaml's generation). The round is a new folder,\n" +
    "visual/iterations/round-<n>, git-ignored: the request is saved there, and the results go there.\n" +
    "Manual mode prints the prompt to run and where to drop the images.\n" +
    `A derived form (any form but ${HUB_FORM}) starts from a locked concept art piece: name it with --from,\n` +
    "and its image goes in as a reference. --ref adds more reference images.\n" +
    "Live, world.yaml's image_generator makes the images: antigravity or codex (the CLI the creator is logged into;\n" +
    "a round takes minutes) or google (an API key, from world-key). When it can't, the round runs manually and says why.\n" +
    "Exit 0: the round is started. Exit 1: no usable style bible or world.yaml, no such region, form or locked\n" +
    "concept art, or a reference that isn't an image. Exit 2: usage error.\n",
  flags: ["--json"],
  options: ["--region", "--form", "--from"],
  repeatable: ["--ref"],
  positionals: { min: 1, max: 2 },
};
const { flags, positionals, options, repeated } = parseArgs(spec, process.argv.slice(2));
const [worldDir, subject] = positionals.length === 2 ? [positionals[0], positionals[1].trim()] : [".", positionals[0].trim()];
if (subject === "") usageError(spec, "the subject is empty");
requireDirectory("world-generate", worldDir);

function fail(message: string): never {
  process.stdout.write(`world-generate: ${message}\n`);
  process.exit(1);
}
const bible = usableStyleBible(worldDir);
if ("reason" in bible) fail(bible.reason);
const read = readSettings(worldDir);
if ("problem" in read) fail(formatProblem(read.problem));
const urlProblem = apiUrlProblem();
if (urlProblem) fail(urlProblem);

const blocks = (() => {
  try {
    return assemblePrompt(bible, subject, options.get("--region"), options.get("--form"));
  } catch (error) {
    return fail((error as Error).message);
  }
})();
const form = blockName(blocks, "form")!;
const references = (repeated.get("--ref") ?? []).map((r) => resolve(r));
for (const ref of references) if (!existsSync(ref) || !IMAGE_FILE.test(ref)) fail(`${ref} isn't an image (.png, .jpg or .webp).`);
if (!sameName(form, HUB_FORM)) {
  try {
    references.unshift(resolve(worldDir, derivedSource(lockedReferences(worldDir), form, options.get("--from")).image));
  } catch (error) {
    fail((error as Error).message);
  }
}

const prompt = blocks.map((b) => b.text).join("\n\n");
const dir = resolve(nextRound(worldDir));
const request = { prompt, references, dir };
saveRequest(request);
const chosen = generatorFor(worldDir, read.settings);
let note = chosen.note;
const result = await chosen.generator.generate(request).catch(async (error: Error) => {
  // A live generator that fails (refused, offline) leaves the round to the creator, so the session goes on.
  note = `Live generation failed (${error.message}): running manually.`;
  return manualGenerator.generate(request);
});
if (flags.has("--json")) {
  process.stdout.write(JSON.stringify({ ...result, ...(note ? { note } : {}), dir, prompt, blocks, references }, null, 2) + "\n");
} else {
  const body = result.mode === "manual" ? result.instructions : `Generated, in ${dir}:\n${result.images.map((i) => `  ${i}`).join("\n")}`;
  process.stdout.write(`${note ? `${note}\n\n` : ""}${body}\n`);
}
