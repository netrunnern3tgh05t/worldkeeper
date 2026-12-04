# worldbuilding-tool

_Working name._ Agent tooling for building game, novel and TTRPG worlds into Obsidian world repos.

Work in progress: see the spec in issue #1.

## Commands

The package provides two commands:

- `world-scaffold <world-dir>` creates an empty world: the canon folders and a `PURPOSE.md` stub.
- `world-check [world-dir] [--json]` validates a world repo, with readable or machine-readable output.

The package isn't on npm yet. Until it is, run the commands from a clone of this repo:

```sh
npm install                                    # also builds dist/
npx --package /path/to/clone world-scaffold <world-dir>
npx --package /path/to/clone world-check <world-dir> --json
```

Once it is published, `npx --package worldbuilding-tool world-check` will work the same way.

`world-check`'s output format is documented in [docs/world-check.md](docs/world-check.md).

## Development

```sh
npm install
npm run typecheck
npm test   # builds, then runs every fixture test
```
