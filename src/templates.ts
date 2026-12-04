import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIELD_KINDS } from "./fields.js";
import { TEMPLATES_FOLDER } from "./layout.js";
import { ELEMENT_FIELDS, type SubtypeDef, type TypeDef } from "./schema.js";

/** Templater fills this in with the new note's title. Obsidian note titles can't contain quotes. */
const TITLE = "<% tp.file.title %>";

/** Lists the templates world-templates wrote, so it can remove them when their subtype goes. */
const MANIFEST = ".generated.json";

const templateFileName = (type: TypeDef, subtype: SubtypeDef) => `${type.type}-${subtype.name}.md`;

/** The Templater template for one subtype: the element frontmatter, the title and the subtype's prompt headings. */
export function renderTemplate(type: TypeDef, subtype: SubtypeDef): string {
  const preset: Record<string, string> = { name: `"${TITLE}"`, type: type.type, subtype: subtype.name };
  const frontmatter = ELEMENT_FIELDS.map((field) =>
    `${field.key}: ${preset[field.key] ?? FIELD_KINDS[field.kind].templateValue}`.trimEnd(),
  );
  const headings = subtype.headings.map((h) => `## ${h}\n`).join("\n");
  return `---\n${frontmatter.join("\n")}\n---\n\n# ${TITLE}\n\n${headings}`;
}

function readManifest(dir: string): string[] {
  try {
    const files: unknown = JSON.parse(readFileSync(join(dir, MANIFEST), "utf8"));
    return Array.isArray(files) ? files.filter((f): f is string => typeof f === "string" && !f.includes("/")) : [];
  } catch {
    return [];
  }
}

/**
 * Write one template per subtype into _templates, and remove templates this
 * function wrote earlier for subtypes that no longer exist. Other files are kept.
 */
export function writeTemplates(worldDir: string, types: readonly TypeDef[]): string[] {
  const dir = join(worldDir, TEMPLATES_FOLDER);
  mkdirSync(dir, { recursive: true });
  const written = types.flatMap((type) =>
    type.subtypes.map((subtype) => {
      const file = templateFileName(type, subtype);
      writeFileSync(join(dir, file), renderTemplate(type, subtype));
      return file;
    }),
  );
  for (const stale of readManifest(dir).filter((f) => !written.includes(f))) {
    if (existsSync(join(dir, stale))) rmSync(join(dir, stale));
  }
  writeFileSync(join(dir, MANIFEST), JSON.stringify(written, null, 2) + "\n");
  return written.map((f) => `${TEMPLATES_FOLDER}/${f}`);
}
