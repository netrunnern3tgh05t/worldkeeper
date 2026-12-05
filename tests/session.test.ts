import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, worldWith } from "./helpers.js";

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};

function gitWorld() {
  const world = worldWith();
  const git = (...args: string[]) => execFileSync("git", ["-C", world, ...args], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "canon");
  return world;
}

describe("world-session-start", () => {
  it("starts the session log for the creator's today, stamped (no GitHub: no open conflicts)", () => {
    const world = worldWith();
    const result = run("world-session-start", [world, "--json"]);
    expect(result.status).toBe(0);
    const { path } = JSON.parse(result.stdout);
    expect(path).toBe(`sessions/${today()}.md`);
    const log = readFileSync(join(world, path), "utf8");
    expect(log).toContain(`# Session ${today()}`);
    expect(log).toContain("<!-- world-tool:session-started conflicts=none -->");
    expect(log).toMatch(/## Agenda[\s\S]*## Log[\s\S]*## Draft changes/);
  });

  it("numbers a second session on the same day", () => {
    const world = worldWith();
    run("world-session-start", [world]);
    const second = JSON.parse(run("world-session-start", [world, "--json"]).stdout);
    expect(second.path).toBe(`sessions/${today()}-2.md`);
    expect(existsSync(join(world, `sessions/${today()}.md`))).toBe(true);
  });

  it("keeps sessions/ out of the world's types", () => {
    const world = worldWith();
    mkdirSync(join(world, "_schema"), { recursive: true });
    writeFileSync(join(world, "_schema", "types.yaml"), "types:\n  - type: log\n    folder: sessions\n    subtypes:\n      - name: day\n        headings: [Log]\n");
    const result = run("world-check", [world]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("reserved");
  });

  it("is a usage error on a folder that doesn't exist", () => {
    expect(run("world-session-start", ["/no/such/world"]).status).toBe(2);
  });
});

describe("world-commit --session", () => {
  const codes = (stdout: string) => (JSON.parse(stdout).problems as { code: string }[]).map((p) => p.code);

  it("refuses a session log that doesn't exist, or wasn't started by world-session-start", () => {
    const world = gitWorld();
    expect(codes(run("world-commit", [world, "--session", "sessions/none.md", "--json"]).stdout)).toEqual(["commit-session-invalid"]);
    mkdirSync(join(world, "sessions"));
    writeFileSync(join(world, "sessions", "hand.md"), "# Session\n");
    expect(codes(run("world-commit", [world, "--session", "sessions/hand.md", "--json"]).stdout)).toEqual(["commit-session-invalid"]);
    expect(codes(run("world-commit", [world, "--session", "../outside.md", "--json"]).stdout)).toEqual(["commit-session-invalid"]);
    // A real log, but outside sessions/ (or nested in it), isn't one either.
    const { path } = JSON.parse(run("world-session-start", [world, "--json"]).stdout);
    mkdirSync(join(world, "sessions", "old"));
    copyFileSync(join(world, path), join(world, "log.md"));
    copyFileSync(join(world, path), join(world, "sessions", "old", "log.md"));
    for (const p of ["log.md", "sessions/old/log.md"]) expect(codes(run("world-commit", [world, "--session", p, "--json"]).stdout)).toEqual(["commit-session-invalid"]);
  });

  it("gets as far as GitHub with a valid log", () => {
    const world = gitWorld();
    const { path } = JSON.parse(run("world-session-start", [world, "--json"]).stdout);
    const result = run("world-commit", [world, "--session", path, "--issues", "1"]);
    expect(result.stderr).toContain("Run world-publish first");
    expect(result.status).toBe(2);
  });
});

describe("world-agenda", () => {
  it("needs a published world", () => {
    const result = run("world-agenda", [worldWith()]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Run world-publish first");
  });
});
