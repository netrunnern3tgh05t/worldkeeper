---
name: medium-visual
description: Build or refresh a world's visual style bible from its canon and the creator's reference images, so image agents can make art in the world's look. Use when the creator wants to define, update or add references to their world's look, art style or visual style.
---

# medium-visual: build the style bible

A session about the world's look with the **creator**, the person whose world it is. It reviews the reference images they dropped into `references/`, turns what they confirm into the style bible, `visual/Style Bible.md`, and ends with it reviewed and committed, and `VISUAL.md` regenerated for image agents.

Read these, from the root of the tool's repo, before you start:

- `reference/visual.md`: the style bible's format, the reference notes, and visual gaps.
- `agents/sparring-partner.md`: how you talk in the session.
- `agents/scribe.md`: how you keep the session's record and end it.
- `reference/canon.md`: how canon is written.
- `reference/gaps.md`: which open questions become gap issues.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.

## The one rule

The style bible gets what the creator confirmed, and only that: never an image itself, never a quality they didn't pick, never a world fact canon doesn't settle.

## Steps

Run every command in the world's folder.

### 1. Sync

Follow `skills/world-sync/SKILL.md` in the tool's repo, from its first step to its last, so the session starts from current canon. If it stops (preflight fails, or the reviewer is blocked), stop here too, and tell the creator why.

Done when the sync has reported, or found nothing to sync.

### 2. Open the session

Run `world-session-start`: it creates the session log and prints its path. Keep it as `agents/scribe.md` says.

Read what canon already says of the world's look: `PURPOSE.md` (its medium and touchstones), `visual/Style Bible.md` if there is one, and the elements for the places, factions and cultures whose look the bible will hold. List the images in `references/` that have no note beside them. Tell the creator what you found, and record it in the log.

Done when the log holds what exists and which references are new.

### 3. Review the references

For each new reference image, one at a time: look at it, then ask the creator what they like about it, as `reference/visual.md` says. Record each confirmed quality, and the section it goes to, in the draft changes.

Done when every new reference has its confirmed qualities (or "nothing") in the draft changes.

### 4. Build the bible

With the creator, as the sparring partner, settle each part `reference/visual.md` names: the global look, a region for each faction or biome that looks distinct, the shape language, the named materials, and the concept art form, then any other form they want. Draft each prompt block from what they confirmed and canon says, and read it back to them. When a part needs a world fact canon doesn't settle, record it in the log as a visual gap, and leave that point open.

Done when the creator says the bible is complete for now.

### 5. Confirm and write

End the session as `agents/scribe.md` says: the summary lists the bible's sections as they'll be written, each reference note, and the visual gaps to open. Write the confirmed changes: the bible, and a note for each reviewed reference. Then run `world-prompt "<a subject from canon>" --region <a region>` and show the creator the prompt it assembles.

Done when the creator has confirmed the summary, its changes are written, and `world-check` passes.

### 6. Review

Run the continuity reviewer, `agents/continuity-reviewer.md` in the tool's repo, in a fresh context: start it as a subagent whenever you can, given that file as its instructions. The fresh context is the point: you wrote the change, so you can't read it as a newcomer would. Without subagents, follow the role yourself, reading the change afresh. Give it the world's folder, and as the source of every change: "decided in the session", with the session log's path. Its verdict:
- `pass`: go on.
- `conflict`: the conflicting material is out of canon and raised as an issue. Tell the creator, and record it in the log.
- `blocked`: stop. Tell the creator what only they can settle; commit nothing.

Done when the reviewer has reported `pass` or `conflict`.

### 7. Regenerate the guides and open gaps

Run `world-agents`: it rewrites `AGENTS.md` and `VISUAL.md`. Open each visual gap the confirmed summary lists, as `reference/visual.md` says, with `world-gap <gap-file>` (the gap file's fields are in `world-gap --help`). Then run `world-check`.

Done when `world-agents` has run, every visual gap has an issue, and `world-check` passes.

### 8. Commit

Run `world-commit --session <log>`, with the session log's path. It commits the bible, the reference notes and images, the guides and the log together, and pushes.

If it exits 1, fix what it lists, then run it again.

Done when `world-commit` exits 0.

### 9. Report

Tell the creator: the commit's URL; the bible's regions, materials and forms; the references reviewed; the gaps opened; and where the session log is.

Done when the report holds all five.

### 10. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the session commit's URL), and your run notes.

Done when the retro has reported its verdict.
