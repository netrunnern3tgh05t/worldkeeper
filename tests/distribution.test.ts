import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { llmsTxt, rawBase } from "../src/llms.js";
import { repoRoot } from "./helpers.js";

const skills = readdirSync(join(repoRoot, "skills")).filter((s) => existsSync(join(repoRoot, "skills", s, "SKILL.md")));
const docs = [...skills.flatMap((s) => readdirSync(join(repoRoot, "skills", s)).map((f) => `skills/${s}/${f}`)), ...readdirSync(join(repoRoot, "agents")).map((f) => `agents/${f}`)].filter((f) => f.endsWith(".md"));

describe("public distribution: the tool read from its raw GitHub URLs", () => {
  it("llms.txt is generated from the skills and roles, and committed as generated (npm run llms)", () => {
    expect(readFileSync(join(repoRoot, "llms.txt"), "utf8")).toBe(llmsTxt(repoRoot));
  });

  it("llms.txt lists every skill with its raw URL and its one-line purpose", () => {
    const text = llmsTxt(repoRoot);
    expect(rawBase(repoRoot)).toBe("https://raw.githubusercontent.com/netrunnern3tgh05t/worldbuilding-tool/main/");
    for (const skill of skills) expect(text).toMatch(new RegExp(`^- \\[${skill}\\]\\(${rawBase(repoRoot)}skills/${skill}/SKILL\\.md\\): \\S`, "m"));
    expect(text).toContain(`(${rawBase(repoRoot)}agents/retro.md)`);
  });

  it("every repo path a skill or role names exists, so its raw URL resolves", () => {
    const missing = docs.flatMap((doc) =>
      [...readFileSync(join(repoRoot, doc), "utf8").matchAll(/`((?:skills|agents|reference|docs)\/[\w./-]*[\w-])`/g)].map((m) => m[1]).filter((path) => !existsSync(join(repoRoot, path))).map((path) => `${doc}: ${path}`),
    );
    expect(missing).toEqual([]);
  });
});
