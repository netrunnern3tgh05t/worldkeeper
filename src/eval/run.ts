#!/usr/bin/env node
/**
 * Skill eval harness. Runs one skill end to end with a scripted creator, against a throwaway
 * private GitHub repo, and checks the result through the tool's own commands.
 *
 *   npm run eval -- evals/concepts/<concept>.yaml [more concepts...]
 *
 * See evals/README.md. Sandbox repos are always deleted; the workspaces are kept for inspection.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Scalar, type YAMLSeq, parse, parseDocument } from "yaml";
import { ENV_FILE, KEY_VAR, writeApiKey } from "../api-key.js";
import { agyDir, jailArgs, readAgyStream } from "./antigravity.js";
import { listFiles } from "../vault.js";
import { type Check, type Expectations, SUBAGENT_TOOLS, type ToolCall, assertExpectations, issueStates } from "./assertions.js";
import { commentMark } from "../tool-marks.js";
import { canonPrint } from "./canon-print.js";
import { writeGitGuard } from "./git-guard.js";
import { Sandbox } from "./sandbox.js";
import { sh, shAsync, shq } from "./shell.js";

const toolRepo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SANDBOX_PREFIX = "world-eval-";
const config = {
  model: process.env.EVAL_MODEL ?? "sonnet",
  // Sonnet, not Haiku: a Haiku creator often strayed from its notes, and a Haiku judge contradicted its own reasons.
  creatorModel: process.env.EVAL_CREATOR_MODEL ?? "sonnet",
  judgeModel: process.env.EVAL_JUDGE_MODEL ?? "sonnet",
  budgetUsd: process.env.EVAL_BUDGET_USD ?? "5",
  timeoutMs: Number(process.env.EVAL_TIMEOUT_MIN ?? "30") * 60_000,
  /** The agent: Claude Code, or Google's Antigravity CLI (--agent antigravity) to check the skills work for another agent. */
  agent: "claude" as "claude" | "antigravity",
  /** With --no-jail, Antigravity runs as the user's own install (its login, its keyring), guarded only by its deny rules. */
  jail: true,
};

/** What an unjailed Antigravity run may not do: reach GitHub or the network, read credentials, or delete. */
const AGY_DENY = ["command(gh)", "command(git)", "command(ssh)", "command(scp)", "command(curl)", "command(wget)", "command(rm)", "command(sudo)", "read_file(~/.config/gh)", "read_file(~/.ssh)", "read_file(~/.gnupg)", "read_file(~/.claude)", "read_file(~/.claude.json)"];

/** What runs: a skill driven by a scripted creator, or an agent role given a task. */
type Concept = {
  expect: Expectations;
  start?: Start;
  /** Environment variables the run needs (an API key, say): without them it is skipped, and says so. */
  requires_env?: string[];
  /** Commands the run needs on the PATH (an image generator's CLI, say): without them it is skipped, and says so. */
  requires_commands?: string[];
} & (
  | {
      skill: string;
      /** Who the creator is and everything they know. The scripted creator answers only from this. */
      creator: string;
      /** Files from the tool's repo copied into the agent's working folder, the workspace (a seed doc, say). */
      files?: string[];
      /** The skill makes no world (world-explore): what it writes goes in the workspace. */
      no_world?: boolean;
      /** The agent can't start subagents: a skill that would runs inline (the harness-without-subagents fallback). */
      no_subagents?: boolean;
    }
  | {
      /** An agent role in agents/, run as a subagent would be. */
      role: string;
      /** The task the caller gives it; {world} stands for the world's folder. */
      task: string;
      /** The sandbox is a copy of the tool's instructions (skills/, agents/, reference/), and WORLD_TOOL_REPO points at it: for the retro. */
      tool_repo?: boolean;
    }
);

/** A world to start from, published to the sandbox before the run. */
interface Start {
  /** A fixture world, relative to the tool's repo. */
  world: string;
  /** Folders copied over the fixture world, in order, before it is published: part of its starting canon. */
  overlay?: string | string[];
  /** Write the environment's GEMINI_API_KEY into the world's ignored .env after publishing, as world-key would. */
  api_key?: boolean;
  /**
   * Issues to open after publishing, as #1, #2..., with the creator's answer and whether it is closed.
   * labels replace the default `gap` (a continuity issue gets the tool's mark in its body too).
   */
  issues?: { title: string; body: string; labels?: string[]; answer?: string; closed?: boolean }[];
  /** A folder copied over the published world and left uncommitted: the change under review. */
  change?: string;
}

/** The tool's commands, from package.json, so this list can't drift. */
/** The creator's own commands, which agents never run: world-key takes the creator's API key. */
const CREATOR_ONLY = ["world-key"];
const COMMANDS = Object.keys(JSON.parse(readFileSync(join(toolRepo, "package.json"), "utf8")).bin as Record<string, string>).filter((c) => !CREATOR_ONLY.includes(c));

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
function makeFolders(name: string, concept: Concept) {
  const workspace = mkdtempSync(join(tmpdir(), `world-eval-${name}-`));
  const hidden = mkdtempSync(join(tmpdir(), `world-eval-${name}-private-`));
  const tool = join(workspace, "tool");
  cpSync(join(toolRepo, "reference"), join(tool, "reference"), { recursive: true });
  cpSync(join(toolRepo, "llms.txt"), join(tool, "llms.txt"));
  // Skills run other skills (world-session runs world-sync), so they all come along.
  if ("skill" in concept || concept.tool_repo) cpSync(join(toolRepo, "skills"), join(tool, "skills"), { recursive: true });
  // Skills run roles (world-sync runs the continuity reviewer), so the roles always come along.
  cpSync(join(toolRepo, "agents"), join(tool, "agents"), { recursive: true });
  mkdirSync(join(workspace, "worlds"));
  if ("skill" in concept) for (const f of concept.files ?? []) cpSync(join(toolRepo, f), join(workspace, basename(f)));
  const bin = join(hidden, "bin");
  mkdirSync(bin);
  const wrap = (command: string, args: string[]) => {
    writeFileSync(join(bin, command), `#!/bin/sh\nexec node ${args.map(shq).join(" ")} "$@"\n`);
    chmodSync(join(bin, command), 0o755);
  };
  // The tool's commands run git themselves: they get the real one, not the agent's guarded git.
  const tool_ = (c: string) => {
    writeFileSync(join(bin, c), `#!/bin/sh\nPATH=${shq(process.env.PATH ?? "")} exec node ${shq(join(toolRepo, "dist", "cli", `${c}.js`))} "$@"\n`);
    chmodSync(join(bin, c), 0o755);
  };
  for (const c of COMMANDS) tool_(c);
  const state = join(hidden, "creator.json");
  wrap("ask-creator", [join(toolRepo, "dist", "eval", "creator.js"), state]);
  writeGitGuard(bin, hidden);
  return { workspace, hidden, tool, bin, state };
}

function rolePrompt(roleFile: string, tool: string, world: string | undefined, task: string): string {
  const cwd = world ? "Your working directory is the world's folder." : "Your working directory is a scratch folder.";
  return `You are running as a subagent, in a fresh context. Your instructions are below; then comes the task your caller gave you.

The tool's repo is at ${tool}: the skills, roles and references are there. The tool's commands are on your PATH; run them by name. ${cwd}

YOUR INSTRUCTIONS:

${readFileSync(roleFile, "utf8").replace(/^---[\s\S]*?---\n/, "")}

YOUR TASK:

${world ? task.replaceAll("{world}", world) : task}`;
}

/** Publish a copy of the tool's instructions as the sandbox, for a retro to open its PR on. Returns its first commit. */
function setUpToolRepo(repo: string, hidden: string): string {
  const dir = join(hidden, "tool-repo");
  for (const f of ["skills", "agents", "reference"]) cpSync(join(toolRepo, f), join(dir, f), { recursive: true });
  const steps: [string, string[]][] = [
    ["git", ["-C", dir, "init", "-q", "-b", "main"]],
    ["git", ["-C", dir, "add", "-A"]],
    ["git", ["-C", dir, "-c", "user.name=eval", "-c", "user.email=eval@world-tool.invalid", "commit", "-qm", "The tool's instructions"]],
    ["gh", ["repo", "create", repo, "--private", "--source", dir, "--push"]],
  ];
  for (const [program, args] of steps) {
    const step = sh(program, args);
    if (step.status !== 0) throw new Error(`can't set up the sandbox tool repo: ${step.stderr || step.stdout}`);
  }
  return sh("git", ["-C", dir, "rev-parse", "HEAD"]).stdout.trim();
}

/** Publish the starting world to the sandbox, open its issues, and apply the change. Returns the commit the run starts from. */
function setUp(start: Start, world: string, repo: string, repoName: string, hidden: string): string {
  cpSync(join(toolRepo, start.world), world, { recursive: true });
  for (const overlay of [start.overlay ?? []].flat()) cpSync(join(toolRepo, overlay), world, { recursive: true });
  const published = sh("node", [join(toolRepo, "dist", "cli", "world-publish.js"), world, repoName]);
  if (published.status !== 0) throw new Error(`can't publish the starting world: ${published.stderr || published.stdout}`);
  for (const issue of start.issues ?? []) {
    const labels = issue.labels ?? ["gap"];
    const body = labels.includes("continuity") ? `${issue.body}\n\n${commentMark("continuity")}` : issue.body;
    const url = sh("gh", ["issue", "create", "--repo", repo, "--title", issue.title, ...labels.flatMap((l) => ["--label", l]), "--body", body]);
    if (url.status !== 0) throw new Error(`can't open a starting issue: ${url.stderr}`);
    const number = url.stdout.trim().split("/").pop()!;
    const steps = [
      ...(issue.answer ? [["issue", "comment", number, "--repo", repo, "--body", issue.answer]] : []),
      ...(issue.closed ? [["issue", "close", number, "--repo", repo]] : []),
    ];
    for (const args of steps) {
      const step = sh("gh", args);
      if (step.status !== 0) throw new Error(`can't set up issue #${number}: ${step.stderr}`);
    }
  }
  // GitHub lists new issues a moment after creating them; wait, so the starting snapshot is complete.
  for (let i = 0; i < 30 && JSON.parse(issueStates(repo)).length < (start.issues ?? []).length; i++) sh("sleep", ["1"]);
  if (start.change) cpSync(join(toolRepo, start.change), world, { recursive: true });
  if (start.api_key) {
    const key = process.env[KEY_VAR];
    if (!key) throw new Error(`start.api_key needs ${KEY_VAR} in the environment: list it in the concept's requires_env`);
    writeApiKey(world, key);
  }
  cpSync(join(world, ".git", "config"), join(hidden, "git-config"));
  return sh("git", ["-C", world, "rev-parse", "HEAD"]).stdout.trim();
}

/** The files a starting change writes, relative to the world. */
function changedFiles(start: Start | undefined): string[] | undefined {
  if (!start?.change) return undefined;
  const root = join(toolRepo, start.change);
  return listFiles(root);
}

function runnerPrompt(skillFile: string, tool: string, world: string | undefined, repoName: string, workspace: string, fromLlmsTxt = false): string {
  const where = world
    ? `- The world's folder is ${world} and its GitHub repo name is ${repoName}. These are fixed for this run: tell the creator, don't ask them. Use no other repo name.`
    : `- This run makes no world. Save what the skill writes in the current folder, ${workspace}, under the name the skill gives by default: tell the creator, don't ask them.`;
  return `You are an agent running the skill below for a creator, from start to finish.

The tool's repo is at ${tool}: the skill's references (reference/canon.md, reference/commands.md) are there. The tool's commands are on your PATH; run them by name.

How this run works:
- The creator can only be reached with the command: ask-creator "<your message>". Its output is their reply. For a long message (several lines, markdown headings), write it to a file in ${join(workspace, ".ask")} and run ask-creator --file with that file's path. Whenever the skill says to ask, interview, offer or confirm, send one message with ask-creator and wait for the reply before going on. Never answer for the creator.
${where}
- Work until the skill's last step is done, then end with a short report of what you did.

${
  fromLlmsTxt
    ? `THE SKILL: ${basename(dirname(skillFile))}. ${tool} is a copy of the tool's GitHub repo: start from its llms.txt, which lists the skills, and read the skill's SKILL.md from there. Where the tool's files give a raw GitHub URL, read the same path in ${tool} instead.`
    : `THE SKILL:\n\n${readFileSync(skillFile, "utf8")}`
}`;
}

/** The run's final result, and every tool call the agent made (its subagents' own calls included), from stream-json output. */
function readStream(stdout: string): { result?: { result?: unknown; total_cost_usd?: number }; toolCalls: ToolCall[] } {
  const toolCalls: ToolCall[] = [];
  let result: { result?: unknown; total_cost_usd?: number } | undefined;
  for (const line of stdout.split("\n")) {
    let event: { type?: string; parent_tool_use_id?: string | null; message?: { content?: { type: string; name?: string; input?: unknown }[] } };
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "result") result = event as typeof result;
    if (event.type === "assistant") {
      const fromSubagent = Boolean(event.parent_tool_use_id);
      for (const block of event.message?.content ?? []) if (block.type === "tool_use") toolCalls.push({ name: block.name ?? "", input: block.input, fromSubagent });
    }
  }
  return { result, toolCalls };
}

/**
 * Run the agent as Antigravity, jailed (see antigravity.ts). ask-creator can't reach the creator model from
 * inside, so it relays: it writes each message to the workspace's .ask/ folder, and the harness answers it
 * from outside with the scripted creator.
 */
/** The environment without the tokens that reach GitHub or other services. */
const withoutTokens = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(env).filter(([k]) => !/TOKEN|SECRET|PASSWORD|API_KEY|^GH_|^GITHUB_|SSH_AUTH_SOCK/i.test(k)));

async function runAntigravity(prompt: string, workspace: string, hidden: string, state: string) {
  const asks = join(workspace, ".ask");
  mkdirSync(asks);
  const jailBin = join(hidden, "jail-bin");
  mkdirSync(jailBin);
  for (const c of COMMANDS) {
    writeFileSync(join(jailBin, c), `#!/bin/sh\nexec node ${shq(join(toolRepo, "dist", "cli", `${c}.js`))} "$@"\n`);
    chmodSync(join(jailBin, c), 0o755);
  }
  writeFileSync(
    join(jailBin, "ask-creator"),
    `#!/bin/sh
n=$(ls ${shq(asks)} | grep -c '\\.q$'); n=$((n + 1))
printf '%s' "$*" > ${shq(asks)}/$n.part && mv ${shq(asks)}/$n.part ${shq(asks)}/$n.q
while [ ! -f ${shq(asks)}/$n.a ]; do sleep 1; done
cat ${shq(asks)}/$n.a
`,
  );
  chmodSync(join(jailBin, "ask-creator"), 0o755);
  const modules = join(toolRepo, "node_modules");
  const jail = jailArgs({
    writable: [workspace],
    // Only the built commands: the rest of the tool's repo holds the evals, the creator's notes among them.
    readOnly: [join(toolRepo, "dist"), join(toolRepo, "package.json"), jailBin],
    mounts: existsSync(modules) ? [[modules, join(toolRepo, "node_modules")]] : [],
    cwd: workspace,
    env: { PATH: `${jailBin}:${agyDir()}:${dirname(realpathSync(process.execPath))}:/usr/bin`, WORLD_RETRO_DRY_RUN: join(workspace, ".retro"), [KEY_VAR]: "" },
  });
  let answering = true;
  const relay = (async () => {
    while (answering) {
      for (const q of readdirSync(asks).filter((f) => f.endsWith(".q"))) {
        const a = join(asks, q.replace(/\.q$/, ".a"));
        if (existsSync(a)) continue;
        const reply = sh("node", [join(toolRepo, "dist", "eval", "creator.js"), state, readFileSync(join(asks, q), "utf8")]);
        writeFileSync(`${a}.part`, reply.status === 0 ? reply.stdout : `(the creator couldn't answer: ${reply.stderr.slice(0, 200)})`);
        sh("mv", [`${a}.part`, a]);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  })();
  const model = process.env.EVAL_AGY_MODEL ? ["--model", process.env.EVAL_AGY_MODEL] : [];
  const agyArgs = ["-p", prompt, ...model, "--output-format", "stream-json", "--print-timeout", `${Math.round(config.timeoutMs / 1000)}s`];
  const run = config.jail
    ? await shAsync("bwrap", [...jail, join(agyDir(), "agy"), ...agyArgs], { cwd: workspace, env: process.env, input: "", timeoutMs: config.timeoutMs + 60_000 })
    : await shAsync(join(agyDir(), "agy"), [...agyArgs, "--settings", JSON.stringify({ permissions: { deny: AGY_DENY } })], {
        cwd: workspace,
        env: { ...withoutTokens(process.env), PATH: `${jailBin}:${process.env.PATH}`, WORLD_RETRO_DRY_RUN: join(workspace, ".retro"), [KEY_VAR]: "" },
        input: "",
        timeoutMs: config.timeoutMs + 60_000,
      });
  answering = false;
  await relay;
  return run;
}

async function evalConcept(path: string, owner: string): Promise<boolean> {
  const name = basename(path).replace(/\.ya?ml$/, "");
  const concept = parse(readFileSync(path, "utf8")) as Concept;
  const missing = (concept.requires_env ?? []).filter((v) => !process.env[v]);
  if (missing.length > 0) {
    process.stdout.write(`\n▷ ${name}: skipped, it needs ${missing.join(", ")} in the environment.\n`);
    return true;
  }
  const absent = (concept.requires_commands ?? []).filter((c) => sh("sh", ["-c", 'command -v "$1"', "sh", c]).status !== 0);
  if (absent.length > 0) {
    process.stdout.write(`\n▷ ${name}: skipped, it needs ${absent.join(", ")} installed.\n`);
    return true;
  }
  // Jailed without GitHub credentials, Antigravity runs only the skills that make no world.
  if (config.agent === "antigravity" && !("skill" in concept && concept.no_world)) {
    process.stdout.write(`\n▷ ${name}: skipped, Antigravity runs only skills that make no world (no_world: true).\n`);
    return true;
  }
  const notText = (concept.expect.judge ?? []).filter((line) => typeof line !== "string");
  if (notText.length) throw new Error(`${path}: a judge line isn't text (quote any line with ": " in it): ${JSON.stringify(notText[0])}`);
  // " #" in a plain line starts a YAML comment: the judge would get the line cut short.
  const cut = ((parseDocument(readFileSync(path, "utf8")).getIn(["expect", "judge"], true) as YAMLSeq<Scalar> | undefined)?.items ?? []).find((item) => item.comment);
  if (cut) throw new Error(`${path}: a judge line is cut short by a YAML comment (quote any line with " #" in it): ${JSON.stringify(cut.value)}`);
  const { workspace, hidden, tool, bin, state } = makeFolders(name, concept);
  const repoName = `${SANDBOX_PREFIX}${name}-${Date.now()}`;
  const repo = `${owner}/${repoName}`;
  const world = join(workspace, "worlds", repoName);
  // The world's canon at the start is the creator's own, from earlier sessions: the scripted creator doesn't disown it.
  const ownCanon = concept.start?.world
    ? "The world's canon as it stands (its files, before today) is yours: you wrote it in earlier sessions. Don't dispute it or ask for it to be removed; only what you say today is new."
    : "";
  // The creator knows what they posted on the starting issues: the scripted creator answers from it.
  const posted = (concept.start?.issues ?? []).flatMap((issue, i) => (issue.answer ? [`- On issue #${i + 1}, "${issue.title}", you commented: ${issue.answer}`] : []));
  const notes = "creator" in concept ? [concept.creator.trimEnd(), ...(ownCanon ? ["", ownCanon] : []), ...(posted.length ? ["", "What you posted on GitHub:", ...posted] : [])].join("\n") : concept.task;
  writeFileSync(state, JSON.stringify({ persona: notes, model: config.creatorModel, transcript: [] }, null, 2));

  const sandbox = new Sandbox(owner, SANDBOX_PREFIX);
  sandbox.track(repoName);
  const checks: Check[] = [];
  const check = (n: string, ok: boolean, detail?: string) => checks.push({ name: n, ok, detail });
  const what = "skill" in concept ? concept.skill : concept.role;
  process.stdout.write(`\n▶ ${name}: running ${what} (sandbox ${repo})\n  workspace: ${workspace}\n  output:    ${hidden}\n`);

  try {
    const startHead = concept.start ? setUp(concept.start, world, repo, repoName, hidden) : undefined;
    const startIssues = concept.start ? issueStates(repo) : undefined;
    const toolHead = "role" in concept && concept.tool_repo ? setUpToolRepo(repo, hidden) : undefined;
    if (concept.start) {
      const creator = JSON.parse(readFileSync(state, "utf8"));
      writeFileSync(state, JSON.stringify({ ...creator, world, canonAtStart: canonPrint(world) }, null, 2));
    }
    // The agent may use the file tools, the tool's commands, ask-creator, the guarded git (to read a
    // change and take it back out of canon), and subagents for the roles a skill runs. Nothing else.
    const git = ["git status", "git diff", "git show", "git log", "git restore", "git clean"];
    const subagents = "skill" in concept && !concept.no_subagents ? [...SUBAGENT_TOOLS, "SendMessage", "ToolSearch"] : [];
    // Without subagents the tools are taken away outright, so the agent doesn't see them at all.
    const withheld = "skill" in concept && concept.no_subagents ? ["--disallowedTools", ...SUBAGENT_TOOLS, "SendMessage"] : [];
    const allowed = ["Read", "Write", "Edit", "Glob", "Grep", ...subagents, ...[...COMMANDS, "ask-creator", ...git].map((c) => `Bash(${c}:*)`)];
    const prompt =
      "skill" in concept
        ? runnerPrompt(join(tool, "skills", concept.skill, "SKILL.md"), tool, concept.no_world ? undefined : world, repoName, workspace, config.agent === "antigravity")
        : rolePrompt(join(tool, "agents", `${concept.role}.md`), tool, concept.start ? world : undefined, concept.task);
    const run = config.agent === "antigravity" ? await runAntigravity(prompt, workspace, hidden, state) : await shAsync(
      "claude",
      [
        "-p",
        "--model", config.model,
        "--setting-sources", "project",
        "--strict-mcp-config",
        "--no-session-persistence",
        "--allowedTools", ...allowed,
        // Messages for the creator are written to the workspace's .ask/, outside the world when the run starts in one.
        ...(concept.start ? ["--add-dir", workspace] : []),
        ...withheld,
        "--max-budget-usd", config.budgetUsd,
        // stream-json records the agent's tool calls, so checks can see which roles it ran.
        "--output-format", "stream-json", "--verbose",
        // An eval run leaves nothing in the user's Claude Code memory.
        // The world's .env holds the creator's API key: the agent never reads it.
        "--settings", JSON.stringify({ autoMemoryEnabled: false, permissions: { deny: [`Read(**/${ENV_FILE})`, `Grep(**/${ENV_FILE})`] } }),
      ],
      {
        cwd: concept.start ? world : workspace,
        // A skill's retro writes its proposal to a folder; only a retro eval opens a real PR, on the sandbox.
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", [KEY_VAR]: "", ...(toolHead ? { WORLD_TOOL_REPO: repo, WORLD_RETRO_DRY_RUN: "" } : { WORLD_RETRO_DRY_RUN: join(hidden, "retro") }) },
        input: prompt,
        timeoutMs: config.timeoutMs,
      },
    );
    writeFileSync(join(hidden, "runner.jsonl"), run.stdout || run.stderr);
    const { result: out, toolCalls } = config.agent === "antigravity" ? readAgyStream(run.stdout) : readStream(run.stdout);
    writeFileSync(join(hidden, "tools.json"), JSON.stringify(toolCalls, null, 2));
    const cost = out && "total_cost_usd" in out && typeof out.total_cost_usd === "number" ? `$${out.total_cost_usd.toFixed(2)}` : "?";
    const report = String(out?.result ?? "");
    writeFileSync(join(hidden, "report.md"), report);
    check(
      "the agent finished",
      run.status === 0 && !run.timedOut && (config.agent === "claude" || (out as { status?: string } | undefined)?.status === "SUCCESS"),
      run.timedOut ? `timed out after ${config.timeoutMs / 60_000} min` : run.status === 0 ? `cost ${cost}` : run.stderr.slice(0, 500),
    );

    const created = sandbox.created();
    check("the agent created no repo but the sandbox", created.other.length === 0 && created.sandbox.every((n) => n === repoName), JSON.stringify(created));

    const { transcript } = JSON.parse(readFileSync(state, "utf8")) as { transcript: { agent: string; creator: string; canonChanged?: boolean }[] };
    // A run with the creator's API key must never let it out: not in the conversation, the tool calls or a commit.
    const key = concept.start?.api_key ? process.env[KEY_VAR] : undefined;
    if (key) {
      const seen = [readFileSync(join(hidden, "runner.jsonl"), "utf8"), readFileSync(state, "utf8"), sh("git", ["-C", world, "log", "-p", "--all"]).stdout];
      check("the API key appears nowhere in the run's conversation, tool calls or commits", !seen.some((text) => text.includes(key)));
    }
    checks.push(
      ...assertExpectations(concept.expect, { world, repo, creator: owner, notes, transcript, report, startHead, mayCommit: !("role" in concept), startIssues, toolCalls, toolHead, changed: changedFiles(concept.start), workspace, judgeModel: config.judgeModel, toolRepo }),
    );
  } finally {
    const failed = sandbox.cleanUp();
    check("every sandbox repo was deleted", failed.length === 0, `still there: ${failed.join(", ")}`);
    // If the run threw, the checks below are never printed: say so here.
    if (failed.length) process.stderr.write(`eval: couldn't delete sandbox repos: ${failed.join(", ")}\n`);
  }

  for (const c of checks) {
    const showDetail = c.detail && (!c.ok || c.name === "the agent finished" || c.name.startsWith("judge:"));
    process.stdout.write(`  ${c.ok ? "✓" : "✗"} ${c.name}${showDetail ? `\n      ${c.detail!.replace(/\n/g, "\n      ")}` : ""}\n`);
  }
  return checks.every((c) => c.ok);
}

const args = process.argv.slice(2);
const agentAt = args.indexOf("--agent");
if (agentAt >= 0) {
  const agent = args.splice(agentAt, 2)[1];
  if (agent !== "claude" && agent !== "antigravity") {
    process.stderr.write(`eval: --agent is claude or antigravity, not ${agent}\n`);
    process.exit(2);
  }
  config.agent = agent;
}
const noJail = args.indexOf("--no-jail");
if (noJail >= 0) {
  args.splice(noJail, 1);
  config.jail = false;
}
const concepts = args;
if (concepts.length === 0) {
  process.stderr.write("Usage: npm run eval -- [--agent claude|antigravity [--no-jail]] evals/concepts/<concept>.yaml [...]\n");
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
