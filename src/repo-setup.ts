import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Problem } from "./problems.js";

/** Locked reference images and 3D files: tracked with Git LFS so the repo stays fast to clone. */
export const LFS_PATTERNS = ["*.png", "*.jpg", "*.jpeg", "*.webp", "*.glb", "*.gltf", "*.obj", "*.fbx", "*.blend"];

/** What a world repo must never commit, with why. */
export const IGNORE_RULES: readonly { rule: string; why: string }[] = [
  { rule: "visual/iterations/", why: "Iteration scratch files from outside image generators." },
  { rule: ".env", why: "Secrets: anything a creator's own tools keep beside the world." },
];

/** Obsidian's per-device state: ignored, but not required. */
const OPTIONAL_IGNORE_RULES = [".obsidian/workspace.json", ".obsidian/workspace-mobile.json"];

export const gitattributes = () =>
  `# Locked reference images and 3D files live in Git LFS.\n${LFS_PATTERNS.map((p) => `${p} filter=lfs diff=lfs merge=lfs -text`).join("\n")}\n`;

export const gitignore = () =>
  `${IGNORE_RULES.map((r) => `# ${r.why}\n${r.rule}`).join("\n")}\n# Obsidian's per-device state.\n${OPTIONAL_IGNORE_RULES.join("\n")}\n`;

const readLines = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")) : [];

/** `/visual/iterations` and `visual/iterations/` ignore the same thing here. */
const normaliseRule = (rule: string) => rule.replace(/^\//, "").replace(/\/$/, "");

/** Whether the world's .gitignore has the rule (as world-check reads it): works before the world is a git repo. */
export const ignoresRule = (worldDir: string, rule: string) => readLines(join(worldDir, ".gitignore")).map(normaliseRule).includes(normaliseRule(rule));

/** Check that the world tracks images and 3D files with LFS and ignores scratch files and secrets. */
export function checkRepoSetup(worldDir: string): Problem[] {
  const problems: Problem[] = [];

  const attributes = readLines(join(worldDir, ".gitattributes")).map((l) => l.split(/\s+/));
  const untracked = LFS_PATTERNS.filter((p) => !attributes.some(([pattern, ...attrs]) => pattern === p && attrs.includes("filter=lfs")));
  if (untracked.length > 0) {
    problems.push({
      code: "lfs-missing-tracking",
      file: ".gitattributes",
      message: `.gitattributes doesn't track ${untracked.join(", ")} with Git LFS. Add "<pattern> filter=lfs diff=lfs merge=lfs -text" for each.`,
    });
  }

  const missing = IGNORE_RULES.filter((r) => !ignoresRule(worldDir, r.rule)).map((r) => r.rule);
  if (missing.length > 0) {
    problems.push({
      code: "ignore-missing-rule",
      file: ".gitignore",
      message: `.gitignore doesn't ignore ${missing.join(", ")}. Add ${missing.length === 1 ? "it" : "them"}, one per line.`,
    });
  }
  return problems;
}
