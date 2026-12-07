# Canon conventions

The shared reference for everything written into a world's canon. Skills, agent roles and creators all follow it, and `world-check` enforces it (problem codes in [docs/world-check.md](../docs/world-check.md)).

Every canon element is one markdown file in its type's folder. Its frontmatter is small; its body is prose, written from inside the world.

The schema is defined once, in `src/schema.ts`. The scaffolder generates the Templater templates from it, and `world-check` derives its rules from it.

## World files

- `PURPOSE.md`: what the world is for. Its frontmatter fields are listed in `docs/world-check.md`.
- `world.yaml`: the tool's settings for the world. `generation: live` means the tool calls an image generator, the one `image_generator` names (`antigravity`, the default, or `codex`: the CLI the creator is logged into, with no API key); `generation: manual` (the default) means the creator runs prompts by hand.
- `AGENTS.md`: the rules for agents that make content from the world, written by `world-agents`. Don't edit it by hand.

## Only confirmed material

Canon holds only what the creator has confirmed. Anything inferred, assumed or still open stays out of canon entirely: it lives in the text of a gap ticket ("I assumed X, confirm?"), never in an element, not even in a comment.

`world-check` reports these markers anywhere in an element, frontmatter and comments included:

- a marker word alone in brackets or parentheses, or followed by a colon: `[inferred]`, `(unconfirmed)`, `[speculation: ...]`, or a `> [!inferred]` callout;
- a marker word as a hashtag: `#assumption`;
- `TBD`, `TODO` or `FIXME` in capitals;
- a marker word as the `status`, or as a tag: `status: unconfirmed`, `tags: [inferred]`.

The marker words are inferred, inference, unconfirmed, unverified, assumed, assumption, speculative, speculation, guess, guessed, placeholder, tbd and todo. The same words in prose and names are fine: "the priests assumed the fog was a punishment", "(assumed dead)", `name: Assumption`.

## The body: in-world, with secrets

Write the body from inside the world: what its people believe, say and record. That is the voice downstream writers need.

The truth goes in secret callouts, each tagged with who may know it:

```markdown
> [!secret] audience: gm
> The fog is the treaty. Each signatory gave up a memory to summon it.

> [!secret]- audience: players, reader-after-chapter-3
> The treaty has a second, hidden page.
```

- Audiences: `gm`, `players`, and `reader-after-<point>`, where `<point>` is a kebab-case marker such as `chapter-3`. List several with commas. Case doesn't matter.
- The header must be the first line of its blockquote: `> [!secret] audience: ...`. It may be foldable (`[!secret]-` or `[!secret]+`), indented, in a list item, or nested inside another callout (`> > [!secret] ...`).
- A secret callout must hold some truth on the lines below its header.
- `[!secret]` anywhere else, including partway down another blockquote, is reported as malformed: Obsidian would show it as plain text, and the truth would read as in-world belief.
- Secrets inside `%% comments %%` and fenced code blocks are ignored.

Downstream agents read secrets only when their audience allows it.

## Sparks

Every element ends with a sparks callout of about five questions. They are optional inspiration for the creator, not tickets:

```markdown
> [!sparks]
> - Who profits from the harbour lights?
> - What do children sing about the fog?
```

The sparks callout must be the last thing in the element. When the creator answers a spark, the answer goes into canon and the spark is replaced with a new question. A spark becomes a gap ticket only when the world's purpose comes to depend on it.

## Texts

Elements in `texts/` are in-world artifacts: myths, gossip, sermons, letters. On top of the usual frontmatter they need:

```yaml
narrator: a Greyhaven fishwife      # who tells or wrote it, in the world
reliability: partial                # true, partial or false
truth: "[[The Broken Treaty]]"      # the element whose secret holds the truth
```

`world-check` requires the `truth` link to resolve, but doesn't yet check that its target holds a secret.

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

Each subtype's prompt headings are in the world's templates, `_templates/<type>-<subtype>.md` (from `src/schema.ts`). They are drafts inspired by World Anvil's templates, not checked against them, and they can change.

## Templates

Each template holds the frontmatter, the subtype's prompt headings, a sparks callout, and an example secret callout inside an Obsidian `%% comment %%`, so a new note never holds a fake secret. `world-check` ignores what is inside comments, except for the unconfirmed-material markers.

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

Type and subtype names are lower-case kebab-case. A new type can't use a folder another type holds, or `visual`, `_templates`, `_schema` or `sessions`. If the file is invalid, `world-check` reports `schema-invalid` and checks only the built-in types.

After editing it, regenerate the templates:

```sh
world-templates [world-dir]
```

That rewrites the templates for every subtype, built-in and the world's own. It removes templates it wrote earlier for subtypes that no longer exist, and keeps any other file in `_templates/`; it tracks what it wrote in `_templates/.generated.json`. It exits 1 and writes nothing if `_schema/types.yaml` is invalid.
