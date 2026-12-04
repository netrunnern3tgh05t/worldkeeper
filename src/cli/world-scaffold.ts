#!/usr/bin/env node
import { scaffoldWorld } from "../scaffold.js";
import { parseArgs } from "./args.js";

const { positionals } = parseArgs(
  {
    usage: "Usage: world-scaffold <world-dir>\n\nCreates an empty world: canon folders and a PURPOSE.md stub.\n",
    flags: [],
    positionals: { min: 1, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0];

try {
  scaffoldWorld(worldDir);
  process.stdout.write(`Scaffolded an empty world in ${worldDir}. Fill in PURPOSE.md, then run world-check.\n`);
} catch (error) {
  process.stderr.write(`world-scaffold: ${(error as Error).message}\n`);
  process.exit(2);
}
