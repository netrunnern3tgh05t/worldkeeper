# The visual style bible

The world's look, defined in words agents can use: one canon file, `visual/Style Bible.md`. `world-check` checks its structure, `world-prompt` assembles image prompts from it, and `world-agents` writes `VISUAL.md` from it, the guide for image agents that don't have the tool.

## The file

`## ` sections, in any order, each one of these:

- `## Global`: the whole world's look. Its prompt block starts every prompt.
- `## Region: <name>`: one per faction or biome that looks distinct, while staying inside the global look. Start its text with a link to the element it stands for, e.g. `[[places/The Fog Isles]]`.
- `## Shape Language`: four labelled list items, `- Proportions: ...`, `- Silhouettes: ...`, `- Edges: ...` (bevels included) and `- Dimensions: ...` (typical sizes and scale).
- `## Materials`: the named PBR material palette. A `### <name>` per material, with `- Base color: ...` (words and a hex value), `- Roughness: <0 to 1>` and `- Metallic: <0 to 1>` (a number first; words may follow it); other labelled items (`- Notes: ...`) are free. The creator describes a material in words; turning those words into the hex, roughness and metallic values is your job, not a new decision: show each value beside the words it comes from ("fairly smooth": roughness 0.3) so the creator can adjust it.
- `## Form: <name>`: one per output form. `## Form: Concept Art` is required: concept art is the hub, and every other form (sketch, book illustration, icon, 3D) starts from a locked concept art piece and its prompt.

These are the only sections: the layers are the global one and the regions (more kinds of layer may come later). Section and material names that differ only in case or punctuation count as the same name.

`## Global`, each `## Region` and each `## Form` holds exactly one prompt block, the text that goes into prompts:

```markdown
## Region: The Fog Isles

[[places/The Fog Isles]]: everything half-hidden, edges lost in fog.

> [!prompt]
> dense low fog, silhouettes fading with distance, soft lost edges, damp stone and timber
```

The prose around a prompt block says what the look means; the block says it in image-generator words: comma-separated visual qualities, no story, no names a generator can't draw.

A prompt is `global + region + form + subject`: the global block, the subject's region block (if it has one), the form's block, then the subject. `world-prompt "<subject>" --region <name> --form <name>` prints it.

## What goes in

The bible holds only what the creator confirmed, like all canon: the qualities they said they liked in their references, their answers, and your pitches they accepted. It never contradicts canon: a region's look follows what canon says of that place or faction (a timber town isn't drawn in stone).

## References

The creator drops reference images into `references/`, at the world's root. They aren't canon; only the qualities the creator confirms are. For each image without a note beside it (`references/<image-name>.md`):

1. Look at the image, and ask the creator what they like about it. Offer what you see as suggestions (the palette, the light, a shape, a material, a mood), but the creator decides; what they don't confirm stays out.
2. Write each confirmed quality into the bible section it belongs to.
3. Write the note: each quality the creator liked, ending with a link to the section it went into:

```markdown
# harbour-at-dusk.png

## Liked

- the grey-blue sea palette: [[visual/Style Bible#Global]]
- one warm lamp against the cold: [[visual/Style Bible#Global]]
```

Each link names a bible section (`#Global`, `#Region: <name>`, `#Shape Language`, `#Materials`, `#Form: <name>`) or a material (`#<material name>`). A note for an image the creator liked nothing in has `- nothing` as its only item.

`world-check` checks the notes there are, but doesn't ask for one per image: an image without a note is simply not reviewed yet, and waits for the next `medium-visual` session.

## Visual gaps

Building the style needs facts about the world: what the capital's buildings are made of, what a faction wears. When canon doesn't settle one, don't invent it, and don't settle it in the bible: it's a world question, a gap. Style building is visual work, so the priority rule's first rule holds (`reference/gaps.md`); label it `primary` only when the world's primary medium is a visual one.

Open it through the element the fact belongs to: if the element has an empty heading for it, that heading is the candidate; otherwise add the question to the element's `> [!sparks]` callout and promote that spark, as `reference/gaps.md` says. Leave the bible's text on that point open until the creator answers.
