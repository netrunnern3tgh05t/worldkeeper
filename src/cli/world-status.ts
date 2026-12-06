#!/usr/bin/env node
import { StepError } from "../exec.js";
import { worldStatus } from "../status.js";
import { parseArgs } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-status [folder] [--json]\n\n" +
      "Says where a folder (which needn't exist yet) stands and which skill comes next, for the world skill:\n" +
      "  no-world       no world, no seed doc                          -> world-explore\n" +
      "  seed           no world, a seed doc in the folder or beside it -> world-new\n" +
      "  worlds-inside  no world here, worlds in its subfolders         -> run world-status on one\n" +
      "  unfinished     scaffolded, world-check finds problems          -> world-new\n" +
      "  unpublished    world-check passes, not on GitHub yet           -> world-new\n" +
      "  inbox          answers or hand edits to sync                   -> world-sync\n" +
      "  ready          nothing waiting                                 -> world-session or medium-visual\n" +
      "A published world is read on GitHub, as world-inbox reads it (taking in commits pushed elsewhere).\n" +
      "Exit 0. Exit 2: usage error, or GitHub refused.\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const dir = positionals[0] ?? ".";

try {
  const status = worldStatus(dir);
  process.stdout.write(flags.has("--json") ? JSON.stringify(status, null, 2) + "\n" : `world-status: ${status.state}: ${status.why}\nNext: ${status.next.join(" or ")}.\n`);
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-status: ${error.message}\n`);
  process.exit(2);
}
