#!/usr/bin/env node
import { fixWorld } from "../autofix.js";
import { checkWorld } from "../check.js";
import { formatProblem, type Report } from "../problems.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-check [world-dir] [--fix] [--json]\n\n" +
      "Validates a world repo. Exit 0: valid. Exit 1: problems found. Exit 2: usage error.\n" +
      "--fix first repairs what has exactly one possible repair (see docs/world-check.md), then checks.\n" +
      "--json prints the machine-readable report (see docs/world-check.md).\n",
    flags: ["--json", "--fix"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";

requireDirectory("world-check", worldDir);

function summary(report: Report): string {
  const fixed = report.fixed?.length
    ? `world-check: fixed ${report.fixed.length} problem${report.fixed.length === 1 ? "" : "s"}.\n${report.fixed.map(formatProblem).join("\n")}\n`
    : "";
  return fixed + problems(report);
}

function problems(report: Report): string {
  if (report.ok) return "world-check: no problems found.\n";
  const n = report.problems.length;
  const lines = report.problems.map(formatProblem);
  return `world-check: ${n} problem${n === 1 ? "" : "s"} found.\n${lines.join("\n")}\n`;
}

const fixed = flags.has("--fix") ? fixWorld(worldDir) : undefined;
const report: Report = { ...checkWorld(worldDir), ...(fixed ? { fixed } : {}) };
process.stdout.write(flags.has("--json") ? JSON.stringify(report, null, 2) + "\n" : summary(report));
process.exitCode = report.ok ? 0 : 1;
