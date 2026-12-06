---
name: world-sync
description: Write the creator's answers from GitHub issues, and their hand edits, into a world's canon, reviewed and committed. Use when the creator wants to sync, or has answered tickets or edited canon by hand.
---

# world-sync

Bring a world's canon up to date with what the creator did away from a session: the questions they answered on GitHub, and the canon they edited by hand in Obsidian or on GitHub. Everything goes through the continuity reviewer, and the creator confirms before the sync ends in one commit, pushed.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `reference/canon.md`: how canon is written. Follow it for everything you write.
- `reference/gaps.md`: which open questions become gap issues, and how.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.

## The one rule

An answer goes into canon in the creator's meaning, and nothing more. Where writing it would need a fact the answer doesn't give, leave that open: it becomes a question (step 6), never a guess in canon.

## Steps

Run every command in the world's folder.

### 1. Check the tools

Run `world-preflight --json`. If it fails, show the creator each problem's `fix` and stop until it passes.

Done when `world-preflight` exits 0.

### 2. Read the inbox

Run `world-inbox --json`. It takes in anything pushed to GitHub since, then lists:
- `answers`: issues the creator has commented on since the last sync: each issue's question (`title`, `body`) and their new `comments`, the answer;
- `closed_unanswered`: issues they closed without a word;
- `hand_edits`: canon files and `PURPOSE.md` they changed since the last sync. A deleted file's last version is `git show <since>:<file>`, with `since` from the inbox.

If all three are empty, tell the creator there is nothing to sync, and stop.

Done when you have read every answer and every hand-edited file.

### 3. Write the answers into canon

Take each answer in turn:

- **A clear answer:** write it into the canon its question is about. A gap issue names its canon under **Affected canon**, and its `<!-- gap: ... -->` id names the heading or spark it asks about. Fill that heading, or turn the spark into canon and replace it with a fresh question. Write in-world, as `reference/canon.md` says, with secrets in secret callouts for the audience the creator gave. If the question was the motivator ticket ("What makes this world worth exploring?"), write the answer as a story element (hook, conflict, mystery or cataclysm).
- **An answer on a `continuity` issue:** the creator has chosen how to resolve a conflict. Apply their choice, changing existing canon where it says to.
- **An unclear answer**, a partial one, or a question back: ask the creator what they meant, and write their reply as the answer. If they would rather leave it, write nothing from it; it stays in the inbox for the next sync.

For each issue in `closed_unanswered`, ask the creator whether it has an answer. If they give one, write it like any other answer, and add it to the issue's comments in your report so they can post it; otherwise leave it.

Hand edits are already in their files; you don't rewrite them.

Done when every answer is written or noted as unclear, and `world-check --fix` passes.

### 4. Review

Run the continuity reviewer, `agents/continuity-reviewer.md` in the tool's repo, in a fresh context: start it as a subagent whenever you can, given that file as its instructions. The fresh context is the point: you wrote the change, so you can't read it as a newcomer would. Without subagents, follow the role yourself, reading the change afresh. Give it:
- the world's folder;
- each answer you wrote: the issue number, the answer in the creator's words, and the files you changed;
- each hand edit: its file, marked as the creator's own edit. Ask the reviewer to quote a conflicting hand edit in full in the conflict's `change`, so the creator's text isn't lost when it is taken out of canon.

Its report ends with a verdict:
- `pass` or `conflict`: go on. A conflicting answer's issue has been reopened, and its material is out of canon.
- `blocked`: stop. Tell the creator what the reviewer says only they can settle; commit nothing.

Done when the reviewer has reported, with `pass` or `conflict`.

### 5. Regenerate the downstream guides

Run `world-agents`.

Done when it exits 0.

### 6. Open new gaps

Run `world-check gaps --json`. Judge, by `reference/gaps.md`, the candidates this sync's changes touch: those in the files you or the creator changed, those that link to or from them, and every `dangling-link`. A spark qualifies only when this change made something depend on its answer. For each one that qualifies, write a gap file outside the world folder:

```yaml
id: places/Greyhaven.md#History        # the candidate's id
question: What happened to Greyhaven ten years ago?
context: What canon already says around the question.
why: The rule that applies, with its link (see reference/gaps.md).
assumption: Only if you assumed something to keep working.
affected: [places/Greyhaven.md]
primary: true                          # the primary medium needs it
```

Run `world-gap <gap-file>`. It opens the issue in the standard form, and skips a gap that already has one.

If `PURPOSE.md` was among the hand edits, the gaps need re-sorting: tell the creator, for their next session.

Done when every qualifying candidate has an issue.

### 7. Confirm

Show the creator what the sync will commit: for each answered issue, what you wrote and where; the hand edits and what the reviewer changed in them; the conflicts raised; the gaps opened. Ask them to confirm. If they want something changed, change it, run `world-check --fix` and the reviewer again on what changed, and show them the new summary.

Done when the creator has confirmed the summary as it now stands.

### 8. Commit

Run `world-commit --issues <numbers>`, listing the issues whose answers are now in canon: every answered issue except those left unanswered and those the reviewer raised as conflicts. With no such issues, run it without `--issues`. It commits (when there is anything to commit), pushes, links the commit on each issue and closes it.

If it exits 1, fix what it lists (or, for an issue it refuses, leave that issue out) and run it again. It is safe to run again after a failure.

Done when `world-commit` exits 0.

### 9. Report

Tell the creator:
- the issues now in canon, and the commit's URL;
- the conflicts raised, with their issues' URLs, and what each needs from them;
- the unclear answers left for next time, and why;
- the hand edits reviewed, and anything the reviewer changed in them;
- the gaps opened.

### 10. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the sync commit's URL), and your run notes. When `world-session` runs this skill, skip this step: the session's retro covers the whole run.

Done when the retro has reported its verdict.
