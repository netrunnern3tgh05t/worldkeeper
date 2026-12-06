#!/usr/bin/env node
import { lockReference } from "../locked-reference.js";
import { HUB_FORM, LOCKED_REFERENCES_FOLDER, STYLE_BIBLE, usableStyleBible } from "../visual.js";
import { parseArgs, requireDirectory, usageError } from "./args.js";

const spec = {
  usage:
    'Usage: world-lock [world-dir] <image> --name <name> --subject "<subject>" [--region <name>] [--form <name>] [--from <locked concept art>] [--json]\n\n' +
    `Locks a settled image as canon: copies it into ${LOCKED_REFERENCES_FOLDER}/<name>.<ext> and writes <name>.md beside it,\n` +
    `with the subject, form, region, and the prompt assembled from ${STYLE_BIBLE} as it is now (as world-prompt does).\n` +
    `--form defaults to ${HUB_FORM}. A derived form (any other) names the locked concept art it started from with --from.\n` +
    "Run it when the creator says the piece is settled, after the bible holds what the iteration taught.\n" +
    "Exit 0: locked. Exit 1: nothing written: no usable style bible, no such image, region, form or locked\n" +
    "concept art, or the name is taken. Exit 2: usage error.\n",
  flags: ["--json"],
  options: ["--name", "--subject", "--region", "--form", "--from"],
  positionals: { min: 1, max: 2 },
};
const { flags, positionals, options } = parseArgs(spec, process.argv.slice(2));
const [worldDir, image] = positionals.length === 2 ? positionals : [".", positionals[0]];
const name = options.get("--name")?.trim();
const subject = options.get("--subject")?.trim();
if (!name) usageError(spec, "--name is required");
if (!subject) usageError(spec, "--subject is required");
requireDirectory("world-lock", worldDir);

function fail(message: string): never {
  process.stdout.write(`world-lock: ${message}\n`);
  process.exit(1);
}
const bible = usableStyleBible(worldDir);
if ("reason" in bible) fail(bible.reason);

try {
  const locked = lockReference(worldDir, bible, { image, name, subject, region: options.get("--region"), form: options.get("--form"), from: options.get("--from") });
  process.stdout.write(flags.has("--json") ? JSON.stringify(locked, null, 2) + "\n" : `Locked: ${locked.note} and ${locked.image}\n`);
} catch (error) {
  fail((error as Error).message);
}
