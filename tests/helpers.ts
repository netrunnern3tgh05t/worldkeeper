import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
export const fixture = (name: string) => join(repoRoot, "tests", "fixtures", name);

export function run(bin: "world-check" | "world-scaffold" | "world-templates", args: string[]) {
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

/** A copy of world-valid with the named broken overlay copied over it. */
export function brokenWorld(defect: string) {
  const dir = copyFixture("world-valid");
  cpSync(join(repoRoot, "tests", "fixtures", "canon-broken", defect), dir, { recursive: true });
  return dir;
}

export const codesAndFiles = (report: { problems: { code: string; file: string; field?: string }[] }) =>
  report.problems.map((p) => ({ code: p.code, file: p.file, field: p.field }));

/** A copy of world-valid with the given fixture overlays copied over it, in order. */
export function worldWith(...overlays: string[]) {
  const dir = copyFixture("world-valid");
  for (const overlay of overlays) cpSync(join(repoRoot, "tests", "fixtures", overlay), dir, { recursive: true });
  return dir;
}
