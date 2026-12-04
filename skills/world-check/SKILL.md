---
name: world-check
description: Validate a world repo and report its problems. Use when asked to check, validate or lint a world repo, or before committing changes to one.
---

# world-check

Placeholder skill: the other skills arrive in later releases.

Run the validator from the world repo's root. `<tool-repo>` is the path to a clone of this tool's repo, with `npm install` already run in it. The package isn't on npm yet.

```sh
npx --package <tool-repo> world-check . --json
```

- Exit code 0: the world is valid.
- Exit code 1: problems were found. Each entry in `problems` has a `code`, a `file`, an optional `field`, an optional `line` and a `message`.
- Exit code 2: the command was used wrongly (for example, the path is not a directory).

Report each problem to the user in plain words. Don't fix canon content yourself: the creator decides what goes into the world.

The output format and every problem code are documented in `docs/world-check.md` in the tool repo. The canon conventions the checks enforce are in `reference/canon.md`.
