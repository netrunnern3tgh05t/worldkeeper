/**
 * The canon schema: element types, their folders and subtypes, the prompt headings
 * of each subtype, and the element frontmatter fields. The scaffolder generates
 * Templater templates from it and world-check derives its rules from it.
 *
 * The built-in types live here. A world adds its own types, or subtypes for a
 * built-in type, in `_schema/types.yaml` (see reference/canon.md).
 */

export interface SubtypeDef {
  name: string;
  /** H2 prompt headings for the subtype's template. */
  headings: string[];
}

export interface TypeDef {
  /** The value of the `type` frontmatter field. */
  type: string;
  /** The canon folder holding this type's elements. */
  folder: string;
  subtypes: SubtypeDef[];
  /** Frontmatter fields only this type has, on top of ELEMENT_FIELDS. */
  fields?: FieldDef[];
}

/** How a frontmatter field's value must be shaped. See FIELD_KINDS in elements.ts. */
export type FieldKind = "text" | "wikilink" | "wikilinks" | "tags" | "choice";

export interface FieldDef {
  key: string;
  kind: FieldKind;
  required: boolean;
  /** What the field holds, for templates and docs. */
  description: string;
  /** For a "choice" field: the values allowed. YAML reads true and false as booleans. */
  choices?: readonly (string | boolean)[];
}

/**
 * Element frontmatter, in the order it is written. Beyond its kind, `type` must match
 * the element's folder and `subtype` must be one of that type's subtypes.
 */
export const ELEMENT_FIELDS: readonly FieldDef[] = [
  { key: "name", kind: "text", required: true, description: "The element's name." },
  { key: "type", kind: "text", required: true, description: "The element type; must match its folder." },
  { key: "subtype", kind: "text", required: true, description: "One of the type's subtypes." },
  { key: "status", kind: "text", required: false, description: "Its in-world state, such as active, ruined or dead." },
  { key: "parent", kind: "wikilink", required: false, description: "The element it belongs to, as a wikilink." },
  { key: "related", kind: "wikilinks", required: false, description: "Other related elements, as wikilinks." },
  { key: "tags", kind: "tags", required: false, description: "Free tags: one, or a list." },
];

/** Every frontmatter field of an element of `type`: the shared fields, with the type's own after `subtype`. */
export function elementFields(type: TypeDef): FieldDef[] {
  const afterSubtype = ELEMENT_FIELDS.findIndex((f) => f.key === "subtype") + 1;
  return [...ELEMENT_FIELDS.slice(0, afterSubtype), ...(type.fields ?? []), ...ELEMENT_FIELDS.slice(afterSubtype)];
}

/** Canon folders that hold no elements: visual/ holds the visual style bible. */
export const NON_ELEMENT_CANON_FOLDERS: readonly string[] = ["visual"];

const sub = (name: string, headings: string[]): SubtypeDef => ({ name, headings });

export const BUILT_IN_TYPES: readonly TypeDef[] = [
  {
    type: "place",
    folder: "places",
    subtypes: [
      sub("settlement", ["Overview", "Geography", "Population", "Government", "Defences", "Industry and Trade", "History", "Points of Interest"]),
      sub("building", ["Purpose", "Architecture", "Layout", "Occupants", "History"]),
      sub("geography", ["Overview", "Climate", "Terrain", "Flora and Fauna", "Natural Resources", "Settlements", "History"]),
    ],
  },
  {
    type: "faction",
    folder: "factions",
    subtypes: [
      sub("organization", ["Purpose", "Structure", "Leadership", "Membership", "Assets", "Relations", "History"]),
      sub("military-unit", ["Mission", "Command Structure", "Equipment", "Training", "Tactics", "Notable Engagements", "History"]),
      sub("ethnicity", ["Origins", "Appearance", "Language", "Customs", "Homelands", "Relations", "History"]),
    ],
  },
  {
    type: "character",
    folder: "characters",
    subtypes: [sub("person", ["Appearance", "Personality", "Motivations", "Relationships", "Abilities", "Background"])],
  },
  {
    type: "culture",
    folder: "cultures",
    subtypes: [
      sub("tradition", ["Origins", "Practice", "Participants", "Significance", "Variations"]),
      sub("myth", ["The Telling", "Origins", "Meaning", "Influence", "Variations"]),
      sub("profession", ["Duties", "Training", "Tools", "Social Standing", "Organisations"]),
      sub("rank", ["Role", "Requirements", "Privileges", "Duties", "Insignia", "Holders"]),
    ],
  },
  {
    type: "history",
    folder: "history",
    subtypes: [
      sub("conflict", ["Causes", "Belligerents", "Course", "Outcome", "Aftermath"]),
      sub("event", ["Background", "What Happened", "Participants", "Consequences", "Remembrance"]),
    ],
  },
  {
    type: "story",
    folder: "story",
    subtypes: [
      sub("hook", ["Premise", "Stakes", "Who Is Involved", "Where It Starts", "Open Directions"]),
      sub("conflict", ["Sides", "Cause", "Stakes", "Current State", "Possible Outcomes"]),
      sub("mystery", ["The Question", "What People Believe", "Clues", "Who Knows", "Stakes"]),
      sub("cataclysm", ["What Happened", "Cause", "Immediate Effects", "Lasting Changes", "Survivors"]),
      sub("plot", ["Premise", "Key Players", "Beats", "Stakes", "Resolution"]),
    ],
  },
  {
    type: "system",
    folder: "systems",
    subtypes: [
      sub("spell", ["Effect", "Casting", "Cost and Limits", "Origin", "Who Uses It"]),
      sub("technology", ["Function", "How It Works", "Materials", "Availability", "Social Impact", "History"]),
      sub("natural-law", ["The Law", "How It Shows", "Exceptions", "Understanding", "Consequences"]),
      sub("material", ["Appearance", "Properties", "Sources", "Uses", "Value and Rarity"]),
    ],
  },
  {
    type: "creature",
    folder: "creatures",
    subtypes: [sub("species", ["Appearance", "Habitat", "Behaviour", "Diet", "Life Cycle", "Abilities", "Relations with People"])],
  },
  {
    type: "item",
    folder: "items",
    subtypes: [sub("item", ["Appearance", "Function", "Origin", "Current Location", "Significance"])],
  },
  {
    type: "language",
    folder: "language",
    subtypes: [sub("language", ["Speakers", "Sound and Script", "Grammar Notes", "Common Words and Phrases", "Dialects", "History"])],
  },
  {
    type: "text",
    folder: "texts",
    subtypes: [sub("artifact", ["The Text", "Context", "Circulation"])],
    fields: [
      { key: "narrator", kind: "text", required: true, description: "Who tells or wrote the text, in the world." },
      {
        key: "reliability",
        kind: "choice",
        choices: [true, "partial", false],
        required: true,
        description: "How true it is: true, partial or false.",
      },
      { key: "truth", kind: "wikilink", required: true, description: "The element whose secret holds the truth, as a wikilink." },
    ],
  },
];
