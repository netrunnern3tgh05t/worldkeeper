import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Document, isMap, parseDocument } from "yaml";
import { containsUnquotedWikilink } from "./fields.js";
import { replaceFrontmatter, splitFrontmatter } from "./frontmatter.js";
import type { Problem, ProblemCode } from "./problems.js";
import { type FieldDef, type TypeDef, elementFields } from "./schema.js";
import { isBlank } from "./values.js";
import { LinkResolver, listFiles, noteName, wikilinkTarget } from "./vault.js";
import { loadWorldTypes } from "./world-types.js";

/**
 * world-check's autofix: repairs element frontmatter where exactly one repair is possible, and
 * leaves everything else for world-check to report. Returns the repairs made.
 */
export function fixWorld(worldDir: string): Problem[] {
  const { types } = loadWorldTypes(worldDir);
  const files = listFiles(worldDir);
  const links = new LinkResolver(files);
  return files.flatMap((file) => {
    const type = types.find((t) => file.startsWith(`${t.folder}/`));
    if (!type || !file.endsWith(".md")) return [];
    const path = join(worldDir, file);
    const markdown = readFileSync(path, "utf8");
    const result = fixElement(file, markdown, type, links);
    if (result.fixed.length) writeFileSync(path, result.markdown);
    return result.fixed;
  });
}

function fixElement(file: string, markdown: string, type: TypeDef, links: LinkResolver): { markdown: string; fixed: Problem[] } {
  const none = { markdown, fixed: [] };
  const { yaml } = splitFrontmatter(markdown);
  if (yaml === undefined || markdown.includes("\r")) return none;
  const doc = parseDocument(yaml);
  if (doc.errors.length || !isMap(doc.contents)) return none;
  const fixed: Problem[] = [];
  const fix = (code: ProblemCode, field: string, what: string) => fixed.push({ code, file, field, message: `${file}: ${what}` });

  if (isBlank(doc.get("name"))) {
    setField(doc, undefined, "name", noteName(file));
    fix("element-missing-field", "name", `filled the missing "name" from the file name.`);
  }
  const typeValue = doc.get("type");
  if (isBlank(typeValue)) {
    setField(doc, "name", "type", type.type);
    fix("element-missing-field", "type", `filled the missing "type" from the ${type.folder}/ folder.`);
  } else if (typeof typeValue === "string" && typeValue !== type.type && typeValue.toLowerCase() === type.type) {
    doc.set("type", type.type);
    fix("element-wrong-type", "type", `changed "type" from "${typeValue}" to "${type.type}".`);
  }
  const subtype = doc.get("subtype");
  const sameSubtype = type.subtypes.filter((s) => typeof subtype === "string" && s.name !== subtype && s.name.toLowerCase() === subtype.toLowerCase());
  if (sameSubtype.length === 1) {
    doc.set("subtype", sameSubtype[0].name);
    fix("element-unknown-subtype", "subtype", `changed "subtype" from "${subtype}" to "${sameSubtype[0].name}".`);
  }

  for (const field of elementFields(type)) {
    const value = doc.get(field.key);
    if (isBlank(value)) continue;
    const repaired = repairValue(field, plain(value), links);
    if (repaired === undefined) continue;
    setField(doc, undefined, field.key, repaired.value);
    fix(repaired.code, field.key, `${repaired.what} in "${field.key}".`);
  }
  return fixed.length ? { markdown: replaceFrontmatter(markdown, doc.toString({ lineWidth: 0 })), fixed } : none;
}

interface Repair {
  value: unknown;
  code: ProblemCode;
  what: string;
}

function repairValue(field: FieldDef, value: unknown, links: LinkResolver): Repair | undefined {
  if (field.kind === "choice") {
    const choice = (field.choices ?? []).find((c) => typeof value === "string" && String(c) !== value && String(c).toLowerCase() === value.toLowerCase());
    return choice === undefined ? undefined : { value: choice, code: "element-invalid-field", what: `fixed the letter case of "${value}"` };
  }
  if (field.kind === "wikilink") {
    const link = repairLink(value, links);
    return link && { value: link.value, code: link.code, what: link.what };
  }
  if (field.kind === "wikilinks") {
    // A single link where a list belongs; `related: [[X]]` unquoted is one link too.
    const single = !Array.isArray(value) || isUnquotedLink(value);
    const list: unknown[] = single ? [value] : value;
    const repairs = list.map((item) => repairLink(item, links));
    const made = repairs.filter((r) => r !== undefined);
    if (single || made.length) {
      const what = [...(single ? ["wrapped the single link in a list"] : []), ...new Set(made.map((r) => r.what))];
      return { value: list.map((item, i) => repairs[i]?.value ?? item), code: made[0]?.code ?? "element-invalid-field", what: what.join("; ") };
    }
  }
  return undefined;
}

const isUnquotedLink = (v: unknown): v is [[string]] => Array.isArray(v) && v.length === 1 && Array.isArray(v[0]) && v[0].length === 1 && typeof v[0][0] === "string";

/** Repair one link value: quote it, link a bare element name, or repoint a near miss at its only match. */
function repairLink(value: unknown, links: LinkResolver): { value: string; code: ProblemCode; what: string } | undefined {
  if (isUnquotedLink(value)) {
    const link = `[[${value[0][0]}]]`;
    const target = wikilinkTarget(link);
    const better = target && !links.resolves(target) ? repairLink(link, links) : undefined;
    return { value: better?.value ?? link, code: "element-invalid-field", what: better ? `quoted the wikilink and ${better.what}` : "quoted the wikilink" };
  }
  if (typeof value !== "string") return undefined;
  const target = wikilinkTarget(value);
  if (target === undefined) {
    // Something link-shaped that isn't a usable link (such as a heading-only [[#...]]) is the creator's to fix.
    if (value.trim().startsWith("[[")) return undefined;
    const only = onlyCandidate(value.trim(), links);
    return only ? { value: `[[${only}]]`, code: "element-invalid-field", what: `linked the name "${value.trim()}" to [[${only}]]` } : undefined;
  }
  if (links.resolves(target)) return undefined;
  const only = onlyCandidate(target, links);
  if (!only) return undefined;
  const inner = value.trim().slice(2, -2);
  return { value: `[[${only}${inner.slice(inner.indexOf(target) + target.length)}]]`, code: "element-unresolved-link", what: `repointed [[${target}]] at [[${only}]]` };
}

function onlyCandidate(name: string, links: LinkResolver): string | undefined {
  const candidates = name ? links.candidates(name) : [];
  return candidates.length === 1 ? noteName(candidates[0]) : undefined;
}


/** A field's value as plain JS (yaml returns nodes for collections). */
const plain = (v: unknown): unknown => (v && typeof v === "object" && "toJSON" in v ? (v as { toJSON(): unknown }).toJSON() : v);

/**
 * Set a field, keeping its place and comments. A field that isn't there yet goes right after
 * `after` (or first), so the familiar order stays.
 */
function setField(doc: Document, after: string | undefined, key: string, value: unknown) {
  const map = doc.contents as { items: { key: unknown; value: unknown }[] };
  const pair = map.items.find((p) => plain(p.key) === key);
  const node = doc.createNode(value);
  if (pair) {
    const old = pair.value as { comment?: string; commentBefore?: string } | null;
    if (old && typeof old === "object") Object.assign(node, { comment: old.comment, commentBefore: old.commentBefore });
    pair.value = node;
    return;
  }
  const index = after === undefined ? 0 : map.items.findIndex((p) => plain(p.key) === after) + 1;
  map.items.splice(index, 0, doc.createPair(key, node) as never);
}
