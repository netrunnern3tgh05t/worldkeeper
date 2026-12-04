#!/usr/bin/env node
import { AGENTS_FILE, writeAgentsFile } from "../agents-md.js";
import { formatProblem } from "../problems.js";
import { loadWorldTypes } from "../world-types.js";
import { parseArgs, requireDirectory } from "./args.js";

const { positionals } = parseArgs(
  {
    usage: "Usage: world-agents [world-dir]\n\nRewrites the world's AGENTS.md: the rules for agents that make content from it.\n",
    flags: [],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-agents", worldDir);

const { types, problems } = loadWorldTypes(worldDir);
if (problems.length > 0) {
  process.stdout.write(`world-agents: wrote nothing.\n${problems.map(formatProblem).join("\n")}\n`);
  process.exit(1);
}
writeAgentsFile(worldDir, types);
process.stdout.write(`world-agents: wrote ${AGENTS_FILE}.\n`);
