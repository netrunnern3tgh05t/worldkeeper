import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkElements } from "./elements.js";
import { readFrontmatter } from "./frontmatter.js";
import type { Problem, ProblemCode, Report } from "./problems.js";
import { checkRepoSetup } from "./repo-setup.js";
import { checkSettings } from "./settings.js";
import { checkLocked } from "./locked-reference.js";
import { checkVisual, styleBibleOf } from "./visual.js";
import { loadWorldTypes } from "./world-types.js";
import { PURPOSE_FIELDS, PURPOSE_FILE, isAnswered } from "./purpose.js";

export type { Problem, ProblemCode, Report } from "./problems.js";

function purposeProblem(code: ProblemCode, message: string, field?: string): Problem {
  return { code, file: PURPOSE_FILE, ...(field === undefined ? {} : { field }), message };
}

function checkPurpose(worldDir: string): Problem[] {
  const path = join(worldDir, PURPOSE_FILE);
  if (!existsSync(path)) return [purposeProblem("purpose-missing", `${PURPOSE_FILE} does not exist.`)];
  const result = readFrontmatter(readFileSync(path, "utf8"));
  if ("error" in result) return [purposeProblem("purpose-invalid-frontmatter", `${PURPOSE_FILE} ${result.error}.`)];
  const { fields } = result;
  return PURPOSE_FIELDS.filter((field) => !isAnswered(field, fields[field.key])).map((field) =>
    purposeProblem("purpose-missing-field", `${PURPOSE_FILE} is missing "${field.key}": ${field.description}`, field.key),
  );
}

export function checkWorld(worldDir: string): Report {
  const world = loadWorldTypes(worldDir);
  const bible = styleBibleOf(worldDir);
  const problems = [...checkPurpose(worldDir), ...world.problems, ...checkElements(worldDir, world.types), ...checkVisual(worldDir, bible), ...checkLocked(worldDir, bible), ...checkRepoSetup(worldDir), ...checkSettings(worldDir)];
  return { ok: problems.length === 0, problems };
}
