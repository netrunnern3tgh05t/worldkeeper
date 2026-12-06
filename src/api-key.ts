import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The world's ignored env file, where `world-key` keeps the image model's API key: its only source. */
export const ENV_FILE = ".env";
/** The variable the key is stored under in the env file. */
export const KEY_VAR = "GEMINI_API_KEY";

const isKeyLine = (line: string) => line.startsWith(`${KEY_VAR}=`);

/** The API key in the world's env file, or undefined when there is none. */
export function readApiKey(worldDir: string): string | undefined {
  const path = join(worldDir, ENV_FILE);
  const line = existsSync(path) ? readFileSync(path, "utf8").split("\n").find(isKeyLine) : undefined;
  return line?.slice(KEY_VAR.length + 1).trim().replace(/^(["'])(.*)\1$/, "$2") || undefined;
}

/**
 * Save the key in the env file, replacing an older one and keeping every other line as it was. The file is
 * written owner-only and then moved into place, so the key is never readable by others, even for a moment.
 */
export function writeApiKey(worldDir: string, key: string): void {
  const path = join(worldDir, ENV_FILE);
  const lines = existsSync(path) ? readFileSync(path, "utf8").replace(/\n$/, "").split("\n").filter((l) => !isKeyLine(l)) : [];
  const kept = lines.length === 1 && lines[0] === "" ? [] : lines;
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, [...kept, `${KEY_VAR}=${key}`].join("\n") + "\n", { mode: 0o600 });
  chmodSync(temp, 0o600);
  renameSync(temp, path);
}

/** Whether git already tracks the env file in this world: then an ignore rule can't keep the key out of commits. */
export const envFileTracked = (worldDir: string) => spawnSync("git", ["-C", worldDir, "ls-files", "--error-unmatch", ENV_FILE], { stdio: "ignore" }).status === 0;
