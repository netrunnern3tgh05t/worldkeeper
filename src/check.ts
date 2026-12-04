import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { PURPOSE_FIELDS, PURPOSE_FILE, isAnswered } from "./purpose.js";

/** Every problem code world-check can report. Documented in docs/world-check.md. */
export type ProblemCode = "purpose-missing" | "purpose-invalid-frontmatter" | "purpose-missing-field";

export interface Problem {
  /** Stable identifier of the defect class. */
  code: ProblemCode;
  /** Path relative to the world repo root. */
  file: string;
  /** The field at fault, when the problem is about one field. */
  field?: string;
  /** Human-readable explanation. */
  message: string;
}

export interface Report {
  ok: boolean;
  problems: Problem[];
}

const FRONTMATTER = /^﻿?---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/;

function purposeProblem(code: ProblemCode, message: string, field?: string): Problem {
  return { code, file: PURPOSE_FILE, ...(field === undefined ? {} : { field }), message };
}

/** Parse PURPOSE.md's frontmatter into a mapping, or return the problem that prevents it. */
type FrontmatterResult = { fields: Record<string, unknown> } | { problem: Problem };

function readPurposeFrontmatter(path: string): FrontmatterResult {
  const match = FRONTMATTER.exec(readFileSync(path, "utf8"));
  if (!match) {
    return { problem: purposeProblem("purpose-invalid-frontmatter", `${PURPOSE_FILE} must start with a YAML frontmatter block.`) };
  }
  let data: unknown;
  try {
    data = parse(match[1] ?? "") ?? {};
  } catch (error) {
    const reason = (error as Error).message.split("\n")[0];
    return { problem: purposeProblem("purpose-invalid-frontmatter", `${PURPOSE_FILE} frontmatter is not valid YAML: ${reason}`) };
  }
  if (typeof data !== "object" || Array.isArray(data)) {
    return { problem: purposeProblem("purpose-invalid-frontmatter", `${PURPOSE_FILE} frontmatter must be key: value fields.`) };
  }
  return { fields: data as Record<string, unknown> };
}

function checkPurpose(worldDir: string): Problem[] {
  const path = join(worldDir, PURPOSE_FILE);
  if (!existsSync(path)) return [purposeProblem("purpose-missing", `${PURPOSE_FILE} does not exist.`)];
  const result = readPurposeFrontmatter(path);
  if ("problem" in result) return [result.problem];
  const { fields } = result;
  return PURPOSE_FIELDS.filter((field) => !isAnswered(field, fields[field.key])).map((field) =>
    purposeProblem("purpose-missing-field", `${PURPOSE_FILE} is missing "${field.key}": ${field.description}`, field.key),
  );
}

export function checkWorld(worldDir: string): Report {
  const problems = checkPurpose(worldDir);
  return { ok: problems.length === 0, problems };
}
