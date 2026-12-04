# A world repo on GitHub

Every world repo is a private GitHub repo. Its tickets (gaps and continuity conflicts) are GitHub issues, never local files.

## world-publish

```sh
world-publish <world-dir> [repo]
```

1. Makes the world folder a git repo (branch `main`) and turns on Git LFS for it.
2. If the repo has no commits, commits everything as "Create the world".
3. If it has no GitHub remote, creates the private repo `repo` (`name` under your account, or `owner/name`) with `gh` and pushes. If it already has one, pushes to it; `repo` can then be left out.
4. Creates or updates the world labels.

It stops before changing anything if `gh` isn't installed or logged in, Git LFS isn't installed, or `origin` points somewhere other than GitHub, and prints the fix. Exit 0 when done, 1 when a step fails, 2 for a usage error.

## world-preflight

```sh
world-preflight [world-dir] [--json]
```

Every skill that touches tickets runs this first. If it fails, the skill stops and shows the fix: it never falls back to local tickets. Exit 0 when ready, 1 when not, 2 for a usage error.

With `--json`, stdout holds one object: `{ "ok": boolean, "repo"?: "owner/name", "problems": [{ "code", "message", "fix" }] }`. `fix` says exactly what to run or do.

| Code | Meaning |
| ---- | ------- |
| `gh-missing` | The GitHub CLI isn't installed. |
| `gh-unauthenticated` | `gh` isn't logged in to github.com. |
| `git-lfs-missing` | Git LFS isn't installed. |
| `no-github-remote` | The world folder isn't the top of its own git repo, or its `origin` remote is missing or not on github.com. |
| `labels-missing` | The repo lacks one or more world labels. |
| `labels-unreadable` | The repo's labels can't be listed: it may not exist, or you can't open it. |

## Labels

The skills' labels so far. Later skills add theirs to `WORLD_LABELS` in `src/github.ts`, and `world-publish` creates them in existing worlds when run again.

| Label | Meaning |
| ----- | ------- |
| `gap` | A question canon needs answered. |
| `continuity` | An answer that contradicts canon. |

## Git LFS and ignored files

`world-scaffold` writes `.gitattributes` and `.gitignore`, and `world-check` reports when they lose a rule:

- LFS tracks `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.glb`, `*.gltf`, `*.obj`, `*.fbx` and `*.blend`. Missing tracking is `lfs-missing-tracking`.
- Git ignores `visual/iterations/` (scratch files from outside image generators) and `.env` (API keys). A missing rule is `ignore-missing-rule`. Obsidian's per-device workspace files are ignored too, but not required.

## Testing against GitHub

`npm run test:github` runs the GitHub tests against a throwaway private sandbox repo, which the tests create and delete. It needs:

- `gh` logged in with the `delete_repo` scope: `gh auth refresh -h github.com -s delete_repo`
- Git LFS installed.

`npm test` runs everything else, offline, and skips these.
