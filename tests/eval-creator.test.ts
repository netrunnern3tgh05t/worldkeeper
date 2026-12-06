import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { asksCreator } from "../src/eval/assertions.js";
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

describe("which Bash calls count as asking the creator", () => {
  const bash = (command: string) => asksCreator({ name: "Bash", input: { command } });

  it("counts ask-creator run as a command, alone or in a chain", () => {
    expect(bash('ask-creator "Which name?"')).toBe(true);
    expect(bash("ask-creator --file /tmp/w/.ask/summary.md")).toBe(true);
    expect(bash('cd /tmp/w && ask-creator "Ready?"')).toBe(true);
    expect(bash('echo hi; /tmp/bin/ask-creator "Ready?"')).toBe(true);
  });

  it("doesn't count a mention of it in text, such as notes a subagent writes", () => {
    expect(bash("cat > notes.md <<'E'\nNo ask-creator; end your turn with the message.\nE")).toBe(false);
    expect(bash("grep -n ask-creator run.log")).toBe(false);
  });
});
