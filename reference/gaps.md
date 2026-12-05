# Gaps

A **gap** is a question canon needs answered, tracked as a GitHub issue labelled `gap`. The creator answers it in a comment and closes it; the next sync writes the answer into canon. These rules decide which questions become gaps, how a gap issue reads, and their order. Skills that open, re-sort or answer gaps follow them.

## Candidates

`world-check gaps --json` lists the **candidates**: empty headings, hook dependencies, dangling links and sparks (the questions in each element's `> [!sparks]` callout), each with a stable `id`, its `reason`, its `hooks` and its `referenced_by`. `docs/world-check.md` in the tool's repo describes the output.

## The priority rule

A candidate becomes a gap issue only when at least one of these holds:

1. **The primary medium needs it.** Read `primary_medium` and `gap_priority_rule` in `PURPOSE.md`. The medium needs an answer when the work can't be made without it: a novel needs what its scenes will show, a tabletop RPG what the players will meet and do, a game what the player can see, reach or use, visual work what will be drawn. The creator's `gap_priority_rule` governs this rule: apply it as written, whether it widens or narrows what the medium needs.
2. **A story hook depends on it.** Its `hooks` list isn't empty: it belongs to a hook, conflict, mystery or cataclysm, or one links to it. For a spark, judge it: a hook can't play out without its answer.
3. **Canon references it.** Its `referenced_by` list isn't empty: another element links to the heading, or names the missing note. Every `dangling-link` qualifies.

Rules 2 and 3 apply whatever the `gap_priority_rule` says.

Every other candidate stays a **quiet prompt**: the empty heading stays in its file, the spark in its callout, and no issue is opened. Most empty template headings stay quiet; that's intended.

A gap the primary medium needs (rule 1) also gets the `primary` label.

## Spark promotion

A spark (reason `spark`) becomes a gap by the same rule, when the primary medium, a hook or other canon comes to depend on its answer. Promote it: open the gap issue with the spark as its question and the spark's `id`, then replace the spark in its callout with a fresh open question about the element.

## One issue per candidate

Every gap issue ends with its candidate's `id` in a comment: `<!-- gap: places/Greyhaven.md#History -->`. Before opening one, list all the world's issues, whatever their labels: `gh api --paginate "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/issues?state=all&per_page=100" --jq '.[].body'`, run in the world's folder. Skip the candidate when an issue, open or closed, already carries its `id`.

## The gap issue

Open it with `world-gap <gap-file>`: it checks the gap and writes the body below. Its usage (`world-gap --help`) gives the file's fields.

- **Title:** the question, ending in "?". Short enough to read in a list: "Who rules Greyhaven?"
- **Labels:** `gap`, plus `primary` under rule 1.
- **Body**, in this order:

```markdown
<The question, in a sentence or two, with what canon already says around it.>

**Why it matters:** <the rule that applies, linked: [PURPOSE.md](../blob/HEAD/PURPOSE.md) and what the primary medium needs; the hook, as [The Broken Treaty](../blob/HEAD/story/The%20Broken%20Treaty.md); or the elements that reference it.>

**I assumed:** <what you assumed to keep working, if you did: "Greyhaven is ruled by the Lantern Guild. Confirm, or tell me otherwise.">

**Affected canon:** [places/Greyhaven.md](../blob/HEAD/places/Greyhaven.md)

Answer in a comment, then close the issue. The next sync writes it into canon.

<!-- gap: places/Greyhaven.md#History -->
```

Leave out **I assumed** when you assumed nothing. An assumption lives only in the issue; canon keeps the question open until the creator answers. Encode spaces in links as `%20`.

## Re-sorting when PURPOSE changes

The gap order follows `PURPOSE.md`. When its `primary_medium`, `secondary_media`, `scope` or `gap_priority_rule` changes, re-judge every open gap and every quiet candidate by the priority rule:

- Add `primary` to each open gap the primary medium now needs, and remove it where it no longer does.
- Open a gap issue for each candidate that now qualifies.
- Leave open the gaps no rule supports any more; only the creator closes a gap unanswered. Comment on each one why it has dropped in priority.

## Order

Sessions work through the open questions in this order: open `continuity` issues first, then gaps labelled `primary`, then the other gaps, then quiet sparks (candidates with reason `spark` whose gap issue isn't in play), raised in conversation rather than as issues. `world-agenda` lists them in that order.
