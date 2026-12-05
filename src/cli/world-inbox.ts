#!/usr/bin/env node
import { StepError } from "../exec.js";
import { readInbox } from "../sync.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-inbox [world-dir] [--json]\n\n" +
      "Lists what a sync must process: answers (the creator's issue comments since the tool last marked\n" +
      "the issue), issues closed without an answer, and hand edits (canon and PURPOSE.md changed since\n" +
      "the tool's last commit). First takes in commits pushed elsewhere (fast-forward only).\n" +
      "Exit 0. Exit 2: usage error, no GitHub remote, or GitHub refused.\n",
    flags: ["--json"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-inbox", worldDir);

try {
  const inbox = readInbox(worldDir);
  if (flags.has("--json")) {
    process.stdout.write(JSON.stringify(inbox, null, 2) + "\n");
  } else {
    const answers = inbox.answers.map((a) => `  #${a.number} ${a.title} (${a.state.toLowerCase()}, ${a.comments.length} new comment${a.comments.length === 1 ? "" : "s"})`);
    const edits = inbox.hand_edits.map((e) => `  ${e.file} (${e.change})`);
    process.stdout.write(
      `world-inbox: ${answers.length} answered issue${answers.length === 1 ? "" : "s"}, ${edits.length} hand edit${edits.length === 1 ? "" : "s"}.\n` +
        [...answers, ...edits].map((l) => `${l}\n`).join(""),
    );
  }
} catch (error) {
  if (!(error instanceof StepError)) throw error;
  process.stderr.write(`world-inbox: ${error.message}\n`);
  process.exit(2);
}
