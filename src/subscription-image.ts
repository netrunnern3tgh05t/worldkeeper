import { spawn } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";
import type { GenerateRequest, Generator } from "./generator.js";
import { IMAGE_FILE } from "./visual.js";

/**
 * Live generation through a CLI the creator is logged into: Codex (their ChatGPT subscription) or Antigravity
 * (their Google subscription). Neither gets to write anything or run a command: the CLI makes the image with its
 * own image tool, which keeps it in the CLI's folder for that run, and the adapter copies it into the round.
 */

/**
 * How long a round may take before it runs manually instead. Under 10 minutes, the longest an agent's shell
 * command usually runs, so the agent sees the fallback rather than its own timeout. WORLD_GENERATE_TIMEOUT_MS
 * shortens it for tests.
 */
const timeoutMs = () => Number(process.env.WORLD_GENERATE_TIMEOUT_MS) || 9 * 60_000;

/** What one CLI run gave back: its run's id (which names its image folder) and the last thing it said. */
interface Run {
  id?: string;
  said?: string;
}

/** One line of a CLI's JSON stream: Codex's events (type) and Antigravity's (event), with the fields read here. */
interface StreamEvent {
  type?: string;
  thread_id?: string;
  item?: { type?: string; text?: string };
  event?: string;
  step_update?: { conversation_id?: string };
  result?: { conversation_id?: string; response?: string };
}

/** One CLI: how to call it for a request, and how to read its JSON stream and find its images. */
interface Cli {
  command: string;
  args(request: GenerateRequest, ask: string): string[];
  stdin?(ask: string): string;
  /** How the prompt points at the reference images: Codex attaches them, Antigravity reads them by path. */
  referencesClause(refs: string[]): string;
  /** Read one line of its JSON stream into the run. */
  read(event: StreamEvent, run: Run): void;
  imageFolder(id: string): string;
}

/** What the CLI is asked: to generate one image from the prompt, and nothing else. */
const askFor = (prompt: string, referencesClause: string) =>
  `Generate one image from the prompt below${referencesClause}. Only generate the image: don't save, copy or convert it, and run no commands.\n\nPROMPT:\n${prompt}`;

/** The round's copies of the reference images (saveRequest puts them in the round's references/). */
const roundReferences = ({ references, dir }: GenerateRequest) => references.map((r) => join(dir, "references", basename(r)));

const codex: Cli = {
  command: "codex",
  args: (request) => [
    "exec",
    "--skip-git-repo-check",
    "--sandbox",
    "read-only",
    "--cd",
    request.dir,
    "--json",
    ...roundReferences(request).flatMap((r) => ["--image", r]),
    "-",
  ],
  stdin: (ask) => ask,
  referencesClause: (refs) => (refs.length === 0 ? "" : ", using the attached reference images"),
  read(event, run) {
    if (event.type === "thread.started") run.id = event.thread_id;
    if (event.type === "item.completed" && event.item?.type === "agent_message") run.said = event.item.text;
  },
  imageFolder: (id) => join(process.env.CODEX_HOME || join(homedir(), ".codex"), "generated_images", id),
};

/** Every kind of agy permission but read_file: no commands, file writes, MCP tools or web reads. */
const AGY_DENY = ["command(*)", "write_file(*)", "mcp(*)", "read_url(*)"];

const antigravity: Cli = {
  command: "agy",
  args: (request, ask) => [
    "-p",
    ask,
    "--sandbox",
    "--add-dir",
    request.dir,
    "--output-format",
    "stream-json",
    "--print-timeout",
    `${Math.round(timeoutMs() / 1000)}s`,
    // Headless agy approves whatever isn't denied: it may only read (the reference images), and the sandbox keeps it in the round.
    "--settings",
    JSON.stringify({ permissions: { deny: AGY_DENY } }),
  ],
  referencesClause: (refs) => (refs.length === 0 ? "" : `, using these reference images: ${refs.join(", ")}`),
  read(event, run) {
    run.id ??= event.step_update?.conversation_id ?? event.result?.conversation_id;
    if (event.event === "result") run.said = event.result?.response;
  },
  imageFolder: (id) => join(homedir(), ".gemini", "antigravity-cli", "brain", id),
};

/** The last few lines of what a failed CLI printed, for the reason the round runs manually. */
const tail = (text: string) => text.trim().split("\n").slice(-3).join(" ").slice(0, 400);

/**
 * Run the CLI in the round's folder; resolves with its run, or rejects with why it made nothing. The CLI runs
 * in a process group of its own, so a timeout stops it and everything it started, and the command can exit.
 */
function runCli(cli: Cli, request: GenerateRequest, ask: string): Promise<Run> {
  return new Promise((done, failed) => {
    const child = spawn(cli.command, cli.args(request, ask), { cwd: request.dir, stdio: ["pipe", "pipe", "pipe"], detached: true });
    const run: Run = {};
    let stdout = "";
    let stderr = "";
    let settled = false;
    const settle = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) failed(error);
      else done(run);
    };
    const stopGroup = (signal: NodeJS.Signals) => {
      try {
        if (child.pid) process.kill(-child.pid, signal);
      } catch {
        // The group has already gone.
      }
    };
    const limit = timeoutMs();
    const timer = setTimeout(() => {
      stopGroup("SIGTERM");
      setTimeout(() => stopGroup("SIGKILL"), 5_000).unref();
      for (const stream of [child.stdin, child.stdout, child.stderr]) stream.destroy();
      child.unref();
      settle(new Error(`${cli.command} made no image within ${Math.round(limit / 1000)} seconds`));
    }, limit);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    // A CLI that exits before reading its prompt (logged out, say) closes stdin: its exit code tells why.
    child.stdin.on("error", () => {});
    child.on("error", (error: NodeJS.ErrnoException) =>
      settle(new Error(error.code === "ENOENT" ? `${cli.command} isn't installed (or isn't on PATH)` : `${cli.command} couldn't start: ${error.message}`)),
    );
    child.on("close", (code) => {
      for (const line of stdout.split("\n")) {
        try {
          cli.read(JSON.parse(line) as StreamEvent, run);
        } catch {
          // Not a JSON event: a log line.
        }
      }
      settle(code === 0 ? undefined : new Error(`${cli.command} exited with code ${code}: ${tail(stderr || stdout)}`));
    });
    child.stdin.end(cli.stdin?.(ask) ?? "");
  });
}

/** A generator that has the CLI make one image, then copies the images of its run into the round as image-<n>. */
function cliGenerator(cli: Cli): Generator {
  return {
    async generate(request) {
      const run = await runCli(cli, request, askFor(request.prompt, cli.referencesClause(roundReferences(request))));
      const folder = run.id ? cli.imageFolder(run.id) : undefined;
      const made =
        folder && existsSync(folder)
          ? readdirSync(folder)
              .filter((f) => IMAGE_FILE.test(f))
              .map((f) => join(folder, f))
              .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
          : [];
      if (made.length === 0) throw new Error(`${cli.command} finished without an image${run.said ? `: "${tail(run.said)}"` : ""}`);
      return {
        mode: "live",
        images: made.map((image, i) => {
          const path = join(request.dir, `image-${i + 1}${extname(image).toLowerCase()}`);
          copyFileSync(image, path);
          return path;
        }),
      };
    },
  };
}

export const codexGenerator = cliGenerator(codex);
export const antigravityGenerator = cliGenerator(antigravity);
