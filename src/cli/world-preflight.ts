#!/usr/bin/env node
import { formatPreflightProblem, preflight } from "../preflight.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-preflight [world-dir] [--json]\n\n" +
      "Checks that the world's tickets can live on GitHub: gh installed and logged in, Git LFS\n" +
      "installed, a GitHub remote, and the world labels. Exit 0: ready. Exit 1: not ready. Exit 2: usage error.\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-preflight", worldDir);

const report = preflight(worldDir);
if (flags.has("--json")) {
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else if (report.ok) {
  process.stdout.write(`world-preflight: ready. Tickets live in ${report.repo}.\n`);
} else {
  const lines = report.problems.map(formatPreflightProblem);
  process.stdout.write(`world-preflight: not ready. Stop: don't fall back to local tickets.\n${lines.join("\n")}\n`);
}
process.exitCode = report.ok ? 0 : 1;
