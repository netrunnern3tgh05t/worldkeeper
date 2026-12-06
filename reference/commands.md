# Running the tool's commands

The skills and agent roles call the tool's commands by name: `world-check`, `world-scaffold`, `world-preflight`, `world-publish`, `world-agents`, `world-motivators`, `world-conflict`, `world-inbox`, `world-commit`, `world-gap`, `world-session-start`, `world-agenda`, `world-seed`, `world-retro-pr`, `world-prompt`, `world-generate`, `world-lock`, `world-key`, `world-status`, `world-templates`. Each prints its usage with `--help`. `world-check gaps` lists the gap candidates that `reference/gaps.md` judges.

If the commands aren't on your PATH, install them as the tool's `README.md` says (its Install section). From a clone of the tool's repo, with `npm install` run in it, `npx --package <clone> <command>` works too.

Exit codes are shared: 0 means fine, 1 means problems were found (the output lists them), 2 means the command was used wrongly. With `--json`, read the `problems` list; each problem's `code` is stable, and `docs/world-check.md` and `docs/github.md` describe them.
