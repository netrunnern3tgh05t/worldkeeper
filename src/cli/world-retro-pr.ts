#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { StepError } from "../exec.js";
import { type RetroProblem, isRepoSlug, openRetroPr, readProposal, renderDiff, retroBranch } from "../retro.js";
import { parseArgs, usageError } from "./args.js";

const spec = {
  usage:
    "Usage: world-retro-pr <proposal.yaml> [--json]\n\n" +
    "Opens the retro's proposal as a PR on the tool repo: the edits (to skills/, agents/ or reference/\n" +
    "only) committed on a new retro/ branch, with the reason and the run in its description. It never\n" +
    "pushes to the default branch and never merges. The tool repo is $WORLD_TOOL_REPO, else package.json's\n" +
    "repository. With $WORLD_RETRO_DRY_RUN set to a folder, it writes the proposal there instead.\n" +
    "Exit 0: opened (or written). Exit 1: problems, nothing opened. Exit 2: usage error, no tool repo,\n" +
    "or a git or GitHub step failed.\n",
  flags: ["--json"],
  positionals: { min: 1, max: 1 },
};
const { flags, positionals } = parseArgs(spec, process.argv.slice(2));
const path = positionals[0];
if (!existsSync(path) || !statSync(path).isFile()) usageError(spec, `${path} isn't a file`);
const text = readFileSync(path, "utf8");
const toolDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const json = flags.has("--json");
const fail = (problems: RetroProblem[]) => {
  process.stdout.write(json ? JSON.stringify({ ok: false, problems }, null, 2) + "\n" : problems.map((p) => `${p.code}: ${p.message}\n`).join(""));
  process.exit(1);
};

const dryRun = process.env.WORLD_RETRO_DRY_RUN;
if (dryRun) {
  const read = readProposal(text, toolDir);
  if ("problems" in read) fail(read.problems);
  else {
    const branch = retroBranch(read.proposal.skill);
    mkdirSync(dryRun, { recursive: true });
    const file = join(dryRun, `${branch.replace("/", "-")}.json`);
    writeFileSync(file, JSON.stringify({ ...read.proposal, branch, diff: renderDiff(read.proposal) }, null, 2) + "\n");
    process.stdout.write(json ? JSON.stringify({ ok: true, dry_run: true, branch, file }, null, 2) + "\n" : `world-retro-pr: dry run, wrote ${file}\n`);
  }
} else {
  const pkg = JSON.parse(readFileSync(join(toolDir, "package.json"), "utf8")) as { repository?: string };
  const repo = process.env.WORLD_TOOL_REPO || pkg.repository?.replace(/^github:/, "");
  if (!repo || !isRepoSlug(repo)) {
    process.stderr.write("world-retro-pr: no tool repo: set WORLD_TOOL_REPO to owner/name.\n");
    process.exit(2);
  }
  try {
    const result = openRetroPr(repo, text);
    if ("problems" in result) fail(result.problems);
    else process.stdout.write(json ? JSON.stringify({ ok: true, ...result }, null, 2) + "\n" : `world-retro-pr: opened ${result.url}\n`);
  } catch (error) {
    if (!(error instanceof StepError)) throw error;
    process.stderr.write(`world-retro-pr: ${error.message}\n`);
    process.exit(2);
  }
}
