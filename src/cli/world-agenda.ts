#!/usr/bin/env node
import { buildAgenda } from "../agenda.js";
import { StepError } from "../exec.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-agenda [world-dir] [--json]\n\n" +
      "Lists what a session works through, in the order reference/gaps.md gives: open conflicts, gaps\n" +
      "labelled primary, the other gaps, then the quiet sparks. With --json, each issue carries its detail:\n" +
      "a conflict's latest raising (its quotes and fixes), a gap's body.\n" +
      "Exit 0. Exit 2: usage error, no GitHub remote, or reading the issues failed.\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-agenda", worldDir);

try {
  const agenda = buildAgenda(worldDir);
  const line = (i: (typeof agenda)[number]) => `${i.kind}: ${i.number ? `#${i.number} ` : ""}${i.question}${i.file ? ` (${i.file})` : ""}`;
  process.stdout.write(flags.has("--json") ? JSON.stringify(agenda, null, 2) + "\n" : agenda.map(line).join("\n") + (agenda.length ? "\n" : ""));
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-agenda: ${error.message}\n`);
  process.exit(2);
}
