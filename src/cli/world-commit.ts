#!/usr/bin/env node
import { StepError } from "../exec.js";
import { commitCanon } from "../sync.js";
import { parseArgs, requireDirectory, usageError } from "./args.js";

const spec = {
  usage:
    "Usage: world-commit [world-dir] [--issues 1,2,...] [--session <log>] [--json]\n\n" +
    "Makes a sync's one commit, once world-check passes: commits everything with a message listing the\n" +
    "issues, pushes, then comments the commit on each issue, removes its continuity label and closes it.\n" +
    "An issue without a new answer from the creator, or with a conflict they haven't answered, is refused.\n" +
    "--session: a session's commit, with its log (from world-session-start): its issues were answered live.\n" +
    "Safe to run again after a failure. Exit 0: committed (or nothing to commit). Exit 1: problems,\n" +
    "nothing committed. Exit 2: usage error, no GitHub remote, or a git or GitHub step failed.\n",
  flags: ["--json"],
  options: ["--issues", "--session"],
  positionals: { min: 0, max: 1 },
};
const { flags, positionals, options } = parseArgs(spec, process.argv.slice(2));
const list = options.get("--issues");
if (list !== undefined && !/^\d+(,\d+)*$/.test(list)) usageError(spec, "--issues takes issue numbers, such as 3,5");
const worldDir = positionals[0] ?? ".";
requireDirectory("world-commit", worldDir);
const numbers = list ? [...new Set(list.split(",").map(Number))] : [];

try {
  const result = commitCanon(worldDir, numbers, options.get("--session"));
  if ("problems" in result) {
    process.stdout.write(
      flags.has("--json")
        ? JSON.stringify({ ok: false, problems: result.problems }, null, 2) + "\n"
        : `world-commit: nothing committed.\n${result.problems.map((p) => `  [${p.code}] ${p.message}`).join("\n")}\n`,
    );
    process.exit(1);
  }
  process.stdout.write(
    flags.has("--json")
      ? JSON.stringify({ ok: true, ...result }, null, 2) + "\n"
      : result.committed
        ? `world-commit: committed and pushed ${result.url}\n`
        : "world-commit: nothing to commit.\n",
  );
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-commit: ${error.message}\n`);
  process.exit(2);
}
