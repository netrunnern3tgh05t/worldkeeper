import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot, tempDir } from "./helpers.js";

/** The eval's ask-creator, on a fresh conversation state. */
function askCreator(args: string[]) {
  const dir = tempDir();
  const state = join(dir, "state.json");
  writeFileSync(state, JSON.stringify({ persona: "x", model: "x", transcript: [] }));
  const result = spawnSync(process.execPath, [join(repoRoot, "dist", "eval", "creator.js"), state, ...args], { cwd: dir, encoding: "utf8" });
  return { ...result, dir, transcript: JSON.parse(readFileSync(state, "utf8")).transcript };
}

describe("the eval's ask-creator", () => {
  it("answers --help itself: the creator never sees it", () => {
    const result = askCreator(["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("--file");
    expect(result.transcript).toEqual([]);
  });

  it("refuses a --file it can't read, sending nothing", () => {
    const result = askCreator(["--file", "missing.md"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("missing.md");
    expect(result.transcript).toEqual([]);
  });
});
