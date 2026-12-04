import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { MACHINERY_FOLDERS } from "./layout.js";

/** Every file under `dir`, as `/`-separated paths relative to `root`, skipping dot-files and dot-folders like .git. */
export function listFiles(root: string, dir = root): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(root, path));
    else if (entry.isFile()) files.push(relative(root, path).split(sep).join("/"));
  }
  return files.sort();
}

const WIKILINK = /^\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/;

/** The link target of a `[[target#heading|alias]]` wikilink, or undefined if the value isn't one. */
export function wikilinkTarget(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const target = WIKILINK.exec(value.trim())?.[1].trim();
  return target ? target : undefined;
}

/**
 * Resolves wikilink targets the way Obsidian does: by file name, by full path from
 * the vault root, or by the end of a path ("Fog Isles/Greyhaven"), case-insensitively,
 * with or without the .md extension.
 */
export class LinkResolver {
  private readonly paths: string[] = [];

  constructor(vaultFiles: string[]) {
    for (const file of vaultFiles) {
      if (MACHINERY_FOLDERS.some((f) => file.startsWith(`${f}/`))) continue;
      const path = file.toLowerCase();
      this.paths.push(path);
      if (path.endsWith(".md")) this.paths.push(path.slice(0, -3));
    }
  }

  resolves(target: string): boolean {
    const wanted = target.toLowerCase().replace(/^\/+/, "");
    return this.paths.some((p) => p === wanted || p.endsWith(`/${wanted}`));
  }
}
