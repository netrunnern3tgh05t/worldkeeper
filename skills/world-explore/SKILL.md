---
name: world-explore
description: Explore a fragment of an idea for a world with the creator, before any world repo exists, until the concept holds together; ends with a seed doc for world-new. Use when the creator has an idea but no world yet.
---

# world-explore

Explore an idea with the **creator**, the person whose world it will be, until it holds together as a concept. No world repo exists yet, and none is made here: the exploration ends with a **seed doc** that `world-new` builds from.

Read these before you start. Paths like these are from the root of the tool's repo, two folders above this file (read them from the same place you read this one):

- `agents/sparring-partner.md`: how you talk in the exploration.
- `reference/seed.md`: the seed doc's format.
- `reference/commands.md`: how to run the tool's commands.
- `agents/retro.md`: the retro that ends the run. Keep its run notes as you go.

## The one rule

The seed doc holds what the creator decided, in their meaning. Your pitches enter it once they accept them.

## Steps

### 1. Hear the fragment

Ask the creator for their idea, however small: an image, a line, a what-if. Take it as the start of the conversation.

Done when you have their fragment in their words.

### 2. Explore

Talk it through as the sparring partner. Follow the conversation, and let it reach, in whatever order it comes up:

- **the concept**: what the world is, and what makes it this world;
- **the purpose**: what it's for: the medium it's built for first, and what else it is settled about (audience, rating, touchstones, scope);
- **motivators**: what makes it worth exploring: hooks, conflicts, mysteries, cataclysms;
- **open questions**: what is still unknown and worth knowing.

Done when the creator says the concept holds together: they can state what the world is, its primary medium is settled (the seed doc needs it), and they've decided its motivators (or decided they have none yet).

### 3. Draft and confirm the seed doc

Draft the seed doc as `reference/seed.md` says, from what the creator decided. Show it to them, and ask them to confirm it. Change what they ask, and show it again.

Done when the creator has confirmed the draft as it stands.

### 4. Write it

Ask where to save it: by default `<working-title-in-kebab-case>-seed.md` in the current folder. Write it there, and run `world-seed <file>`; fix what it reports until it exits 0.

Done when `world-seed` exits 0 on the saved file.

### 5. Hand over

Tell the creator where the seed doc is, and what comes next: `world-new` builds the world from it.

Done when the creator has the path.

### 6. Retro

Run the retro as `agents/retro.md` in the tool's repo says, with this skill's name, where the run shows (the seed doc's path), and your run notes.

Done when the retro has reported its verdict.
