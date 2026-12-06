#!/usr/bin/env node
import { AGENTS_FILE, writeAgentsFile } from "../agents-md.js";
import { formatProblem } from "../problems.js";
import { VISUAL_GUIDE, writeVisualGuide } from "../visual-guide.js";
import { loadStyleBible, styleBibleExists } from "../visual.js";
import { loadWorldTypes } from "../world-types.js";
import { parseArgs, requireDirectory } from "./args.js";

const { positionals } = parseArgs(
  {
    usage:
      "Usage: world-agents [world-dir]\n\nRewrites the world's AGENTS.md: the rules for agents that make content from it. With a style\n" +
      "bible, also VISUAL.md: how to assemble an image prompt from it (removed when there's no bible).\n" +
      "Exit 0: written. Exit 1: the schema or the style bible has problems; nothing written. Exit 2: usage error.\n",
    flags: [],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-agents", worldDir);

const { types, problems: typeProblems } = loadWorldTypes(worldDir);
const bible = styleBibleExists(worldDir) ? loadStyleBible(worldDir) : undefined;
const problems = [...typeProblems, ...(bible?.problems ?? [])];
if (problems.length > 0) {
  process.stdout.write(`world-agents: wrote nothing.\n${problems.map(formatProblem).join("\n")}\n`);
  process.exit(1);
}
writeAgentsFile(worldDir, types, bible !== undefined);
writeVisualGuide(worldDir, bible);
process.stdout.write(`world-agents: wrote ${AGENTS_FILE}${bible ? ` and ${VISUAL_GUIDE}` : ""}.\n`);
