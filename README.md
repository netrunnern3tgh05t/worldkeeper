# worldbuilding-tool

_Working name._ Agent tooling for building game, novel and TTRPG worlds into Obsidian world repos.

Work in progress: see the spec in issue #1.

## Commands

The package provides these commands:

- `world-scaffold <world-dir>` creates an empty world: the canon folders, Templater templates and a `PURPOSE.md` stub.
- `world-templates [world-dir]` regenerates the templates after the world adds its own types.
- `world-publish <world-dir> [repo]` puts the world on GitHub as a private repo, with Git LFS and the ticket labels.
- `world-preflight [world-dir] [--json]` checks that the world's tickets can live on GitHub, and says how to fix it if not.
- `world-check [world-dir] [--json]` validates a world repo, with readable or machine-readable output.

The package isn't on npm yet. Until it is, run the commands from a clone of this repo:

```sh
npm install                                    # also builds dist/
npx --package /path/to/clone world-scaffold <world-dir>
npx --package /path/to/clone world-check <world-dir> --json
```

Once it is published, `npx --package worldbuilding-tool world-check` will work the same way.

`world-check`'s output format is documented in [docs/world-check.md](docs/world-check.md), the canon conventions (schema, secrets, sparks, texts) in [reference/canon.md](reference/canon.md), and the GitHub side in [docs/github.md](docs/github.md).

## Development

```sh
npm install
npm run typecheck
npm test              # builds, then runs every offline test
npm run test:github   # GitHub tests against a throwaway sandbox repo (see docs/github.md)
```
