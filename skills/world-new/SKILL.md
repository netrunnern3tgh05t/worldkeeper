---
name: world-new
description: Create a new world repo from scratch or from a world-explore seed doc. Use when the creator wants to start, set up or create a new world.
---

# world-new

Create a world: a private GitHub repo holding an Obsidian vault, with the world's PURPOSE settled and its first canon written. You talk with the **creator**, the person whose world it is. Every decision in the world is theirs.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `reference/canon.md`: how canon is written. Follow it for every element you write.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.
- `reference/seed.md` and `reference/gaps.md`, when the creator brings a seed doc.

## The one rule

Canon holds only what the creator has said and confirmed. Write their decisions in their meaning; when something is open, leave it out of canon. You may suggest, and you may help them put things into words, but nothing becomes canon until they accept it.

## Steps

### 1. Check the tools

Run `world-preflight <any-existing-dir> --json`. Stop if it reports `gh-missing`, `gh-unauthenticated` or `git-lfs-missing`: show the creator each `fix` and wait until they have done it. The world has no repo yet, so `no-github-remote` is expected here.

Done when none of those three codes is reported.

### 2. Gather the starting material

Ask whether a seed doc from `world-explore` exists. If it does, run `world-seed <seed-doc> --json`: its concept, draft purpose, motivators and open questions are your starting material, and you confirm each piece with the creator before using it. If it reports problems, show them to the creator and settle the missing pieces together in the steps below.

Then agree three names with the creator:

- the world's name;
- the folder: by default `<world-name-in-kebab-case>` in a `worlds/` folder of the creator's choosing;
- the GitHub repo name: by default the folder name.

If the folder already holds a world from an earlier, unfinished run (`world-status <folder>` says `unfinished` or `unpublished`), resume it: read what it holds, tell the creator, and go on from the first step whose work isn't done yet (check each step's "Done when" against the world), skipping the scaffold.

Done when you have all three, and the folder doesn't exist yet or holds that unfinished world.

### 3. Scaffold

Run `world-scaffold <folder>`. It creates the canon folders, the templates, `PURPOSE.md`, `world.yaml` and the downstream `AGENTS.md`.

### 4. Interview for the PURPOSE

Fill every field in `PURPOSE.md`'s frontmatter with the creator's answers. Ask about one or two fields at a time, in conversation; the stub's comments say what each field means. Where the seed doc's draft purpose has a field, offer it for the creator to confirm instead of asking afresh.

- `primary_medium`: one medium. If they name several, ask which one comes first.
- `secondary_media`: a list; `[]` if there are none.
- `audience` and `rating`.
- `touchstones`: works that set the tone and genre. Inspiration only.
- `scope`: how big the world is.
- `gap_priority_rule`: offer the default, "gaps that block the primary medium come first", and let them change it.

Keep the comments and the body; replace only the empty values.

Done when `world-check <folder> --json` reports no `purpose-` problems.

### 5. Choose the generation mode

Ask how they will make images for this world:

- **live**: the tool calls an image generator during visual sessions.
- **manual**: they run prompts in their own generator and bring results back. This always works, and it is the default.

For live, ask which generator:

- **antigravity** or **codex**: the Antigravity or Codex CLI they're already logged into on this computer, on their Google or ChatGPT subscription. Nothing else to set up.
- **google**: Google's image API. It needs a Google Gemini API key on a paid plan (the free tier makes no images), which the creator adds themselves, whenever they like, by running `world-key <folder>` in a terminal window of their own (not through you or any agent's shell, which can't hide what they type): it asks for the key without showing it, checks it, and keeps it in the world's `.env`, which git ignores, so it never reaches the repo or its collaborators. The key never goes through the chat. Until there is one, live sessions run manually.

Write their choice in `world.yaml`: `generation: manual`, or `generation: live` with `image_generator: antigravity`, `codex` or `google`.

### 6. Find the motivators

A world needs at least one **motivator**: a reason to explore it. It is a `story` element whose subtype is `hook`, `conflict`, `mystery` or `cataclysm`. Ask the creator for theirs, starting from the seed doc's motivators if there are any.

For each motivator they give, write one element in `story/` following `reference/canon.md`: frontmatter, an in-world body built from what they said, a secret callout for any truth they shared and who may know it, and about five spark questions at the end. Link only to elements that exist.

The sparks are yours: questions that invite the creator to imagine further, never claims about the world. When you show them, say so, and replace any the creator doesn't like.

If they have none yet, that is fine: step 9 turns it into the world's first ticket.

Done when every motivator the creator gave has its element, and they have confirmed each one.

### 7. Write the rest of the seed canon

If there is a seed doc, write an element for each piece of its concept the creator confirms, the same way. Without a seed doc, skip this step: the first live session gathers the rest.

Each of the seed doc's open questions becomes a spark: put it in the sparks callout of the element it's about (a motivator, or another element you wrote), in place of one of your own. Step 10 opens the ones that qualify as gaps.

Done when every confirmed piece of the concept has its element, and every open question is a spark.

### 8. Check and confirm

Run `world-agents <folder>`, then `world-check <folder> --json`, and fix every problem it reports.

Then show the creator a summary: the PURPOSE, the generation mode, and each element with its text as written in its file (sparks aside), so they confirm the very words that become canon. Ask them to confirm before anything is published.

If they ask for any change, make it, run `world-check` again, and show the updated summary for a fresh confirmation. Publishing needs a confirmation of the summary as it now stands.

Done when `world-check` exits 0 and the creator has confirmed the current summary with no changes asked for.

### 9. Publish

Run `world-publish <folder> <repo-name>`. It commits, creates the private GitHub repo, pushes, and creates the labels.

If it fails, show the creator its error and the fix it suggests, and run it again only when they say so. Running it again is safe: it carries on from where it stopped.

If step 6 ended without a motivator, run `world-motivators <folder> --open-ticket`. It opens the world's first gap ticket, "What makes this world worth exploring?".

Done when `world-preflight <folder>` exits 0 and, without a motivator, the ticket is open; or when publishing failed and the creator chose to stop, in which case step 11 says the world is local only.

### 10. Open the seed's gaps

With a seed doc and a published world, judge each spark that holds one of its open questions by the priority rule in `reference/gaps.md`; `world-check gaps <folder> --json` lists them as candidates, with their ids. Ask the creator what the primary medium needs answered first, if the PURPOSE doesn't settle it.

For each that qualifies, write its gap file outside the world folder (the fields are in `world-gap --help`) and run `world-gap <folder> <gap-file>`. Then replace each promoted spark in its callout, as `reference/gaps.md` says, and run `world-commit <folder>`: it checks the world, then commits and pushes the change.

Done when every qualifying open question has a gap issue and `world-commit` exits 0; or there is no seed doc, or the world wasn't published.

### 11. Hand over

Tell the creator where the world is (folder and repo URL), what was written, the gap issues opened, and what comes next: a live session to build the world, and the ticket if one was opened, which they can answer from anywhere by commenting on GitHub.

Done when the creator has all of it.

### 12. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the repo URL, or the folder if it wasn't published), and your run notes.

Done when the retro has reported its verdict.
