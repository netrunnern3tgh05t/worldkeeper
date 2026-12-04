import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { MACHINERY_FOLDERS, WORLD_TYPES_FILE } from "./layout.js";
import type { Problem } from "./problems.js";
import { BUILT_IN_TYPES, NON_ELEMENT_CANON_FOLDERS, type SubtypeDef, type TypeDef } from "./schema.js";
import { firstLine } from "./values.js";

const NAME = /^[a-z][a-z0-9-]*$/;
const FOLDER = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function readSubtypes(where: string, value: unknown, errors: string[]): SubtypeDef[] {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${where} needs a non-empty "subtypes" list`);
    return [];
  }
  return value.flatMap((entry, i): SubtypeDef[] => {
    const at = `${where}, subtype ${i + 1}`;
    if (!isRecord(entry) || typeof entry.name !== "string" || !NAME.test(entry.name)) {
      errors.push(`${at} needs a "name" in lower-case kebab-case`);
      return [];
    }
    const headings = entry.headings ?? [];
    if (!Array.isArray(headings) || !headings.every((h) => typeof h === "string" && h.trim() !== "")) {
      errors.push(`${at} ("${entry.name}") has "headings" that aren't a list of text`);
      return [];
    }
    return [{ name: entry.name, headings: headings.map((h: string) => h.trim()) }];
  });
}

/** Merge a world's own type definitions into the built-in ones, collecting every error. */
function mergeWorldTypes(data: unknown, errors: string[]): TypeDef[] {
  const types = BUILT_IN_TYPES.map((t) => ({ ...t, subtypes: [...t.subtypes] }));
  if (!isRecord(data) || !Array.isArray(data.types)) {
    errors.push('it must hold a "types" list');
    return types;
  }
  data.types.forEach((entry, i) => {
    const where = `type ${i + 1}`;
    if (!isRecord(entry) || typeof entry.type !== "string" || !NAME.test(entry.type)) {
      errors.push(`${where} needs a "type" in lower-case kebab-case`);
      return;
    }
    const subtypes = readSubtypes(`${where} ("${entry.type}")`, entry.subtypes, errors);
    const existing = types.find((t) => t.type === entry.type);
    if (existing) {
      if (entry.folder !== undefined && entry.folder !== existing.folder) {
        errors.push(`type "${entry.type}" already lives in ${existing.folder}/; leave "folder" out`);
      }
      for (const subtype of subtypes) {
        if (existing.subtypes.some((s) => s.name === subtype.name)) {
          errors.push(`type "${entry.type}" already has a subtype "${subtype.name}"`);
        } else existing.subtypes.push(subtype);
      }
      return;
    }
    const folder = entry.folder;
    if (typeof folder !== "string" || !FOLDER.test(folder)) {
      errors.push(`new type "${entry.type}" needs a "folder": one folder name at the world root`);
      return;
    }
    const owner = types.find((t) => t.folder === folder);
    if (owner || MACHINERY_FOLDERS.includes(folder) || NON_ELEMENT_CANON_FOLDERS.includes(folder)) {
      errors.push(`new type "${entry.type}" can't use ${folder}/, which ${owner ? `holds type "${owner.type}"` : "is reserved"}`);
      return;
    }
    types.push({ type: entry.type, folder, subtypes });
  });
  return types;
}

/**
 * The world's element types: the built-in ones plus the world's own from _schema/types.yaml.
 * If that file is invalid, its problems are returned and only the built-in types apply.
 */
export function loadWorldTypes(worldDir: string): { types: TypeDef[]; problems: Problem[] } {
  const path = join(worldDir, WORLD_TYPES_FILE);
  if (!existsSync(path)) return { types: [...BUILT_IN_TYPES], problems: [] };
  const errors: string[] = [];
  let types: TypeDef[] = [];
  try {
    types = mergeWorldTypes(parse(readFileSync(path, "utf8")), errors);
  } catch (error) {
    errors.push(`it is not valid YAML: ${firstLine(error)}`);
  }
  if (errors.length === 0) return { types, problems: [] };
  return {
    types: [...BUILT_IN_TYPES],
    problems: errors.map((e) => ({ code: "schema-invalid", file: WORLD_TYPES_FILE, message: `${WORLD_TYPES_FILE}: ${e}.` })),
  };
}
