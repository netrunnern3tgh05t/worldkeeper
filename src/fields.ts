import type { FieldKind } from "./schema.js";
import { isFilledString } from "./values.js";
import { wikilinkTarget } from "./vault.js";

interface FieldKindRules {
  /** Whether a (non-empty) value has the right shape. */
  accepts(value: unknown): boolean;
  /** What the value must look like, for problem messages. */
  hint: string;
  /** The value a new template starts with. */
  templateValue: string;
  /** The wikilink targets in a value of the right shape. */
  links(value: unknown): string[];
}

const noLinks = () => [];

/** The rules for each kind of element frontmatter field, shared by world-check and the templates. */
export const FIELD_KINDS: Record<FieldKind, FieldKindRules> = {
  text: { accepts: isFilledString, hint: "text", templateValue: "", links: noLinks },
  wikilink: {
    accepts: (v) => wikilinkTarget(v) !== undefined,
    hint: 'a quoted wikilink such as "[[Name]]"',
    templateValue: "",
    links: (v) => [wikilinkTarget(v)!],
  },
  wikilinks: {
    accepts: (v) => Array.isArray(v) && v.every((item) => wikilinkTarget(item) !== undefined),
    hint: 'a list of quoted wikilinks such as "[[Name]]"',
    templateValue: "[]",
    links: (v) => (v as unknown[]).map((item) => wikilinkTarget(item)!),
  },
  tags: {
    accepts: (v) => isFilledString(v) || (Array.isArray(v) && v.every(isFilledString)),
    hint: "a tag, or a list of tags",
    templateValue: "[]",
    links: noLinks,
  },
};

/** YAML reads an unquoted `[[Name]]` as a list holding a list: a common slip worth naming. */
export function containsUnquotedWikilink(value: unknown): boolean {
  const isUnquoted = (v: unknown) => Array.isArray(v) && v.length === 1 && Array.isArray(v[0]);
  return isUnquoted(value) || (Array.isArray(value) && value.some(isUnquoted));
}
