---
name: medium-visual
description: Build a world's visual style bible from its canon and the creator's reference images, or iterate one piece (concept art, or a sketch, illustration, icon or 3D form from it) into a locked reference. Use when the creator wants to define or update their world's look or art style, add references, make or refine a piece of art for it, or lock one as settled.
---

# medium-visual: the world's look

A session about the world's look with the **creator**, the person whose world it is. It does one of two things: **build** the style bible, `visual/Style Bible.md`, from the reference images they dropped into `references/` and what they confirm; or **iterate** one piece from their baseline into a locked reference. It ends with the change reviewed and committed, and `VISUAL.md` regenerated for image agents.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `reference/visual.md`: the style bible's format, the reference notes, iterating a piece, locked references, and visual gaps.
- `agents/sparring-partner.md`: how you talk in the session.
- `agents/scribe.md`: how you keep the session's record and end it.
- `reference/canon.md`: how canon is written.
- `reference/gaps.md`: which open questions become gap issues.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.

## The one rule

The style bible gets what the creator confirmed, and only that: never an image itself, never a quality they didn't pick, never a world fact canon doesn't settle. A piece is locked only when the creator says it is settled, with the image they chose.

## Steps

Run every command in the world's folder.

### 1. Sync

Follow `skills/world-sync/SKILL.md` in the tool's repo, from its first step to its last, so the session starts from current canon. If it stops (preflight fails, or the reviewer is blocked), stop here too, and tell the creator why.

Done when the sync has reported, or found nothing to sync.

### 2. Open the session

Run `world-session-start`: it creates the session log and prints its path. Keep it as `agents/scribe.md` says.

Read what canon already says of the world's look: `PURPOSE.md` (its medium and touchstones), `visual/Style Bible.md` if there is one, the locked references in `visual/references/`, and the elements for the places, factions and cultures whose look the session touches. List the images in `references/` that have no note beside them, and the baseline images in `visual/iterations/`. Tell the creator what you found, and record it in the log.

Done when the log holds what exists, which references are new, and which baselines are waiting.

### 3. Build or iterate

Ask the creator which they want today, unless they've said: build the style bible, or iterate a piece. Iterating needs a bible: without one, build it first. Then follow the branch, from its first step to its last:

- **Build**: `skills/medium-visual/build.md` in the tool's repo.
- **Iterate**: `skills/medium-visual/iterate.md` in the tool's repo.

Done when the branch's last step is done.

### 4. Review

Run the continuity reviewer, `agents/continuity-reviewer.md` in the tool's repo, in a fresh context: start it as a subagent whenever you can, given that file as its instructions. The fresh context is the point: you wrote the change, so you can't read it as a newcomer would. Without subagents, follow the role yourself, reading the change afresh. Give it the world's folder, and as the source of every change: "decided in the session", with the session log's path. Its verdict:
- `pass`: go on.
- `conflict`: the conflicting material is out of canon and raised as an issue. Tell the creator, and record it in the log.
- `blocked`: stop. Tell the creator what only they can settle; commit nothing.

Done when the reviewer has reported `pass` or `conflict`.

### 5. Regenerate the guides and open gaps

Run `world-agents`: it rewrites `AGENTS.md` and `VISUAL.md`. Open each visual gap the confirmed summary lists, as `reference/visual.md` says, with `world-gap <gap-file>` (the gap file's fields are in `world-gap --help`). Then run `world-check`.

Done when `world-agents` has run, every visual gap has an issue, and `world-check` passes.

### 6. Commit

Run `world-commit --session <log>`, with the session log's path. It commits the bible, the reference notes and images, the locked references, the guides and the log together, and pushes; the locked images go to Git LFS.

If it exits 1, fix what it lists, then run it again.

Done when `world-commit` exits 0.

### 7. Report

Tell the creator: the commit's URL; what changed in the bible (its regions, materials and forms, when built); the references reviewed or the piece locked; the gaps opened; and where the session log is.

Done when the report holds all five.

### 8. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the session commit's URL), and your run notes.

Done when the retro has reported its verdict.
