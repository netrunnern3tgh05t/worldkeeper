import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
export const fixture = (name: string) => join(repoRoot, "tests", "fixtures", name);

export function run(bin: "world-check" | "world-scaffold", args: string[]) {
  const result = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", `${bin}.js`), ...args], {
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

export function checkJson(dir: string) {
  const result = run("world-check", [dir, "--json"]);
  return { ...result, report: JSON.parse(result.stdout) };
}

export function tempDir() {
  return mkdtempSync(join(tmpdir(), "world-test-"));
}

export function copyFixture(name: string) {
  const dir = tempDir();
  cpSync(fixture(name), dir, { recursive: true });
  return dir;
}
