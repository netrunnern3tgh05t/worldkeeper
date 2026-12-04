#!/usr/bin/env node
/**
 * Skill eval harness. Runs one skill end to end with a scripted creator, against a throwaway
 * private GitHub repo, and checks the result through the tool's own commands.
 *
 *   npm run eval -- evals/concepts/<concept>.yaml [more concepts...]
 *
 * See evals/README.md. Sandbox repos are always deleted; the workspaces are kept for inspection.
 */
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { type Check, type Expectations, assertExpectations } from "./assertions.js";
import { Sandbox } from "./sandbox.js";
import { sh, shAsync, shq } from "./shell.js";

const toolRepo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SANDBOX_PREFIX = "world-eval-";
const config = {
  model: process.env.EVAL_MODEL ?? "sonnet",
  creatorModel: process.env.EVAL_CREATOR_MODEL ?? "haiku",
  judgeModel: process.env.EVAL_JUDGE_MODEL ?? "haiku",
  budgetUsd: process.env.EVAL_BUDGET_USD ?? "5",
  timeoutMs: Number(process.env.EVAL_TIMEOUT_MIN ?? "30") * 60_000,
};

interface Concept {
  skill: string;
  /** Who the creator is and everything they know. The scripted creator answers only from this. */
  creator: string;
  expect: Expectations;
}

/** The tool's commands, from package.json, so this list can't drift. */
const COMMANDS = Object.keys(JSON.parse(readFileSync(join(toolRepo, "package.json"), "utf8")).bin as Record<string, string>);

function requireSetup(): string {
  const auth = sh("gh", ["auth", "status", "--hostname", "github.com"]);
  if (auth.status !== 0) throw new Error("gh isn't logged in. Run: gh auth login");
  if (!`${auth.stdout}${auth.stderr}`.includes("delete_repo")) {
    throw new Error("gh lacks the delete_repo scope, so the sandbox couldn't be deleted. Run: gh auth refresh -h github.com -s delete_repo");
  }
  if (sh("claude", ["--version"]).status !== 0) throw new Error("the claude CLI isn't installed.");
  return sh("gh", ["api", "user", "--jq", ".login"]).stdout.trim();
}

/**
 * Two folders: the agent's workspace (its only working directory: a copy of the skill and the
 * references, and the worlds folder), and a private folder it has no tools to reach (the
 * creator's notes and transcript, the command wrappers, the run's output).
 */
function makeFolders(name: string, skill: string) {
  const workspace = mkdtempSync(join(tmpdir(), `world-eval-${name}-`));
  const hidden = mkdtempSync(join(tmpdir(), `world-eval-${name}-private-`));
  const tool = join(workspace, "tool");
  cpSync(join(toolRepo, "reference"), join(tool, "reference"), { recursive: true });
  cpSync(join(toolRepo, "skills", skill), join(tool, "skills", skill), { recursive: true });
  mkdirSync(join(workspace, "worlds"));
  const bin = join(hidden, "bin");
  mkdirSync(bin);
  const wrap = (command: string, args: string[]) => {
    writeFileSync(join(bin, command), `#!/bin/sh\nexec node ${args.map(shq).join(" ")} "$@"\n`);
    chmodSync(join(bin, command), 0o755);
  };
  for (const c of COMMANDS) wrap(c, [join(toolRepo, "dist", "cli", `${c}.js`)]);
  const state = join(hidden, "creator.json");
  wrap("ask-creator", [join(toolRepo, "dist", "eval", "creator.js"), state]);
  return { workspace, hidden, tool, bin, state };
}

function runnerPrompt(skillFile: string, tool: string, world: string, repoName: string): string {
  return `You are an agent running the skill below for a creator, from start to finish.

The tool's repo is at ${tool}: the skill's references (reference/canon.md, reference/commands.md) are there. The tool's commands are on your PATH; run them by name.

How this run works:
- The creator can only be reached with the command: ask-creator "<your message>". Its output is their reply. Whenever the skill says to ask, interview, offer or confirm, send one message with ask-creator and wait for the reply before going on. Never answer for the creator.
- The world's folder is ${world} and its GitHub repo name is ${repoName}. These are fixed for this run: tell the creator, don't ask them. Use no other repo name.
- Work until the skill's last step is done, then end with a short report of what you did.

THE SKILL:

${readFileSync(skillFile, "utf8")}`;
}

async function evalConcept(path: string, owner: string): Promise<boolean> {
  const name = basename(path).replace(/\.ya?ml$/, "");
  const concept = parse(readFileSync(path, "utf8")) as Concept;
  const { workspace, hidden, tool, bin, state } = makeFolders(name, concept.skill);
  const repoName = `${SANDBOX_PREFIX}${name}-${Date.now()}`;
  const repo = `${owner}/${repoName}`;
  const world = join(workspace, "worlds", repoName);
  writeFileSync(state, JSON.stringify({ persona: concept.creator, model: config.creatorModel, transcript: [] }, null, 2));

  const sandbox = new Sandbox(owner, SANDBOX_PREFIX);
  const checks: Check[] = [];
  const check = (n: string, ok: boolean, detail?: string) => checks.push({ name: n, ok, detail });
  process.stdout.write(`\n▶ ${name}: running ${concept.skill} (sandbox ${repo})\n  workspace: ${workspace}\n  output:    ${hidden}\n`);

  try {
    // The agent may use the file tools in its workspace, the tool's commands and ask-creator: nothing else.
    const allowed = ["Read", "Write", "Edit", "Glob", "Grep", ...[...COMMANDS, "ask-creator"].map((c) => `Bash(${c}:*)`)];
    const run = await shAsync(
      "claude",
      [
        "-p",
        "--model", config.model,
        "--setting-sources", "project",
        "--strict-mcp-config",
        "--no-session-persistence",
        "--allowedTools", ...allowed,
        "--max-budget-usd", config.budgetUsd,
        "--output-format", "json",
      ],
      {
        cwd: workspace,
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        input: runnerPrompt(join(tool, "skills", concept.skill, "SKILL.md"), tool, world, repoName),
        timeoutMs: config.timeoutMs,
      },
    );
    writeFileSync(join(hidden, "runner.json"), run.stdout || run.stderr);
    let cost = "?";
    try {
      const out = JSON.parse(run.stdout);
      if (typeof out.total_cost_usd === "number") cost = `$${out.total_cost_usd.toFixed(2)}`;
      writeFileSync(join(hidden, "report.md"), String(out.result ?? ""));
    } catch {
      /* the raw output is in runner.json */
    }
    check(
      "the agent finished",
      run.status === 0 && !run.timedOut,
      run.timedOut ? `timed out after ${config.timeoutMs / 60_000} min` : run.status === 0 ? `cost ${cost}` : run.stderr.slice(0, 500),
    );

    const created = sandbox.created();
    check("the agent created no repo but the sandbox", created.other.length === 0 && created.sandbox.every((n) => n === repoName), JSON.stringify(created));

    const { transcript } = JSON.parse(readFileSync(state, "utf8")) as { transcript: { agent: string; creator: string }[] };
    checks.push(...assertExpectations(concept.expect, { world, repo, notes: concept.creator, transcript, judgeModel: config.judgeModel, toolRepo }));
  } finally {
    const failed = sandbox.cleanUp();
    check("every sandbox repo was deleted", failed.length === 0, `still there: ${failed.join(", ")}`);
  }

  for (const c of checks) {
    const showDetail = c.detail && (!c.ok || c.name === "the agent finished" || c.name.startsWith("judge:"));
    process.stdout.write(`  ${c.ok ? "✓" : "✗"} ${c.name}${showDetail ? `\n      ${c.detail!.replace(/\n/g, "\n      ")}` : ""}\n`);
  }
  return checks.every((c) => c.ok);
}

const concepts = process.argv.slice(2);
if (concepts.length === 0) {
  process.stderr.write("Usage: npm run eval -- evals/concepts/<concept>.yaml [...]\n");
  process.exit(2);
}
try {
  const owner = requireSetup();
  let allOk = true;
  for (const c of concepts) allOk = (await evalConcept(resolve(c), owner)) && allOk;
  process.stdout.write(allOk ? "\nAll evals passed.\n" : "\nSome evals failed.\n");
  process.exit(allOk ? 0 : 1);
} catch (error) {
  process.stderr.write(`eval: ${(error as Error).message}\n`);
  process.exit(2);
}
