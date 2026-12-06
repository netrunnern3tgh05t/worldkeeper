# worldbuilding-tool

_Working name._ Agent tooling for building game, novel and TTRPG worlds into Obsidian world repos.

Work in progress: see the spec in issue #1.

## Install

The tool has two parts: the commands (a Node package) and the skills (plain markdown). Both need Node 20 or later and git; the GitHub side needs the [gh CLI](https://cli.github.com), logged in (`gh auth login`), and Git LFS.

Install the commands, which builds them (`--allow-git=root` lets npm 12 and later install from GitHub; older npm ignores it):

```sh
npm install -g --allow-git=root github:netrunnern3tgh05t/worldbuilding-tool
```

**In Claude Code**, add the repo as a plugin marketplace and install the plugin; its skills then start when you ask to work on a world, or by name (`/worldbuilding-tool:world`):

```
/plugin marketplace add netrunnern3tgh05t/worldbuilding-tool
/plugin install worldbuilding-tool@worldbuilding-tool
```

**With any other agent**, point it at [`llms.txt`](llms.txt) (raw: `https://raw.githubusercontent.com/netrunnern3tgh05t/worldbuilding-tool/main/llms.txt`): it lists every skill and role with its raw URL and purpose. The skills are plain markdown and need nothing Claude-only: where one starts a subagent, it says how to do the same work without one. `npm run llms` regenerates `llms.txt` after a skill or role changes, and the tests fail until it does.

## Start here

The `world` skill (`skills/world/SKILL.md`) is the way in: it finds where your world stands and runs the right skill next, one at a time (explore an idea, create the world, sync answers from GitHub, a live session, or the world's look), each in a subagent where the agent can start one.

## Commands

The package provides these commands:

- `world-status [folder] [--json]` says where a folder stands and which skill comes next: the `world` skill's routing (`--help` lists the states).
- `world-scaffold <world-dir>` creates an empty world: the canon folders, Templater templates and a `PURPOSE.md` stub.
- `world-templates [world-dir]` regenerates the templates after the world adds its own types.
- `world-publish <world-dir> [repo]` puts the world on GitHub as a private repo, with Git LFS and the ticket labels.
- `world-preflight [world-dir] [--json]` checks that the world's tickets can live on GitHub, and says how to fix it if not.
- `world-agents [world-dir]` rewrites the world's `AGENTS.md`: the rules for agents that make content from it; with a style bible, also `VISUAL.md`, how image agents assemble a prompt from it.
- `world-conflict <world-dir> <conflict.yaml>` raises a continuity conflict on GitHub: see [docs/github.md](docs/github.md).
- `world-inbox`, `world-commit`, `world-gap` read what a sync must process, make its one commit (or a session's), and open gap issues; `world-session-start` starts a session's log, and `world-agenda` lists what it works through: see [docs/github.md](docs/github.md).
- `world-seed <seed-doc> [--json]` checks a seed doc from `world-explore` against [reference/seed.md](reference/seed.md).
- `world-prompt [world-dir] "<subject>" [--region <name>] [--form <name>]` assembles an image prompt from the world's style bible: global + region + form + subject. See [reference/visual.md](reference/visual.md).
- `world-generate [world-dir] "<subject>" [--region] [--form] [--from <locked concept art>] [--ref <image>]...` starts an iteration round: it hands the assembled prompt to the world's generator, which in manual mode means printing it and where to drop the results (`visual/iterations/round-<n>/`, git-ignored).
- `world-key [world-dir]` is the API key wizard for live generation through Google's API, for the creator to run in their own terminal: it asks for the Google Gemini API key without showing it, checks it, and saves it in the world's git-ignored `.env`. Live generation through Antigravity or Codex (`image_generator` in `world.yaml`) uses the CLI you're logged into instead, with no key.
- `world-lock [world-dir] <image> --name <name> --subject "<subject>" [--region] [--form] [--from]` locks a settled image as a canon reference in `visual/references/`: the image (in Git LFS) and a note with its prompt.
- `world-retro-pr <proposal.yaml>` opens the retro's proposed change to the skills as a PR on the tool repo, on its own `retro/` branch: it never pushes to the default branch or merges.
- `world-motivators [world-dir] [--open-ticket]` lists the world's story hooks, conflicts, mysteries and cataclysms; with none, `--open-ticket` opens the "What makes this world worth exploring?" gap ticket.

The skills (in `skills/`) drive these commands in conversation with the creator: `world` is the way in and runs the others, `world-new` creates a world, `world-sync` writes answered tickets and hand edits into canon, `world-explore` explores an idea into a seed doc before any world exists, `world-session` runs a live creative session, `medium-visual` builds the visual style bible from canon and the creator's reference images, and `world-check` validates a world. Agent roles (in `agents/`) are plain markdown that skills run as subagents or follow: the `continuity-reviewer`, which reviews every write to canon before it is committed; the session's `sparring-partner` and `scribe`; and the `retro`, which ends every skill run and proposes skill changes as pull requests for you to review.
- `world-check [world-dir] [--fix] [--json]` validates a world repo, with readable or machine-readable output; `--fix` first repairs what is mechanical. `world-check gaps [world-dir]` lists the gap candidates.

`world-check`'s output format is documented in [docs/world-check.md](docs/world-check.md), the canon conventions (schema, secrets, sparks, texts) in [reference/canon.md](reference/canon.md), and the GitHub side in [docs/github.md](docs/github.md).

## Development

```sh
npm install
npm run typecheck
npm test              # builds, then runs every offline test
npm run test:github   # GitHub tests against a throwaway sandbox repo (see docs/github.md)
npm run eval -- evals/concepts/<concept>.yaml   # run a skill end to end (see evals/README.md)
```
