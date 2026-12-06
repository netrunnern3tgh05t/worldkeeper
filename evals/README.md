# Skill evals

An eval runs a skill or an agent role end to end, the way it is really used, and checks the world it leaves behind through the tool's own commands.

```sh
npm run eval -- evals/concepts/fog-treaty.yaml evals/concepts/glass-desert.yaml      # world-new
npm run eval -- evals/concepts/review-conflict.yaml evals/concepts/review-clean.yaml # continuity-reviewer
npm run eval -- evals/concepts/sync-answer.yaml evals/concepts/sync-conflict.yaml evals/concepts/sync-hand-edit.yaml # world-sync
```

For each concept file, the harness:

1. Makes a workspace holding a copy of the skills, the agent roles and `reference/`, and a separate private folder holding the creator's notes, the transcript and the command wrappers.
2. Runs the skill with a headless Claude Code session (`claude -p`), given the skill's plain markdown and none of your settings, MCP servers or memory. It may use the file tools, the tool's commands and `ask-creator "<message>"`, and nothing else: no other shell commands, no direct `gh`.
3. Answers through the **scripted creator**: a second, cheap headless Claude playing the person described in the concept, answering only from those notes. The agent's messages reach it as quoted data.
4. Checks the result against the concept's `expect` keys, and fails if the agent created any GitHub repo but the sandbox.
5. Deletes every sandbox repo (names starting `world-eval-`), whatever happened, Ctrl-C included. Both folders stay: the private one has `creator.json` (the transcript), `runner.jsonl` (the agent's stream), `tools.json` (its tool calls) and `report.md`. Eval runs never write to Claude Code's memory. The scripted creator also knows what it posted on the starting issues, and that the starting canon is its own.

It needs `gh` logged in with the `delete_repo` scope, Git LFS, and the `claude` CLI. Each run spends real tokens (about $0.30 per world-new concept with the defaults). Settings: `EVAL_MODEL` (default `sonnet`), `EVAL_CREATOR_MODEL` and `EVAL_JUDGE_MODEL` (default `sonnet`: with `haiku` the scripted creator strays from its notes and the judge from its own reasons too often), `EVAL_BUDGET_USD` (default 5, per concept), `EVAL_TIMEOUT_MIN` (default 30).

## Concept files

```yaml
skill: world-new          # the folder under skills/
creator: |                # who the creator is and everything they know
  ...
files: [tests/fixtures/seeds/fog-treaty-seed.md]  # optional: copied into the workspace (the working folder, unless the run starts from a world)
no_world: false           # true: the skill makes no world (world-explore); it writes in its working folder
expect:                   # every key is optional
  published: true         # world-check, world-preflight, private repo, AGENTS.md rules
  min_exchanges: 3        # the agent really talked to the creator
  purpose: {primary_medium: novel}   # PURPOSE fields contain these texts
  generation: live
  motivator_ticket: false # true: the ticket is #1, labelled gap, the only issue. false: a motivator exists, no ticket
  canon_names: [treaty]   # each element's name contains one of these; [] means no elements
  min_elements: 1
  judge:                  # criteria a model judges from the notes, the conversation (each message marked with whether canon had changed by then, for runs from a world), the files (canon and session logs) and the issues
    - Every statement about the world comes from the creator.
```

Quote a judge line that has `: ` or ` #` in it: YAML would read the first as a map and the second as the start of a comment, cutting the line short. The harness refuses a concept with either.

An agent role runs instead of a skill when the concept has `role` (a file in `agents/`) and `task` (what its caller would say; `{world}` stands for the world's folder) in place of `skill` and `creator`. It starts in the world's folder and may also use `git status`, `diff`, `show`, `log`, `restore` and `clean`, through a guarded git: it refuses flags that reach outside the repo (`-C`, `-c`, `--output`, `--no-index`...), runs with external diff tools and pagers off, and stops working if `.git/config` changes, since git would run whatever that file names.

`start` begins from an existing world rather than an empty folder:

```yaml
start:
  world: tests/fixtures/world-valid   # copied and published to the sandbox
  overlay: evals/fixtures/visual-world # copied over the world before publishing: part of its starting canon (or a list, in order)
  api_key: true                       # writes the environment's GEMINI_API_KEY into the world's ignored .env
  issues:                             # opened in order, as #1, #2...
    - { title: "...", body: "...", labels: [gap, primary], answer: "the creator's comment", closed: true }  # labels default to [gap]; continuity issues get the tool's mark
  change: evals/fixtures/harbour-dark # copied over the world and left uncommitted
```

A skill can start from `start` too (world-sync does): it then runs in the world's folder. Skills may also start subagents, for the roles they run. With `start`, a role's run also fails if it commits. Role keys: `verdict` (the report's last line, `Verdict: pass|conflict|blocked`), `world_check`, `change: kept|reverted` (kept: every file of the starting change is still changed), `canon_includes` / `canon_excludes` (texts some element must or no element may contain), `issues_unchanged`, `continuity_issue: {number, cites: [every file the comment must cite]}`. Sync keys: `synced: {issues: [...]}` (exactly one commit, with the tool's trailer and these issues, pushed; each issue closed with a link to it). Session keys: `session` (one session commit, after at most a sync's, pushed, holding the session log), `issues_closed` (closed with a link to the last commit), `sparks_replaced: {file, question}` (the answered spark gone, its callout as long as before) and `new_type` (a world type of its own, templated, with an element). For syncs and sessions: `issues_open` (still open), `gaps_opened: {primary}` (the run opened a gap issue, labelled `primary` if asked), `agents_current` (AGENTS.md, and VISUAL.md when there's a style bible, are what `world-agents` writes now, and committed), `history_excludes` (texts no commit of the run may contain) and `roles_run: [continuity-reviewer]` (the run started each role as a subagent, by its file). For the retro (with `tool_repo: true`, which makes the sandbox a copy of the tool's instructions): `retro_pr: true|false` (one PR from a `retro/` branch changing only `skills/`, `agents/` or `reference/`, or none; the default branch untouched; the verdict line matches). Skill runs set `WORLD_RETRO_DRY_RUN`, so a skill's retro writes its proposal to the private folder's `retro/` instead of opening a PR. For medium-visual: `style_bible: {min_regions, min_materials, forms}` (visual/Style Bible.md committed and problem-free, with a global layer, at least these many regions and materials, these forms; `world-prompt` assembles global + region + form + subject from it; every image in `references/` has its note), and `locked_references: {new, forms, images}` (the run added this many locked references in `visual/references/`, of these forms, each note and its one image committed, the image stored in Git LFS and a copy of one of `images` (paths in the tool's repo), its prompt what `world-prompt` assembles now; nothing in `visual/iterations/` tracked). `live_images: true` (a round in `visual/iterations/` holds generated `image-<n>` files). Any run from `start`: `unchanged: [files]` (left as they were at the start, committed and in the folder). For the orchestrator (`skill: world`): `skills_run: [skill...]` (each skill started as a subagent, by its `SKILL.md`), `relayed: true` (the creator was asked only by the agent itself, never by a subagent, so subagents' questions were relayed), and `inline: true` (no subagent started), with `no_subagents: true` on the concept to take the subagent tools away. A concept with `requires_env: [VAR]` is skipped, saying so, when the environment lacks one of them (the Google live image eval needs `GEMINI_API_KEY`), and one with `requires_commands: [command]` when a command isn't installed (`visual-live-codex` needs `codex`, `visual-live-antigravity` needs `agy`, each logged in: they generate on the creator's own subscription); runs never pass the environment's key to the agent, deny it reading `.env`, keep `world-key` (the creator's command) off its allowed commands, and with `api_key` fail if the key appears in the conversation, the tool calls or any commit. For world-new: `motivators: [{name, subtype}]` (story elements of those subtypes). For world-explore: `seed_doc: {min_motivators, min_questions}` (one seed doc in the working folder that `world-seed` accepts, and no world or repo made).

The keys and their checks are in `src/eval/assertions.ts`: a later skill adds its keys there.

## Another agent: Antigravity

`npm run eval -- --agent antigravity evals/concepts/explore-fragment.yaml` runs the skill with Google's Antigravity CLI (`agy`) instead of Claude Code. It reads the tool's copy from `llms.txt` onwards, as an agent reading the public repo would: it checks that the skills work for an agent other than Claude. `ask-creator` relays through files in the workspace's `.ask/` folder, answered by the scripted creator from outside.

`agy` approves its own tool calls in headless runs, even leaving its own sandbox, so by default it runs in a bubblewrap jail (`src/eval/antigravity.ts`): only the workspace and an eval-only home are writable, and the rest of your home, your GitHub credentials included, isn't there. Log it in once with `node dist/eval/antigravity.js login`. With `--no-jail` it runs as your own install, guarded only by its deny rules (no `gh`, `git`, network tools or `rm`; no reading credentials) and with no tokens in its environment. Either way only skills that make no world (`no_world: true`) run on it; the others are skipped.
