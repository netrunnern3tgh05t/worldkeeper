import { parse } from "yaml";
import { firstLine } from "./values.js";

const FRONTMATTER = /^﻿?---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

/** Where a markdown file's frontmatter block is: its YAML, and the 0-based index of the first line after it. */
export function splitFrontmatter(markdown: string): { yaml: string | undefined; bodyStart: number } {
  const match = FRONTMATTER.exec(markdown);
  if (!match) return { yaml: undefined, bodyStart: 0 };
  return { yaml: match[1] ?? "", bodyStart: match[0].replace(/\r?\n$/, "").split("\n").length };
}

export type FrontmatterResult = { fields: Record<string, unknown> } | { error: string };

/** Read a markdown file's YAML frontmatter as a key/value mapping, or say why it can't be. */
export function readFrontmatter(markdown: string): FrontmatterResult {
  const { yaml } = splitFrontmatter(markdown);
  if (yaml === undefined) return { error: "must start with a YAML frontmatter block" };
  let data: unknown;
  try {
    data = parse(yaml) ?? {};
  } catch (error) {
    return { error: `frontmatter is not valid YAML: ${firstLine(error)}` };
  }
  if (typeof data !== "object" || Array.isArray(data)) return { error: "frontmatter must be key: value fields" };
  return { fields: data as Record<string, unknown> };
}
