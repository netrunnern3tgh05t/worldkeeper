---
name: world-session
description: "Run a live creative session on a world: talk ideas through with the creator, then write what they decided into canon, reviewed and committed. Use when the creator wants to work on, brainstorm, develop or dump ideas into their world."
---

# world-session

A live session on a world: a creative conversation with the **creator**, the person whose world it is, that ends with what they decided written into canon. A first concept dump is an ordinary session.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `agents/sparring-partner.md`: how you talk in the session.
- `agents/scribe.md`: how you keep the session's record and end it.
- `reference/canon.md`: how canon is written.
- `reference/gaps.md`: which open questions become gap issues.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.

## The one rule

Canon gets what the creator decided, as the summary they confirmed says it, and only that. Pitches, maybes and ideas they dropped live in the session log.

## Steps

Run every command in the world's folder.

### 1. Sync

Follow `skills/world-sync/SKILL.md` in the tool's repo, from its first step to its last, so the session starts from current canon. If it stops (preflight fails, or the reviewer is blocked), stop here too, and tell the creator why.

Done when the sync has reported, or found nothing to sync.

### 2. Open the session

Run `world-session-start`: it creates the session log and prints its path. Keep it as `agents/scribe.md` says.

Run `world-agenda --json`: what's open, in the order the session takes it. Open the session with its `continuity` issues, the conflicts only the creator can settle: put each to them from its `detail`, the conflicting quotes and the fixes to choose from. Then ask what they want to work on today, offering the rest of the agenda in its order, the sparks as conversation starters. Record the agenda in the log, in that order.

Done when the log holds the agenda, and the creator has heard every continuity issue (or there are none).

### 3. Talk

Work through the agenda as the sparring partner, while keeping the log and the draft changes as the scribe. Follow the creator where the conversation goes.

Done when the creator says they're done for today.

### 4. Confirm and write

End the session as `agents/scribe.md` says.

Done when the creator has confirmed the summary, its changes are in canon, and `world-check` passes.

### 5. Review

Run the continuity reviewer, `agents/continuity-reviewer.md` in the tool's repo, in a fresh context: start it as a subagent whenever you can, given that file as its instructions. The fresh context is the point: you wrote the change, so you can't read it as a newcomer would. Without subagents, follow the role yourself, reading the change afresh. Give it the world's folder, and as the source of every change: "decided in the session", with the session log's path. Its verdict:
- `pass`: go on.
- `conflict`: the conflicting material is out of canon and raised as an issue. Tell the creator, and record it in the log.
- `blocked`: stop. Tell the creator what only they can settle; commit nothing.

Done when the reviewer has reported `pass` or `conflict`.

### 6. Regenerate the guides and open gaps

Run `world-agents`. Then open the gaps the session made necessary, as `reference/gaps.md` says: judge the candidates `world-check gaps --json` lists in the files the session changed, and every `dangling-link`, by the priority rule, and promote the sparks the confirmed summary promotes. Run `world-gap <gap-file>` for each (the gap file's fields are in `world-gap --help`). Then replace each promoted spark in its callout, as `reference/gaps.md` says, and run `world-check`.

Done when `world-agents` has run, every qualifying candidate and promoted spark has an issue, and `world-check` passes.

### 7. Commit

Run `world-commit --session <log> --issues <numbers>`, with the session log's path and the issues the confirmed summary closes. It commits canon and the log together, pushes, links the commit and the log on each issue, and closes it.

If it exits 1, fix what it lists; for an issue it refuses (one the reviewer raised a conflict on, or one the log doesn't cite), leave that issue out. Then run it again.

Done when `world-commit` exits 0.

### 8. Report

Tell the creator: the commit's URL; the issues closed; the conflicts raised; the gaps opened; and where the session log is.

Done when the report holds all five.

### 9. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the session commit's URL), and your run notes.

Done when the retro has reported its verdict.
