# Seed docs

A seed doc is what `world-explore` ends with, and what `world-new` can start from: an idea explored far enough to build a world on, written before any world repo exists. It is a plain markdown file, kept wherever the creator likes; it isn't part of the world.

`world-seed <seed-doc>` checks one against this format, and prints what it holds (`--json` for the parsed fields).

## Format

````markdown
# The Fog Treaty

## Concept

A fog-bound archipelago ten years after a war nobody remembers ending. The islands trade by
lamplight, and the fog keeps a peace that no one chose.

## Draft purpose

```yaml
primary_medium: novel
secondary_media: [tabletop RPG]
rating: mature
touchstones: [The Name of the Wind, Disco Elysium]
scope: one archipelago
```

## Motivators

### The Broken Treaty

Subtype: hook

Ten years ago a treaty ended the war between the islands. It was signed the night the fog first
came, and nobody remembers signing it.

## Open questions

- Who signed the treaty?
- What does the fog take from people who stay in it?
````

- **Title**: the `#` heading, the world's working title.
- **Concept**: what the world is, in the creator's meaning: prose, as long as it needs.
- **Draft purpose**: one `yaml` block, and nothing else, with the PURPOSE fields the exploration settled (`PURPOSE.md`'s stub says what each means): `primary_medium`, `audience`, `rating`, `scope` and `gap_priority_rule` as text; `secondary_media` and `touchstones` as lists. `primary_medium` is required; leave out the rest until they're settled: `world-new` asks for them.
- **Motivators**: one `###` heading per motivator, its name; a line `Subtype: hook`, `conflict`, `mystery` or `cataclysm`; then what it is. With none yet, write so ("None yet.").
- **Open questions**: a list, one question per item, each ending in `?`. With none, leave the section empty.

The four `##` sections are all required, each once, in any order. Like canon, a seed doc holds only what the creator decided: pitches they turned down and ideas they dropped stay out of it.
