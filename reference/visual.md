# The visual style bible

The world's look, defined in words agents can use: one canon file, `visual/Style Bible.md`. `world-check` checks its structure, `world-prompt` assembles image prompts from it, and `world-agents` writes `VISUAL.md` from it, the guide for image agents that don't have the tool. Pieces the creator settles on are locked beside it, in `visual/references/`.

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

If you can't view images, say so, and ask the creator to describe what they see in each one; suggest only from their description.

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

## Iterating a piece

Every form goes through the same loop, concept art first: the creator iterates outside the tool, brings back a baseline, and the session turns it into a consistent prompt until the creator says the piece is settled; then it is locked.

- **Baseline**: the images the creator chose, dropped into `visual/iterations/` (git-ignored scratch), each with the prompt they used beside it as `<image-name>.txt`. An image without its `.txt` has no prompt to learn from: ask for it.
- **Consolidating**: compare each baseline prompt with what `world-prompt` assembles for the piece. What the creator confirms about the look, and that holds beyond this piece, goes into the bible: the global, region or form block it belongs to. What belongs to this piece alone goes into its subject. A quality the creator didn't confirm stays out, and a world fact canon doesn't settle is a visual gap.
- **Rounds**: `world-generate "<subject>" --region <name> --form <name>` starts a round in `visual/iterations/round-<n>/` and hands the assembled prompt to the world's generator. Run it after each change to the bible or the subject. The creator brings the round's results back into its folder.
- **Settled**: when the creator says the piece is settled, lock the image they chose, a baseline or a round's: `world-lock <image> --name <name> --subject "<subject>"`, with the same region and form.

A derived form (any form but Concept Art: a sketch, an illustration, an icon, 3D) starts from a locked concept art piece. Without one, lock concept art first. With one, name it: `world-generate ... --form Icon --from "<concept art>"` gives the generator its image as a reference, and `world-lock ... --from "<concept art>"` records it.

## Locked references

A locked reference is a note and its image, side by side in `visual/references/`, both canon. The image is tracked with Git LFS (the world's `.gitattributes` covers images).

```markdown
---
subject: the harbour of Greyhaven at dusk, one lamp lit on the quay
form: Concept Art
region: The Fog Isles
---

# Harbour at Dusk

> [!prompt]
> muted grey-blue sea palette, overcast diffuse light, a single warm lamp glow as the focal accent
>
> dense low fog, silhouettes fading with distance, soft lost edges
>
> painterly concept art, full scene, readable silhouettes
>
> the harbour of Greyhaven at dusk, one lamp lit on the quay
```

`Harbour at Dusk.png` sits beside it. A derived form adds `from: <the concept art's name>`. The prompt is the consolidated one, assembled from the bible when the piece was locked: what the creator would run to make that image again, which may be tidier than the prompt that first made it. The bible may move on; the lock stays. `world-lock` writes both files; `world-check` checks that each note has its image and each image its note, that the form and region are in the bible, and that a derived form comes from a locked concept art piece.

## The generator

`world-generate` hands a request to the world's generator: the assembled prompt, the reference images to start from, and the round's folder, where the request is saved and the results go. `world.yaml`'s `generation` picks the generator:

- `manual`: the creator runs the prompt in their own generator and drops the images they like into the round's folder. `world-generate` saves the request there (`prompt.txt`, and the reference images in `references/`) and prints the prompt, the reference images and the folder.
- `live`: `world.yaml`'s `image_generator` picks who makes the images, and they're saved in the round's folder as `image-1.png` (or `.jpg`) and so on:
  - `antigravity` or `codex`: the Antigravity or Codex CLI the creator is logged into (`agy` or `codex` on the PATH), on their own subscription. The CLI gets the prompt and the reference images, and may only read: it runs no command and writes no file (Codex in its read-only sandbox; Antigravity sandboxed, with every other permission denied). It makes one image with its own image tool, and the tool copies it into the round. A round takes a few minutes.
  - `google` (also when `image_generator` is left out): Google's Gemini image model (`world.yaml`'s `image_model`, or `gemini-3.1-flash-image` by default). It needs the creator's API key, on a paid plan, which they add by running `world-key` themselves; never ask for it in the chat.

  When the generator can't make the image (no key, the CLI missing or logged out, a refusal, out of quota, or no image after 9 minutes), `world-generate` says why and runs manually.

The interface is `Generator` in the tool's `src/generator.ts`: one call, `generate({ prompt, references, dir })`, returning the images made (live) or what the creator does instead (manual).

