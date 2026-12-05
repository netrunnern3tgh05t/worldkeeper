#!/usr/bin/env node
import { StepError } from "../exec.js";
import { githubRepoOf } from "../github.js";
import { continuityMarks, lastMark, listIssues } from "../issues.js";
import { startSession } from "../session.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-session-start [world-dir] [--json]\n\n" +
      "Starts today's session log, sessions/<YYYY-MM-DD>.md (-2, -3... for later sessions that day),\n" +
      "stamped with the continuity conflicts open on GitHub (world-commit --session lets the session\n" +
      "settle those, not ones raised during it), and prints its path.\n" +
      "Exit 0. Exit 2: usage error, or reading the issues failed.\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-session-start", worldDir);

try {
  const repo = githubRepoOf(worldDir);
  const open = repo ? listIssues(repo).filter((i) => i.state === "OPEN" && lastMark(i) === "continuity") : [];
  const session = startSession(worldDir, new Map(open.map((i) => [i.number, continuityMarks(i)])));
  process.stdout.write(flags.has("--json") ? JSON.stringify(session, null, 2) + "\n" : `${session.path}\n`);
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-session-start: ${error.message}\n`);
  process.exit(2);
}
