#!/usr/bin/env node
import { formatProblem } from "../problems.js";
import { HUB_FORM, STYLE_BIBLE, assemblePrompt, loadStyleBible, styleBibleExists } from "../visual.js";
import { parseArgs, requireDirectory, usageError } from "./args.js";

const spec = {
  usage:
    'Usage: world-prompt [world-dir] "<subject>" [--region <name>] [--form <name>] [--json]\n\n' +
    `Assembles an image prompt from ${STYLE_BIBLE}: the global block, the region's block (with\n` +
    `--region), the form's block (--form, default ${HUB_FORM}), then the subject, separated by blank lines.\n` +
    "Names match whatever their case or punctuation. With --json, prints each block and the prompt.\n" +
    "Exit 0: printed. Exit 1: no style bible, one world-check rejects, or no such region or form. Exit 2: usage error.\n",
  flags: ["--json"],
  options: ["--region", "--form"],
  positionals: { min: 1, max: 2 },
};
const { flags, positionals, options } = parseArgs(spec, process.argv.slice(2));
const [worldDir, subject] = positionals.length === 2 ? [positionals[0], positionals[1].trim()] : [".", positionals[0].trim()];
if (subject === "") usageError(spec, "the subject is empty");
requireDirectory("world-prompt", worldDir);

function fail(message: string): never {
  process.stdout.write(`world-prompt: ${message}\n`);
  process.exit(1);
}
if (!styleBibleExists(worldDir)) fail(`${STYLE_BIBLE} doesn't exist: build the style bible first (the medium-visual skill).`);
const bible = loadStyleBible(worldDir);
if (bible.problems.length > 0) fail(`${STYLE_BIBLE} has problems; fix them first.\n${bible.problems.map(formatProblem).join("\n")}`);

const blocks = (() => {
  try {
    return assemblePrompt(bible, subject, options.get("--region"), options.get("--form"));
  } catch (error) {
    return fail((error as Error).message);
  }
})();
const prompt = blocks.map((b) => b.text).join("\n\n");
process.stdout.write(flags.has("--json") ? JSON.stringify({ blocks, prompt }, null, 2) + "\n" : prompt + "\n");
