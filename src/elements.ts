import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FIELD_KINDS, containsUnquotedWikilink } from "./fields.js";
import { readFrontmatter } from "./frontmatter.js";
import { checkMarkers } from "./markers.js";
import { checkPerspective } from "./perspective.js";
import type { Problem } from "./problems.js";
import { isBlank } from "./values.js";
import { type TypeDef, elementFields } from "./schema.js";
import { LinkResolver, listFiles, noteName } from "./vault.js";


function checkElement(file: string, markdown: string, type: TypeDef, links: LinkResolver): Problem[] {
  const result = readFrontmatter(markdown);
  if ("error" in result) {
    return [{ code: "element-invalid-frontmatter", file, message: `${file}: ${result.error}.` }];
  }
  const { fields } = result;
  const problems: Problem[] = [];
  const problem = (code: Problem["code"], field: string, message: string, extra: Partial<Problem> = {}) =>
    problems.push({ code, file, field, message: `${file}: ${message}`, ...extra });

  const wellShaped = new Set<string>();
  for (const field of elementFields(type)) {
    const value = fields[field.key];
    const kind = FIELD_KINDS[field.kind];
    if (isBlank(value)) {
      if (field.required) problem("element-missing-field", field.key, `missing "${field.key}": ${field.description}`);
    } else if (!kind.accepts(value, field)) {
      const quote = containsUnquotedWikilink(value) ? " Wikilinks must be quoted in YAML." : "";
      problem("element-invalid-field", field.key, `"${field.key}" must be ${kind.hint(field)}.${quote}`);
    } else {
      wellShaped.add(field.key);
      for (const target of kind.links(value)) {
        if (links.resolves(target)) continue;
        const candidates = links.candidates(target);
        const guess = candidates.length ? ` Did you mean ${candidates.map((c) => `[[${noteName(c)}]]`).join(" or ")}?` : "";
        problem("element-unresolved-link", field.key, `"${field.key}" links to [[${target}]], which doesn't exist.${guess}`, candidates.length > 1 ? { candidates } : {});
      }
    }
  }

  if (wellShaped.has("type") && fields.type !== type.type) {
    problem("element-wrong-type", "type", `type is "${fields.type}", but files in ${type.folder}/ must have type "${type.type}".`);
  } else if (wellShaped.has("subtype") && !type.subtypes.some((s) => s.name === fields.subtype)) {
    // Only judged when the type matches: a misfiled element's subtype belongs to another type.
    const known = type.subtypes.map((s) => s.name).join(", ");
    problem("element-unknown-subtype", "subtype", `unknown ${type.type} subtype "${fields.subtype}". Known: ${known}.`);
  }
  return [...problems, ...checkPerspective(file, markdown), ...checkMarkers(file, markdown, fields)];
}

/** Check every element in the world's type folders against the schema. */
export function checkElements(worldDir: string, types: readonly TypeDef[]): Problem[] {
  const files = listFiles(worldDir);
  const links = new LinkResolver(files);
  return files.flatMap((file) => {
    if (!file.endsWith(".md")) return [];
    const type = types.find((t) => file.startsWith(`${t.folder}/`));
    return type ? checkElement(file, readFileSync(join(worldDir, file), "utf8"), type, links) : [];
  });
}
