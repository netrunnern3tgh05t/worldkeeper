---
name: world
description: "The worldbuilding tool's starting point. Finds where the creator's world stands and runs the right skill next, one at a time: explore an idea, create the world, sync answers from GitHub, develop it in a live session, or build its look. Use when the creator wants to work on their world without naming a skill, or says start, continue or what's next."
---

# world: the guided workflow

You guide the **creator**, the person whose world it is, through the tool's skills, one at a time. Each skill runs in a subagent that does its work; you are the go-between, relaying between it and the creator, so the creator stays in this one conversation.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `reference/commands.md`: how to run the tool's commands.

The skills you run, each a `SKILL.md` in the tool's repo: `skills/world-explore`, `skills/world-new`, `skills/world-sync`, `skills/world-session`, `skills/medium-visual`.

## Steps

### 1. Find the folder

Ask the creator where their world is: its folder, or where a new world should go (that folder needn't exist yet). Run `world-status <folder> --json`. If it exits 2, show the creator its message, and run it again once they have fixed what it says. If it says `worlds-inside`, ask which of its `worlds` they mean, and run it on that one.

Done when `world-status` has reported the state of the world's folder.

### 2. Propose the next skill

Tell the creator where things stand, in a sentence from `world-status`'s `why`, and propose the skill in its `next`. Its `state` decides how:

- `inbox`: sync comes first, so the next session starts from current canon. Say what waits (its `waiting`).
- `ready`: ask which they want: a live session to develop the world (`world-session`), or its look (`medium-visual`). When conflicts wait on their answer, recommend the session, which takes them first.
- Otherwise, propose the one skill `next` names.

Ask them to confirm, or to choose another skill.

Done when the creator has chosen a skill, or said they're done for now.

### 3. Run the skill

Whichever way the skill runs, the world's folder is settled: the skill uses it without asking again. `world-explore` saves its seed doc beside that folder, in its parent; `world-new` starts from the seed doc in `seed_docs` (paths from the world's folder).

Run each skill in a subagent whenever you can start one. A skill is long: in a subagent it gets a fresh context of its own, and yours stays a short conversation with the creator that every later skill can build on. Running it yourself is the fallback for agents that can't start subagents.

**With subagents**, start one for the skill: its instructions are the skill's `SKILL.md` in the tool's repo, followed from its first step to its last, with the world's folder (and the seed doc). Tell it: you are its only line to the creator; whenever the skill needs them (to ask, offer or confirm), it ends its turn with exactly the message for the creator, and continues when the answer comes back.

Relay, until the subagent reports that the skill is done:

- Its message for the creator: pass it on word for word; the decisions are the creator's.
- Their reply: send it back to the same subagent, word for word. If you can't continue that subagent, start a new one for the same skill with everything so far: the creator's replies, the step it had reached, and its run notes.

**Only when you can't start a subagent**, follow the skill's `SKILL.md` yourself, from its first step to its last, talking to the creator directly.

Done when the skill has reported its end (its hand-over or report), and the creator has it.

### 4. Go on

Run `world-status` again on the world's folder. Back to step 2.

Done when the creator says they're done for now: tell them where their world is, and that they can come back to this skill any time.
