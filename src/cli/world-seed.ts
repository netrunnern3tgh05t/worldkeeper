#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from "node:fs";
import { readSeed } from "../seed.js";
import { parseArgs, usageError } from "./args.js";

const spec = {
  usage:
    "Usage: world-seed <seed-doc> [--json]\n\n" +
    "Checks a seed doc from world-explore against reference/seed.md, and prints what it holds: the\n" +
    "title, concept, draft purpose, motivators and open questions.\n" +
    "Exit 0: valid. Exit 1: problems. Exit 2: usage error.\n",
  flags: ["--json"],
  positionals: { min: 1, max: 1 },
};
const { flags, positionals } = parseArgs(spec, process.argv.slice(2));
const path = positionals[0];
if (!existsSync(path) || !statSync(path).isFile()) usageError(spec, `${path} isn't a file`);

const result = readSeed(readFileSync(path, "utf8"));
const json = flags.has("--json");
if ("problems" in result) {
  process.stdout.write(
    json
      ? JSON.stringify({ ok: false, problems: result.problems.map((p) => ({ ...p, file: path })) }, null, 2) + "\n"
      : result.problems.map((p) => `${path}${p.line ? `:${p.line}` : ""}: ${p.code}: ${p.message}\n`).join(""),
  );
  process.exit(1);
}
const { seed } = result;
process.stdout.write(
  json
    ? JSON.stringify({ ok: true, ...seed }, null, 2) + "\n"
    : `${seed.title}: ${seed.motivators.length} motivators, ${seed.questions.length} open questions\n`,
);
