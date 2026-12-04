import { spawn, spawnSync } from "node:child_process";

export interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

export const sh = (program: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; input?: string } = {}): Result => {
  const r = spawnSync(program, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
};

/** Run a long program asynchronously, so signals still reach the harness, and kill it after `timeoutMs`. */
export function shAsync(
  program: string,
  args: string[],
  opts: { cwd: string; env: NodeJS.ProcessEnv; input: string; timeoutMs: number },
): Promise<Result & { timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { cwd: opts.cwd, env: opts.env });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, opts.timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, timedOut });
    });
    child.stdin.end(opts.input);
  });
}

/** Quote one argument for a POSIX shell script. */
export const shq = (arg: string) => `'${arg.replace(/'/g, `'\\''`)}'`;
