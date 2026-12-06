# Iterate a piece

The `medium-visual` branch for taking one piece (concept art, or a form derived from it) from the creator's baseline to a locked reference. The loop and its rules are `reference/visual.md`'s "Iterating a piece"; this is its order. Come back to `SKILL.md`'s step 4 when it's done.

### 1. Name the piece

Ask the creator what they're making: the subject, the form (Concept Art unless they say otherwise) and its region, if it has one. The form must be one of the bible's.

A derived form starts from a locked concept art piece in `visual/references/`. If there is none, tell the creator that concept art comes first, and offer to iterate a concept art piece now instead. If they decline, there is nothing to lock today: record that in the log and go to step 5.

Done when the subject, form and region are settled and a derived form has its locked concept art; or the creator has declined to start on concept art.

### 2. Read the baseline

Read each baseline image in `visual/iterations/` with its prompt, beside what `world-prompt` assembles for the piece, and ask the creator what made them choose it. Record each baseline, its prompt and their reason in the log.

Done when every baseline image has its prompt and the creator's reason in the log.

### 3. Consolidate

Propose each change the baselines suggest, sorted as "Consolidating" says, and ask the creator to confirm each. Write each confirmed bible change right away, since the next round is assembled from the bible; it stays uncommitted until the session ends, and the summary lists it. Read back what `world-prompt` now assembles.

Done when the creator has confirmed or declined every change you proposed, and has heard the new prompt.

### 4. Run a round

Run `world-generate` for the piece, with its region, form and, for a derived form, `--from`. A live round can take several minutes, and the command gives up after 9 and runs the round manually: allow it 10 minutes to finish. Live, it saves the generated images in the round's folder: look at them, and show the creator their paths. Manual, give the creator what it prints, and wait for them to bring the images back into the round's folder. Look at the images with the creator: what works, what doesn't. If something should change, go back to step 3.

Done when the creator has said the piece is settled, and named the image: a baseline or a round's.

### 5. Confirm and lock

End the session as `agents/scribe.md` says: the summary lists the bible changes, the visual gaps to open, and the piece to lock (its name, subject, form, region and image), or that nothing is locked today. Ask the creator for the name if they haven't given one. Once they confirm, run `world-lock` for the image, with the piece's subject, region, form and `--from`.

Done when the creator has confirmed the summary, `world-lock` has exited 0 (unless nothing is locked), and `world-check` passes.
