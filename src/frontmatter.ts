import { parse } from "yaml";
import { firstLine } from "./values.js";

const FRONTMATTER = /^﻿?---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/;

export type FrontmatterResult = { fields: Record<string, unknown> } | { error: string };

/** Read a markdown file's YAML frontmatter as a key/value mapping, or say why it can't be. */
export function readFrontmatter(markdown: string): FrontmatterResult {
  const match = FRONTMATTER.exec(markdown);
  if (!match) return { error: "must start with a YAML frontmatter block" };
  let data: unknown;
  try {
    data = parse(match[1] ?? "") ?? {};
  } catch (error) {
    return { error: `frontmatter is not valid YAML: ${firstLine(error)}` };
  }
  if (typeof data !== "object" || Array.isArray(data)) return { error: "frontmatter must be key: value fields" };
  return { fields: data as Record<string, unknown> };
}
