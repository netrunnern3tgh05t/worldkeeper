import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";
import { repoRoot, tempDir } from "./helpers.js";

it("runs world-scaffold and world-check through npx from the packed package", () => {
  const dir = tempDir();
  const out = execFileSync("npm", ["pack", "--silent", "--ignore-scripts", "--pack-destination", dir], { cwd: repoRoot, encoding: "utf8" });
  const tarball = join(dir, out.trim().split("\n").pop()!);
  const npx = (args: string[]) =>
    spawnSync("npx", ["--yes", "--package", tarball, ...args], { cwd: dir, encoding: "utf8" });

  expect(npx(["world-scaffold", "w"]).status).toBe(0);
  const check = npx(["world-check", "w", "--json"]);
  expect(check.status).toBe(1);
  expect(JSON.parse(check.stdout).problems).toHaveLength(7);
}, 60_000);
