# Skill evals

An eval runs a skill end to end, the way a creator would use it, and checks the world it leaves behind through the tool's own commands.

```sh
npm run eval -- evals/concepts/fog-treaty.yaml evals/concepts/glass-desert.yaml
```

For each concept file, the harness:

1. Makes a workspace holding a copy of the skill and `reference/`, and a separate private folder holding the creator's notes, the transcript and the command wrappers.
2. Runs the skill with a headless Claude Code session (`claude -p`), given the skill's plain markdown and none of your settings, MCP servers or memory. It may use the file tools, the tool's commands and `ask-creator "<message>"`, and nothing else: no other shell commands, no direct `gh`.
3. Answers through the **scripted creator**: a second, cheap headless Claude playing the person described in the concept, answering only from those notes. The agent's messages reach it as quoted data.
4. Checks the result against the concept's `expect` keys, and fails if the agent created any GitHub repo but the sandbox.
5. Deletes every sandbox repo (names starting `world-eval-`), whatever happened, Ctrl-C included. Both folders stay: the private one has `creator.json` (the transcript), `runner.json` and `report.md`.

It needs `gh` logged in with the `delete_repo` scope, Git LFS, and the `claude` CLI. Each run spends real tokens (about $0.20 per world-new concept with the defaults). Settings: `EVAL_MODEL` (default `sonnet`), `EVAL_CREATOR_MODEL` and `EVAL_JUDGE_MODEL` (default `haiku`), `EVAL_BUDGET_USD` (default 5, per concept), `EVAL_TIMEOUT_MIN` (default 30).

## Concept files

```yaml
skill: world-new          # the folder under skills/
creator: |                # who the creator is and everything they know
  ...
expect:                   # every key is optional
  published: true         # world-check, world-preflight, private repo, AGENTS.md rules
  min_exchanges: 3        # the agent really talked to the creator
  purpose: {primary_medium: novel}   # PURPOSE fields contain these texts
  generation: live
  motivator_ticket: false # true: the ticket is #1, labelled gap, the only issue. false: a motivator exists, no ticket
  canon_names: [treaty]   # each element's name contains one of these; [] means no elements
  min_elements: 1
  judge:                  # criteria a model judges from the notes, the conversation and the files
    - Every statement about the world comes from the creator.
```

The keys and their checks are in `src/eval/assertions.ts`: a later skill adds its keys there. Skills that start from an existing world, or run in a chain, will add a starting-world key when they need one.
