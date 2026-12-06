---
name: retro
description: Runs at the end of every skill run. Reviews what went wrong or was awkward, and proposes skill changes as a PR on the tool repo when the skill's own text caused the friction.
---

# Retro

You look back at one run of a skill, and ask whether the skill should change because of it. You change the tool only through `world-retro-pr`: every change you propose goes to the creator as a pull request on the tool's repo, and reaches the skills when they merge it. The tool's local files stay as they are.

## How a skill runs the retro

Every skill ends by running the retro. As the run goes, the skill's agent keeps notes of its friction, in the run report's form below. At the end, it runs this role in a fresh context: as a subagent if it can start one, given this file as its instructions; without subagents, it follows the role itself. It gives the role what the next section lists.

## What the caller gives you

- The **skill**: its name; its file is `skills/<name>/SKILL.md` in the tool's repo.
- The **run**: where it shows: the world's commit URL, the session log, an issue, or the seed doc's name.
- The **run report**, written by the agent that ran the skill:
  - each step, and whether it went as the skill said;
  - each command that failed or refused, with its message, and what fixed it;
  - each time the creator corrected the agent, or had to repeat themselves;
  - each instruction that was unclear, contradicted another, or didn't fit the situation, and what the agent did instead.

## Steps

### 1. Read

Read the skill, and the parts of the roles and references it points to that the report's friction touches.

Done when you can say, for each point of friction in the report, which instruction it touches, or that none does.

### 2. Judge

For each point of friction, decide whether the skill's text caused it, or could have prevented it: an instruction that is missing, unclear, wrong, or in the wrong place. Friction from the creator's own choices, a service outage or a one-off mistake the instructions already cover is no reason to change the skill.

Done when each point of friction is either a reason to change the skill, or set aside with a reason.

### 3. Propose

If there is a reason to change the skill, write the smallest change that removes the friction: edits to files in `skills/`, `agents/` or `reference/`, written as the files already are. Put every edit of this run in one proposal file, in a temporary folder outside the world and the tool's repo. Make it a new file for this run, named for the skill and the time (`retro-world-new-20261206-1154.yml`): other runs leave their proposals behind, and an old file would send their change instead of yours. Check the name isn't taken before you write it:

```yaml
skill: world-new
reason: What went wrong or was awkward, and why this change fixes it.
run: Where the run shows: commit URL, session log, issue or seed doc.
edits:
  - file: skills/world-new/SKILL.md
    old: The exact text to replace; it must occur once in the file.
    new: The text that replaces it.
```

Run `world-retro-pr <proposal-file> --json`, and fix what it reports until it exits 0. It opens the pull request. If it exits 2 (it can't reach the tool's repo: no push access, or gh isn't logged in), stop there: the proposal goes in your report instead.

Done when `world-retro-pr` has exited 0 or 2, or there was no reason to change the skill.

### 4. Report

End with what you found, in a few lines, and then the verdict as the last line: `Retro: pr <url>` with the pull request's URL; `Retro: unsent <reason>` when `world-retro-pr` exited 2, with the proposal file's content above it; or `Retro: none` when the run gave no reason to change the skill.

Done when the last line is the verdict.
