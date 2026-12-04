#!/usr/bin/env node
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fixWorld } from "../autofix.js";
import { PURPOSE_FILE } from "../purpose.js";
import { checkWorld } from "../check.js";
import { findGapCandidates, formatCandidate } from "../gaps.js";
import { formatProblem, type Report } from "../problems.js";
import { parseArgs, requireDirectory, usageError } from "./args.js";

const spec = {
  usage:
    "Usage: world-check [world-dir] [--fix] [--json]\n" +
    "       world-check gaps [world-dir] [--json]\n\n" +
    "Validates a world repo. Exit 0: valid. Exit 1: problems found. Exit 2: usage error.\n" +
    "--fix first repairs what has exactly one possible repair (see docs/world-check.md), then checks.\n" +
    "--json prints the machine-readable report (see docs/world-check.md).\n" +
    "gaps lists the gap candidates: empty headings, hook dependencies and dangling links. Exit 0.\n",
  flags: ["--json", "--fix"],
  positionals: { min: 0, max: 2 },
};
const { flags, positionals } = parseArgs(spec, process.argv.slice(2));
const gapsMode = positionals[0] === "gaps";
const rest = gapsMode ? positionals.slice(1) : positionals;
if (rest.length > 1) usageError(spec, "wrong number of arguments");
if (gapsMode && flags.has("--fix")) usageError(spec, "--fix doesn't apply to gaps");
const worldDir = rest[0] ?? ".";

requireDirectory("world-check", worldDir);

if (gapsMode) {
  if (!existsSync(join(worldDir, PURPOSE_FILE))) process.stderr.write(`world-check: ${worldDir} has no ${PURPOSE_FILE}; is it a world?\n`);
  const candidates = findGapCandidates(worldDir);
  const n = candidates.length;
  process.stdout.write(
    flags.has("--json")
      ? JSON.stringify({ candidates }, null, 2) + "\n"
      : `world-check gaps: ${n} gap candidate${n === 1 ? "" : "s"}.\n${candidates.map(formatCandidate).join("\n")}${n ? "\n" : ""}`,
  );
  process.exit(0);
}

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
process.stdout.write(
  flags.has("--json")
    ? JSON.stringify(report, null, 2) + "\n"
    : summary(report),
);
process.exitCode = report.ok ? 0 : 1;
