# Build the style bible

The `medium-visual` branch for building or refreshing the bible. Come back to `SKILL.md`'s step 4 when it's done.

### 1. Review the references

For each new reference image, one at a time: look at it, then ask the creator what they like about it, as `reference/visual.md` says. Record each confirmed quality, and the section it goes to, in the draft changes.

Done when every new reference has its confirmed qualities (or "nothing") in the draft changes.

### 2. Build the bible

With the creator, as the sparring partner, settle each part `reference/visual.md` names: the global look, a region for each faction or biome that looks distinct, the shape language, the named materials, and the concept art form, then any other form they want. Ask about each part in turn, those the references didn't touch included: the creator often has materials or shapes in mind that no image shows. Draft each prompt block from what they confirmed and canon says, and read it back to them. When a part needs a world fact canon doesn't settle, record it in the log as a visual gap, and leave that point open.

Done when you have asked the creator about every part, and they say the bible is complete for now.

### 3. Confirm and write

End the session as `agents/scribe.md` says: the summary lists the bible's sections as they'll be written, each reference note, and the visual gaps to open. Write the confirmed changes: the bible, and a note for each reviewed reference. Then run `world-prompt "<a subject from canon>" --region <a region>` and show the creator the prompt it assembles.

Done when the creator has confirmed the summary, its changes are written, and `world-check` passes.
