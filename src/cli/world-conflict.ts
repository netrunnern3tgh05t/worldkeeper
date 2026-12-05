#!/usr/bin/env node
import { raiseConflict, readConflict } from "../conflict.js";
import { StepError } from "../exec.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-conflict [world-dir] <conflict.yaml> [--json]\n\n" +
      "Raises a continuity conflict on GitHub, assigned to you and labelled continuity: reopens the\n" +
      "issue the change answered (\"issue\") with a comment, or opens a new one (\"title\").\n" +
      "conflict.yaml holds: issue or title, change, conflicts (a list of { file, quote } from canon, or\n" +
      "{ issue, quote } from another answer), fixes (2-3). world-dir defaults to the current directory.\n" +
      "Every quote must be in its source word for word. Exit 0: raised. Exit 1: the file has problems;\n" +
      "nothing was posted. Exit 2: usage error, or GitHub refused.\n",
    flags: ["--json"],
    positionals: { min: 1, max: 2 },
  },
  process.argv.slice(2),
);
const [worldDir, conflictPath] = positionals.length === 2 ? positionals : [".", positionals[0]];
requireDirectory("world-conflict", worldDir);

const read = readConflict(worldDir, conflictPath);
if ("problems" in read) {
  process.stdout.write(
    flags.has("--json")
      ? JSON.stringify({ ok: false, problems: read.problems }, null, 2) + "\n"
      : `world-conflict: nothing posted.\n${read.problems.map((p) => `  [${p.code}] ${p.message}`).join("\n")}\n`,
  );
  process.exit(1);
}
try {
  const raised = raiseConflict(worldDir, read.conflict);
  process.stdout.write(
    flags.has("--json")
      ? JSON.stringify({ ok: true, ...raised }, null, 2) + "\n"
      : `world-conflict: ${raised.reopened ? "reopened" : "opened"} ${raised.url}\n`,
  );
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-conflict: ${error.message}\n`);
  process.exit(2);
}
