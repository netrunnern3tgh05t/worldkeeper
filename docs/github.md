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

## world-conflict

```sh
world-conflict [world-dir] <conflict.yaml> [--json]
```

Raises a continuity conflict, as the continuity reviewer finds it, assigned to the gh user (the creator) and labelled `continuity`. With `issue`, it reopens that issue, labels and assigns it, and comments; with `title` instead, it opens a new issue.

```yaml
issue: 12                  # or title: "..." for a change that answered no issue
change: What the change said, and where it came from.
conflicts:                 # at least one
  - file: places/Greyhaven.md          # canon
    quote: The only harbour that ships can find by night.
  - issue: 9                           # or another answer in the same change
    quote: Greyhaven's lights never go out.
fixes:                     # 2 or 3
  - Keep the harbour.
  - Drop the harbour.
```

Every quote must be in its source word for word (line breaks, spacing and `>` callout markers aside): a file inside the world, or an issue's body and comments. In a git world, a file quote must be in the committed file: canon is what's committed, and the change under review isn't. On a reopened issue, the comment is posted first, so the issue is never reopened without its explanation. Otherwise nothing is posted, and it exits 1 with `problems`: `conflict-invalid-file`, `conflict-missing-change`, `conflict-missing-issue-or-title`, `conflict-no-quotes`, `conflict-file-missing`, `conflict-quote-not-found`, `conflict-fixes-count`. Exit 2: a usage error, no GitHub remote, or GitHub refused. With `--json`, success prints `{ "ok": true, "number", "url", "reopened" }`.

## Syncing: world-inbox, world-commit, world-gap

The `world-sync` skill drives these; each prints its usage with `--help`.

**How the tool marks its own work.** Its commits end with a `World-Tool: publish` or `World-Tool: sync` trailer, and its issue comments end with an invisible `<!-- world-tool:synced <sha> -->` or `<!-- world-tool:continuity -->`. Everything else is the creator's.

```sh
world-inbox [world-dir] [--json]
```

What a sync must process. It first fetches and fast-forwards to what's on GitHub, so an edit made on GitHub or another machine counts as a hand edit (if the histories have diverged, it stops: pull by hand). Then:
- `answers`: the issues the creator (the gh user) has commented on since the tool last marked them, with their question, state, labels and those comments. Other people's comments aren't answers.
- `closed_unanswered`: issues closed since the last sync without a word from the creator.
- `hand_edits`: the canon files and `PURPOSE.md` changed since the tool's last commit, whether in later commits, uncommitted or new. A world published before the tool marked its commits counts from its first commit.

An answer the sync leaves (unclear, or still in conflict) stays in the inbox until it's committed.

```sh
world-commit [world-dir] [--issues 3,5] [--json]
```

The sync's one commit. It exits 1 and commits nothing while `world-check` fails, or when a listed issue doesn't exist (`commit-unknown-issue`), has no new answer from the creator (`commit-no-answer`), or holds a continuity conflict they haven't answered, marked in a comment or in a new issue's body (`commit-unresolved-conflict`). Otherwise it stages everything in the world (`.gitignore` keeps out what shouldn't go), commits (`Sync: #3, #5`, the issues' titles, the trailer), pushes, then on each issue comments the commit's link, removes `continuity` and closes it.

It commits only when there is something to commit, or when the sync point must move: past hand edits the creator committed themselves, or to link answers that changed nothing. Run again after a failure, it reuses the unpushed sync commit, and an issue already linked is refused as having no new answer. Success prints `{ "ok": true, "committed", "sha", "url", "issues" }`.

```sh
world-gap [world-dir] <gap.yaml> [--json]
```

Opens a gap issue in the form [reference/gaps.md](../reference/gaps.md) describes, labelled `gap` (and `primary`), unless an issue with the gap's id is still in play: open, or closed with its answer not yet synced. A gap whose earlier issue was answered and synced, and which is open again, gets a new issue. Rewording a spark changes its id. It exits 1, posting nothing, when the id isn't a current `world-check gaps` candidate (`gap-unknown-candidate`), the question doesn't end in "?" (`gap-not-a-question`), `context` or `why` is missing (`gap-missing-context`, `gap-missing-why`), or an affected file isn't in the world (`gap-affected-missing`). Success prints `{ "ok": true, "number", "url", "created" }`.

## Labels

The skills' labels so far. Later skills add theirs to `WORLD_LABELS` in `src/github.ts`, and `world-publish` creates them in existing worlds when run again.

| Label | Meaning |
| ----- | ------- |
| `gap` | A question canon needs answered. |
| `continuity` | An answer that contradicts canon. |
| `primary` | A gap the primary medium needs answered: first on the agenda after `continuity`. See [reference/gaps.md](../reference/gaps.md). |

## Git LFS and ignored files

`world-scaffold` writes `.gitattributes` and `.gitignore`, and `world-check` reports when they lose a rule:

- LFS tracks `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.glb`, `*.gltf`, `*.obj`, `*.fbx` and `*.blend`. Missing tracking is `lfs-missing-tracking`.
- Git ignores `visual/iterations/` (scratch files from outside image generators) and `.env` (secrets: anything a creator's own tools keep beside the world). A missing rule is `ignore-missing-rule`. Obsidian's per-device workspace files are ignored too, but not required.

## Testing against GitHub

`npm run test:github` runs the GitHub tests against a throwaway private sandbox repo, which the tests create and delete. It needs:

- `gh` logged in with the `delete_repo` scope: `gh auth refresh -h github.com -s delete_repo`
- Git LFS installed.

`npm test` runs everything else, offline, and skips these.

## Sessions: world-session-start, world-agenda, world-commit --session

```
world-session-start [world-dir] [--json]
```

Starts the session log for the creator's today, `sessions/<YYYY-MM-DD>.md` (`-2`, `-3`... for later sessions that day), and prints its path. Its stamp line records the continuity conflicts open on GitHub as the session starts, each with how many times it has been raised. Session logs record how canon was decided; they aren't canon, `world-check` doesn't read them, and no type may use `sessions/`.

```
world-commit [world-dir] --session <log> [--issues 3,5] [--json]
```

A session's one commit, holding canon and the log, with the trailer `World-Tool: session` (so the next sync doesn't take the session's work for hand edits). Its issues were answered live, so they need no comment from the creator, but the log must cite each as `#N` (else `commit-no-answer`). Each gets a comment linking the session log and the commit, and is closed. A continuity conflict open when the session started may be settled in it; one raised during the session, or raised again on the same issue, is refused, `commit-unresolved-conflict`. A log that isn't directly in `sessions/` or wasn't started by `world-session-start` is refused, `commit-session-invalid`.

```
world-agenda [world-dir] [--json]
```

What a session works through, in the order [reference/gaps.md](../reference/gaps.md) gives, each group by number. An open conflict is an open issue the tool last marked as one, or labelled `continuity`; a quiet spark is one whose gap issue isn't open, or closed with its answer awaiting a sync. Each item has its `kind` (`continuity`, `primary-gap`, `gap`, `spark`) and `question`; an issue its `number`, `url` and `detail` (what the creator needs to take it up: for a conflict, the text of its latest raising, with its quotes and fixes; for a gap, its body); a spark its `file` and candidate `id`.
