# world-check

`world-check` validates a world repo. Agents, the continuity reviewer and the tests all use it as the one definition of "valid".

```sh
world-check [world-dir] [--fix] [--json]
```

The README says how to install the commands.

`world-dir` defaults to the current directory.

## Exit codes

| Code | Meaning |
| ---- | ------- |
| 0 | No problems found. |
| 1 | Problems found. |
| 2 | Usage error: an unknown option, too many arguments, or `world-dir` is not a directory. Nothing was checked; the reason is on stderr. |

## Machine-readable output (`--json`)

With `--json`, stdout holds exactly one JSON object:

```json
{
  "ok": false,
  "problems": [
    {
      "code": "purpose-missing-field",
      "file": "PURPOSE.md",
      "field": "scope",
      "message": "PURPOSE.md is missing \"scope\": How big the world is: a city, a continent, a cosmos..."
    }
  ]
}
```

- `ok`: `true` exactly when `problems` is empty.
- `problems[].code`: a stable identifier of the defect class. Branch on this, not on `message`.
- `problems[].file`: the path relative to the world repo root, with `/` separators.
- `problems[].field`: the field at fault, present only when the problem is about one field.
- `problems[].line`: the 1-based line in `file`, present only when the problem is at one line.
- `problems[].message`: a human-readable explanation. Its wording may change between releases.
- `problems[].candidates`: for `element-unresolved-link` only, when more than one file could be the one meant: their paths. With exactly one, the message names it and `--fix` repoints the link.
- `fixed`: present only with `--fix`: the repairs made before checking, in the same shape as `problems`.

New codes and new optional keys may be added in later releases. Consumers should ignore what they don't recognise.

Without `--json`, stdout holds a readable summary of the same problems.

## Problem codes

| Code | Meaning |
| ---- | ------- |
| `purpose-missing` | The world has no `PURPOSE.md`. |
| `purpose-invalid-frontmatter` | `PURPOSE.md` doesn't start with a YAML frontmatter block of `key: value` fields. |
| `purpose-missing-field` | A required PURPOSE field is absent or empty. `field` names it. |
| `schema-invalid` | `_schema/types.yaml` is invalid. Only the built-in types are checked. |
| `element-invalid-frontmatter` | A canon element doesn't start with a YAML frontmatter block of `key: value` fields. |
| `element-missing-field` | A required element field (`name`, `type`, `subtype`) is absent or empty. |
| `element-invalid-field` | A field has the wrong shape, for example a `parent` that isn't a wikilink. |
| `element-wrong-type` | `type` doesn't match the folder the element is in. |
| `element-unknown-subtype` | `subtype` isn't one of the type's subtypes. |
| `element-unresolved-link` | `parent` or a `related` link points at a file that doesn't exist. `field` names which. |
| `secret-malformed` | A secret callout can't be read, is empty, or `[!secret]` appears outside a callout header. `line` gives the line. |
| `secret-missing-audience` | A secret callout has no `audience:`. |
| `secret-unknown-audience` | A secret's audience isn't `gm`, `players` or `reader-after-<point>`. |
| `sparks-missing` | An element has no `> [!sparks]` callout. |
| `sparks-not-last` | Something follows an element's sparks callout. |
| `inferred-marker` | A line marks material as inferred or unconfirmed. `line` gives the line. |
| `lfs-missing-tracking` | `.gitattributes` doesn't track image or 3D file types with Git LFS. See [github.md](github.md). |
| `ignore-missing-rule` | `.gitignore` doesn't ignore `visual/iterations/` or `.env`. |
| `settings-missing` | The world has no `world.yaml`. |
| `settings-invalid` | `world.yaml` isn't valid YAML, its `generation` isn't `live` or `manual`, or its `image_generator` isn't `antigravity`, `codex` or `google`. |
| `visual-missing-section` | `visual/Style Bible.md` has no `## Global`, `## Shape Language`, `## Materials` or `## Form: Concept Art` (in `field`). Checked only when the bible exists. |
| `visual-unknown-section` | A `##` section of the style bible isn't one of Global, Region: &lt;name&gt;, Shape Language, Materials, Form: &lt;name&gt;. |
| `visual-duplicate-section` | A style bible section, or a material, appears twice; names that differ only in case or punctuation count as the same. |
| `visual-missing-prompt` | `## Global`, a region or a form has no `> [!prompt]` block, or an empty one. |
| `visual-extra-prompt` | A layer or form has more than one prompt block. |
| `visual-shape-missing` | The shape language lacks `Proportions`, `Silhouettes`, `Edges` or `Dimensions` (in `field`). |
| `visual-material-invalid` | `## Materials` names no material, or a material lacks a base color, or its roughness or metallic doesn't start with a number from 0 to 1 (`field`: `<material>: <label>`). |
| `visual-unexpected-file` | A file in `visual/` other than the style bible, `visual/references/` (locked references) and `visual/iterations/`. |
| `reference-missing-image` | A note in `references/` has no image of its own name beside it (`harbour.md` needs `harbour.png`, `.jpg` or `.webp`). |
| `reference-invalid-note` | A reference note lists nothing under `## Liked`. |
| `reference-unresolved-link` | A `## Liked` item doesn't end with a link to a style bible section or material (or isn't the lone `nothing`). |
| `locked-missing-image` | A locked reference note in `visual/references/` has no image of its own name beside it. |
| `locked-missing-note` | A locked image in `visual/references/` has no note beside it. |
| `locked-invalid-note` | A locked note lacks its `subject` or `form`, or doesn't have exactly one `> [!prompt]` block (in `field`). |
| `locked-unknown-name` | A locked note's `form` or `region` (in `field`) isn't in the style bible. |
| `locked-derived-without-concept-art` | A locked derived form (any form but Concept Art) has no `from`, or its `from` isn't a locked Concept Art piece. |

Missing `narrator`, `reliability` or `truth` on a text is reported as `element-missing-field`.

The rules are described in [reference/canon.md](../reference/canon.md); the style bible's and the reference notes' in [reference/visual.md](../reference/visual.md).

## Gap candidates (`gaps`)

```sh
world-check gaps [world-dir] [--json]
```

Lists the places canon leaves open, each with the reason it might need a gap issue. Which become issues is a judgement, made by the rules in [reference/gaps.md](../reference/gaps.md). It exits 0 (2 on a usage error), and warns on stderr when the folder has no `PURPOSE.md`. For a world folder named `gaps`, write `./gaps`.

With `--json`, stdout holds `{ "candidates": [...] }`, for example:

```json
{
  "id": "places/Greyhaven.md#Defences",
  "reason": "hook-dependency",
  "file": "places/Greyhaven.md",
  "heading": "Defences",
  "line": 20,
  "hooks": ["story/The Broken Treaty.md"],
  "referenced_by": ["story/The Broken Treaty.md"]
}
```

- `id`: stable across runs while the file, heading or question stays the same: `<file>#<heading>` (a heading repeated in one file gets ` (2)`, ` (3)`...), `<file>#spark:<question>`, or `link:<name>` (the missing note's name, lower-cased). Gap issues carry it, so a candidate is never ticketed twice.
- `reason`:
  - `empty-heading`: a `##` (or deeper) heading in an element with nothing under it. Blank lines, comments (`%% %%`, `<!-- -->`), code blocks, thematic breaks and the sparks callout aren't something; text, a secret callout or a filled sub-heading are. A section ends at the next heading of its level or higher, `#` included.
  - `hook-dependency`: an empty heading a story motivator (hook, conflict, mystery, cataclysm) depends on: one of its own, or one it links to (`[[Greyhaven#Defences]]`). A plain link to an element doesn't make all its headings dependencies. `hooks` names the motivators.
  - `dangling-link`: a wikilink (body or frontmatter) to a note that doesn't exist, one candidate per missing note, with `target` and no `file`. Links in inline code and `![[embeds]]` don't count. `hooks` names the motivators that make the link.
  - `spark`: a question in an element's sparks callout, with `question`. Its `hooks` and `referenced_by` are always empty: whether something depends on a spark is a judgement.
- `referenced_by`: the other elements that link to this heading specifically (`[[Greyhaven#History]]`), or to the missing note. A plain link to the element doesn't count, or every heading of a linked element would be a candidate.

Candidates come file by file in line order (headings and sparks), then the dangling links by name.

## Autofix (`--fix`)

`--fix` first repairs element frontmatter where exactly one repair is possible, then checks as usual. The repairs:

- Quote an unquoted wikilink (`parent: [[Greyhaven]]`).
- Link a bare element name (`parent: Greyhaven`, `lantern guild`) to the one element it names.
- Wrap a single `related` link in a list.
- Fix the letter case of `type`, `subtype` and choice fields (`Place`, `Partial`).
- Fill a missing `name` from the file name, and a missing `type` from the folder.
- Repoint a link that doesn't resolve at its only near match, ignoring letter case, spaces, punctuation and folders (`[[Grey-haven]]`, `[[old/Greyhaven]]`), keeping its heading and alias.

Everything else stays as it was and is reported: a link with several near matches (listed in `candidates`) or none, a missing subtype, an element in the wrong type's folder, invalid YAML. A file is rewritten only when it gets a repair, and only its frontmatter changes.

## PURPOSE.md required fields

All of them live in `PURPOSE.md`'s YAML frontmatter:

| Field | Meaning |
| ----- | ------- |
| `primary_medium` | The one medium the world is built for first. |
| `secondary_media` | Other media the world should serve. A list. `[]` means none and counts as answered. |
| `audience` | Who the world's content is for. |
| `rating` | Content rating. |
| `touchstones` | Tone and genre touchstones. |
| `scope` | How big the world is. |
| `gap_priority_rule` | Which gaps get asked first. |

A field is answered by a non-blank string, or by a list whose items are all non-blank strings. Anything else counts as missing: an absent key, an empty value, a number, `true`/`false`, a mapping, or a list with a blank item. An empty list counts as missing too, except for `secondary_media`, where `[]` means none.
