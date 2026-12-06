#!/usr/bin/env node
/**
 * Runs Google's Antigravity CLI (agy) as the eval's agent, to check that a skill works for an agent
 * other than Claude, reading the tool's files as plain markdown.
 *
 * agy approves its own tool calls in headless runs (even leaving its own sandbox), so the harness
 * jails it with bubblewrap instead: the run's workspace and an eval-only home are writable; the tool's
 * repo and the system are read-only; the rest of the user's home (their GitHub credentials, keyring
 * and Claude config included) isn't there at all. The network stays: agy needs Google's API. Without
 * GitHub credentials, only concepts that make no world run this way.
 *
 * The eval-only home keeps agy's login: run `node dist/eval/antigravity.js login` once, in a terminal.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ToolCall } from "./assertions.js";

/** agy's login and history for evals, apart from the user's own. */
export const AGY_HOME = process.env.EVAL_AGY_HOME ?? join(homedir(), ".local", "share", "world-eval", "antigravity-home");

/** The agy binary's real folder, where mise installs it. */
export function agyDir(): string {
  const which = spawnSync("sh", ["-c", "command -v agy || ls ~/.local/share/mise/installs/antigravity-cli/latest/agy"], { encoding: "utf8" }).stdout.trim().split("\n")[0];
  if (!which || !existsSync(which)) throw new Error("agy (the Antigravity CLI) isn't installed");
  return dirname(realpathSync(which));
}

export interface Jail {
  /** Folders the agent can change. */
  writable: string[];
  /** Folders the agent can only read (the tool's built commands, the command wrappers). */
  readOnly: string[];
  /** Read-only folders mounted at another path: [source, where the agent sees it]. */
  mounts?: [string, string][];
  cwd: string;
  env: Record<string, string>;
  /** An interactive run (the login) keeps the terminal; eval runs get a new session, so they can't type into it. */
  interactive?: boolean;
}

/** bubblewrap's arguments for a jail, ending where the command goes. */
export function jailArgs(jail: Jail): string[] {
  const home = homedir();
  mkdirSync(AGY_HOME, { recursive: true });
  const agy = agyDir();
  const node = dirname(realpathSync(process.execPath));
  const ro = [...new Set([agy, ...(node.startsWith("/usr/") ? [] : [node]), ...jail.readOnly.map((p) => realpathSync(p))])];
  return [
    "--ro-bind", "/usr", "/usr",
    "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib", "/lib64", "--symlink", "usr/bin", "/sbin",
    "--ro-bind", "/etc", "/etc",
    // /etc/resolv.conf is often a link into systemd-resolved's folder: without it, no name resolves.
    ...(existsSync("/run/systemd/resolve") ? ["--ro-bind", "/run/systemd/resolve", "/run/systemd/resolve"] : []),
    "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
    // The user's home is empty but for agy's eval-only home, mounted at the same path.
    "--tmpfs", "/home",
    "--bind", AGY_HOME, home,
    ...ro.flatMap((p) => ["--ro-bind", p, p]),
    ...(jail.mounts ?? []).flatMap(([source, target]) => ["--ro-bind", realpathSync(source), target]),
    ...jail.writable.flatMap((p) => ["--bind", p, p]),
    "--chdir", jail.cwd,
    "--unshare-pid", "--unshare-ipc", "--unshare-uts", "--die-with-parent",
    ...(jail.interactive ? [] : ["--new-session"]),
    "--clearenv",
    ...Object.entries({ HOME: home, PATH: `${agy}:${node}:/usr/bin`, LANG: process.env.LANG ?? "C.UTF-8", TERM: process.env.TERM ?? "xterm-256color", ...jail.env }).flatMap(([k, v]) => ["--setenv", k, v]),
    "--",
  ];
}

/** The agent's tool calls from agy's stream-json, named as the checks know them (run_command is Bash). */
export function readAgyStream(stdout: string): { result?: { result?: string; status?: string }; toolCalls: ToolCall[] } {
  const toolCalls: ToolCall[] = [];
  const seen = new Set<string>();
  let result: { result?: string; status?: string } | undefined;
  for (const line of stdout.split("\n")) {
    let event: { event?: string; result?: { response?: string; status?: string }; step_update?: { conversation_id?: string; step_index?: number; step_type?: string; tool_info?: { name?: string; parameters?: Record<string, unknown> } } };
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.event === "result") result = { result: event.result?.response, status: event.result?.status };
    const step = event.step_update;
    if (step?.step_type !== "tool" || !step.tool_info?.name) continue;
    const id = `${step.conversation_id}:${step.step_index}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const { name, parameters = {} } = step.tool_info;
    toolCalls.push(name === "run_command" ? { name: "Bash", input: { command: parameters.CommandLine } } : { name, input: parameters });
  }
  return { result, toolCalls };
}

// `node dist/eval/antigravity.js login`: log agy in, inside the jail, so its token lands in the eval-only home.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== "login") {
    process.stderr.write("Usage: node dist/eval/antigravity.js login\n\nLogs Antigravity in for evals, in its own home (" + AGY_HOME + "). Exit agy once you're logged in.\n");
    process.exit(2);
  }
  // Inside the jail the eval-only home is mounted at the user's home path.
  mkdirSync(join(AGY_HOME, "login"), { recursive: true });
  const run = spawnSync("bwrap", [...jailArgs({ writable: [], readOnly: [], cwd: join(homedir(), "login"), env: {}, interactive: true }), join(agyDir(), "agy")], { stdio: "inherit" });
  process.exit(run.status ?? 1);
}
