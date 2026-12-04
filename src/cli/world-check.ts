#!/usr/bin/env node
import { checkWorld } from "../check.js";
import { formatProblem, type Report } from "../problems.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-check [world-dir] [--json]\n\n" +
      "Validates a world repo. Exit 0: valid. Exit 1: problems found. Exit 2: usage error.\n" +
      "--json prints the machine-readable report (see docs/world-check.md).\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";

requireDirectory("world-check", worldDir);

function summary(report: Report): string {
  if (report.ok) return "world-check: no problems found.\n";
  const n = report.problems.length;
  const lines = report.problems.map(formatProblem);
  return `world-check: ${n} problem${n === 1 ? "" : "s"} found.\n${lines.join("\n")}\n`;
}

const report = checkWorld(worldDir);
process.stdout.write(flags.has("--json") ? JSON.stringify(report, null, 2) + "\n" : summary(report));
process.exitCode = report.ok ? 0 : 1;
