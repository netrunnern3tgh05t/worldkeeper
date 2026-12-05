import { isFilledString } from "./values.js";

/**
 * The PURPOSE.md schema. One definition shared by the scaffolder (which writes
 * the stub) and world-check (which validates it).
 */
export interface PurposeField {
  /** Frontmatter key. */
  key: string;
  /** What the creator is asked for. */
  description: string;
  /** Whether the answer is a list. */
  list?: boolean;
  /** Whether an explicit empty list counts as answered. */
  emptyListAllowed?: boolean;
}

export const PURPOSE_FILE = "PURPOSE.md";

export const PURPOSE_FIELDS: readonly PurposeField[] = [
  { key: "primary_medium", description: "The one medium the world is built for first (game, novel, TTRPG...)." },
  {
    key: "secondary_media",
    description: "Other media the world should serve. Write [] if there are none.",
    list: true,
    emptyListAllowed: true,
  },
  { key: "audience", description: "Who the world's content is for." },
  { key: "rating", description: "Content rating (for example: all ages, teen, mature)." },
  { key: "touchstones", description: "Tone and genre touchstones: inspiration, never copied.", list: true },
  { key: "scope", description: "How big the world is: a city, a continent, a cosmos..." },
  { key: "gap_priority_rule", description: "Which gaps get asked first. Default: gaps blocking the primary medium." },
];

/** A field is answered by a non-blank string, or a list of non-blank strings. */
export function isAnswered(field: PurposeField, value: unknown): boolean {
  if (Array.isArray(value)) {
    if (value.length === 0) return field.emptyListAllowed === true;
    return value.every(isFilledString);
  }
  return isFilledString(value);
}
