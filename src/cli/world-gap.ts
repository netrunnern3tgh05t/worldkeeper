#!/usr/bin/env node
import { openGap, readGap } from "../gap-issue.js";
import { StepError } from "../exec.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-gap [world-dir] <gap.yaml> [--json]\n\n" +
      "Opens a gap issue in the standard form (see reference/gaps.md), labelled gap (and primary), unless\n" +
      "an issue already carries the gap's id. gap.yaml holds: id (a current candidate from world-check\n" +
      "gaps), question, context, why, assumption (optional), affected (canon files), primary (true/false).\n" +
      "Exit 0: opened or already there. Exit 1: the file has problems; nothing posted. Exit 2: usage\n" +
      "error, no GitHub remote, or GitHub refused.\n",
    flags: ["--json"],
    positionals: { min: 1, max: 2 },
  },
  process.argv.slice(2),
);
const [worldDir, gapPath] = positionals.length === 2 ? positionals : [".", positionals[0]];
requireDirectory("world-gap", worldDir);

const read = readGap(worldDir, gapPath);
if ("problems" in read) {
  process.stdout.write(
    flags.has("--json")
      ? JSON.stringify({ ok: false, problems: read.problems }, null, 2) + "\n"
      : `world-gap: nothing posted.\n${read.problems.map((p) => `  [${p.code}] ${p.message}`).join("\n")}\n`,
  );
  process.exit(1);
}
try {
  const opened = openGap(worldDir, read.gap);
  process.stdout.write(
    flags.has("--json") ? JSON.stringify({ ok: true, ...opened }, null, 2) + "\n" : `world-gap: ${opened.created ? "opened" : "already open as"} ${opened.url}\n`,
  );
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-gap: ${error.message}\n`);
  process.exit(2);
}
