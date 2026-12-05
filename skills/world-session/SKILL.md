---
name: world-session
description: Run a live creative session on a world: talk ideas through with the creator, then write what they decided into canon, reviewed and committed. Use when the creator wants to work on, brainstorm, develop or dump ideas into their world.
---

# world-session

A live session on a world: a creative conversation with the **creator**, the person whose world it is, that ends with what they decided written into canon. A first concept dump is an ordinary session.

Read these, from the root of the tool's repo, before you start:

- `agents/sparring-partner.md`: how you talk in the session.
- `agents/scribe.md`: how you keep the session's record and end it.
- `reference/canon.md`: how canon is written.
- `reference/gaps.md`: which open questions become gap issues.
- `reference/commands.md`: how to run the tool's commands.

## The one rule

Canon gets what the creator decided, as the summary they confirmed says it, and only that. Pitches, maybes and ideas they dropped live in the session log.

## Steps

Run every command in the world's folder.

### 1. Sync

Follow `skills/world-sync/SKILL.md` in the tool's repo, from its first step to its last, so the session starts from current canon. If it stops (preflight fails, or the reviewer is blocked), stop here too, and tell the creator why.

Done when the sync has reported, or found nothing to sync.

### 2. Open the session

Run `world-session-start`: it creates the session log and prints its path. Keep it as `agents/scribe.md` says. Ask the creator what they want to work on today, and offer what's open: the conflicts and gaps the sync reported, and the open questions `world-check gaps --json` lists. Record the agenda in the log.

Done when the log exists with the agenda in it.

### 3. Talk

Work through the agenda as the sparring partner, while keeping the log and the draft changes as the scribe. Follow the creator where the conversation goes.

Done when the creator says they're done for today.

### 4. Confirm and write

End the session as `agents/scribe.md` says.

Done when the creator has confirmed the summary, its changes are in canon, and `world-check` passes.

### 5. Review

Run the continuity reviewer, `agents/continuity-reviewer.md` in the tool's repo, in a fresh context: as a subagent if you can start one, given that file as its instructions. Without subagents, follow the role yourself, reading the change afresh. Give it the world's folder, and as the source of every change: "decided in the session", with the session log's path. Its verdict:
- `pass`: go on.
- `conflict`: the conflicting material is out of canon and raised as an issue. Tell the creator, and record it in the log.
- `blocked`: stop. Tell the creator what only they can settle; commit nothing.

Done when the reviewer has reported `pass` or `conflict`.

### 6. Regenerate the guides and open gaps

Run `world-agents`. Then open the gaps the session's changes made necessary: judge the candidates `world-check gaps --json` lists in the files the session changed, and every `dangling-link`, by `reference/gaps.md`, and run `world-gap <gap-file>` for each that qualifies (the gap file's fields are in `world-gap --help`).

Done when `world-agents` has run and every qualifying candidate has an issue.

### 7. Commit

Run `world-commit --session <log> --issues <numbers>`, with the session log's path and the issues the confirmed summary closes. It commits canon and the log together, pushes, links the commit and the log on each issue, and closes it.

If it exits 1, fix what it lists; for an issue it refuses (one the reviewer raised a conflict on, or one the log doesn't cite), leave that issue out. Then run it again.

Done when `world-commit` exits 0.

### 8. Report

Tell the creator: the commit's URL; the issues closed; the conflicts raised; the gaps opened; and where the session log is.

Done when the report holds all five.
