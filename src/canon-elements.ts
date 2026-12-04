import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readFrontmatter } from "./frontmatter.js";
import { listFiles } from "./vault.js";
import { loadWorldTypes } from "./world-types.js";

export interface CanonElement {
  /** Path relative to the world root. */
  file: string;
  /** Its frontmatter, or undefined when the frontmatter can't be read. */
  fields: Record<string, unknown> | undefined;
}

/** Every canon element: each markdown file in a type's folder. */
export function canonElements(worldDir: string): CanonElement[] {
  const { types } = loadWorldTypes(worldDir);
  return listFiles(worldDir)
    .filter((file) => file.endsWith(".md") && types.some((t) => file.startsWith(`${t.folder}/`)))
    .map((file) => {
      const result = readFrontmatter(readFileSync(join(worldDir, file), "utf8"));
      return { file, fields: "fields" in result ? result.fields : undefined };
    });
}
