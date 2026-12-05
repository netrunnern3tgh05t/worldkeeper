import { spawnSync } from "node:child_process";

export interface ExecResult {
  /** Exit code, or null when the program couldn't be started (for example, it isn't installed). */
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Run a program without a shell and capture its output. */
export function exec(program: string, args: string[], cwd?: string): ExecResult {
  const result = spawnSync(program, args, { cwd, encoding: "utf8" });
  return { status: result.error ? null : result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export const succeeds = (program: string, args: string[], cwd?: string) => exec(program, args, cwd).status === 0;

/** A git or gh step that failed: the commands report it and exit 2. */
export class StepError extends Error {}

/** Run a program; return its stdout, or throw a StepError saying which step failed. */
export function mustRun(program: string, args: string[], what: string, cwd?: string): string {
  const result = exec(program, args, cwd);
  if (result.status !== 0) throw new StepError(`can't ${what}: ${(result.stderr || result.stdout).trim()}`);
  return result.stdout;
}
