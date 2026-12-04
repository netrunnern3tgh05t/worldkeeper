# Canon schema

Every canon element is one markdown file in its type's folder. Its body is prose; its frontmatter is small.

The schema is defined once, in `src/schema.ts`. The scaffolder generates the Templater templates from it, and `world-check` derives its rules from it.

## Element frontmatter

```yaml
---
name: Greyhaven
type: place
subtype: settlement
status: besieged             # optional: its in-world state
parent: "[[The Fog Isles]]"  # optional: one wikilink
related:                     # optional: a list of wikilinks
  - "[[Lantern Guild]]"
tags: [harbour]              # optional: a tag, or a list of tags
---
```

- `name`, `type` and `subtype` are required.
- `type` must be the type of the folder the file is in. Files in subfolders count too, so `places/Fog Isles/Greyhaven.md` is a `place`.
- `status` is the element's state in the world (for example, active, ruined or dead), not how settled it is. Canon holds only confirmed material.
- Wikilinks must be quoted in YAML. A link resolves the way Obsidian resolves it: by file name, by path from the world root, or by the end of a path (`[[Fog Isles/Greyhaven]]`), case-insensitively, with or without `.md`. `[[Name#Heading]]` and `[[Name|alias]]` are fine.

## Built-in types

| Type | Folder | Subtypes |
| ---- | ------ | -------- |
| `place` | `places/` | `settlement`, `building`, `geography` |
| `faction` | `factions/` | `organization`, `military-unit`, `ethnicity` |
| `character` | `characters/` | `person` |
| `culture` | `cultures/` | `tradition`, `myth`, `profession`, `rank` |
| `history` | `history/` | `conflict`, `event` |
| `story` | `story/` | `hook`, `conflict`, `mystery`, `cataclysm`, `plot` |
| `system` | `systems/` | `spell`, `technology`, `natural-law`, `material` |
| `creature` | `creatures/` | `species` |
| `item` | `items/` | `item` |
| `language` | `language/` | `language` |
| `text` | `texts/` | `artifact` |

`visual/` holds the visual style bible, not elements.

Each subtype's prompt headings are in `src/schema.ts`. They are drafts inspired by World Anvil's templates, not checked against them, and they can change.

## Templates

`world-scaffold` writes one Templater template per subtype to `_templates/<type>-<subtype>.md`. It also points Templater at that folder in `.obsidian/`. Templater itself is a community plugin: install it in Obsidian (Settings → Community plugins) and the setting is already in place.

To add an element by hand, create a note in the type's folder and apply the subtype's template. The template fills in the frontmatter and the prompt headings.

## A world's own types

A world can add element types, or new subtypes for a built-in type, in `_schema/types.yaml`:

```yaml
types:
  # A new type needs its own folder at the world root.
  - type: vehicle
    folder: vehicles
    subtypes:
      - name: ship
        headings: [Crew, Route, History]
  # A built-in type gains a subtype. Leave "folder" out.
  - type: culture
    subtypes:
      - name: ritual
        headings: [Occasion, Rite, Meaning]
```

Type and subtype names are lower-case kebab-case. A new type can't use a folder another type holds, or `visual`, `_templates` or `_schema`. If the file is invalid, `world-check` reports `schema-invalid` and checks only the built-in types.

After editing it, regenerate the templates:

```sh
world-templates [world-dir]
```

That rewrites the templates for every subtype, built-in and the world's own. It removes templates it wrote earlier for subtypes that no longer exist, and keeps any other file in `_templates/`; it tracks what it wrote in `_templates/.generated.json`. It exits 1 and writes nothing if `_schema/types.yaml` is invalid.
