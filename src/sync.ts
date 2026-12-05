import { checkWorld } from "./check.js";
import { exec, mustRun } from "./exec.js";
import { type Comment, type Issue, ghUser, lastMark, listIssues, requireRepo, unsynced } from "./issues.js";
import type { ProblemCode } from "./problems.js";
import { PURPOSE_FILE } from "./purpose.js";
import { TOOL_TRAILER, commentMark, toolTrailer } from "./tool-marks.js";
import { loadWorldTypes } from "./world-types.js";

const git = (worldDir: string, args: string[], what: string) => mustRun("git", ["-C", worldDir, ...args], what);

/** Where the last sync (or the publish) ended: the last commit with the tool's trailer, else the first commit. */
export function lastToolCommit(worldDir: string): string {
  const marked = git(worldDir, ["log", "-1", "--format=%H", `--grep=^${TOOL_TRAILER}:`], "read the history").trim();
  return marked || git(worldDir, ["rev-list", "--max-parents=0", "HEAD"], "read the history").trim().split("\n")[0];
}

export interface HandEdit {
  file: string;
  change: "added" | "modified" | "deleted";
}

/** NUL-separated git output, so no file name needs unquoting. */
const fields = (text: string) => text.split("\0").filter((f) => f !== "");

/** Canon files and PURPOSE.md changed since the tool's last commit: in later commits, uncommitted, or new. */
export function handEdits(worldDir: string): HandEdit[] {
  const since = lastToolCommit(worldDir);
  const { types } = loadWorldTypes(worldDir);
  const watched = (file: string) => file === PURPOSE_FILE || (file.endsWith(".md") && types.some((t) => file.startsWith(`${t.folder}/`)));
  const changes = new Map<string, HandEdit["change"]>();
  const diff = fields(git(worldDir, ["diff", "-z", "--name-status", "--no-renames", since], "list changes"));
  for (let i = 0; i + 1 < diff.length; i += 2) {
    changes.set(diff[i + 1], diff[i] === "A" ? "added" : diff[i] === "D" ? "deleted" : "modified");
  }
  for (const path of fields(git(worldDir, ["ls-files", "-z", "--others", "--exclude-standard"], "list new files"))) changes.set(path, "added");
  return [...changes].filter(([file]) => watched(file)).map(([file, change]) => ({ file, change })).sort((a, b) => a.file.localeCompare(b.file));
}

/** Take in what was pushed elsewhere (an edit on GitHub, another machine), so it counts as a hand edit. */
function catchUp(worldDir: string): void {
  git(worldDir, ["fetch", "-q", "origin"], "fetch from GitHub");
  const upstream = exec("git", ["-C", worldDir, "rev-parse", "-q", "--verify", "@{u}"]);
  if (upstream.status !== 0) return;
  const behind = git(worldDir, ["rev-list", "--count", "HEAD..@{u}"], "compare with GitHub").trim();
  if (behind !== "0") git(worldDir, ["merge", "-q", "--ff-only", "@{u}"], "take in the changes on GitHub (pull them by hand, then sync again)");
}

export interface Inbox {
  /** The tool's last commit: hand edits are counted from here. */
  since: string;
  /** Issues the creator has commented on since the tool last marked them: their answers. */
  answers: (Issue & { comments: Comment[] })[];
  /** Issues the creator closed since the last sync without a word: nothing to write, but worth asking about. */
  closed_unanswered: { number: number; title: string; url: string }[];
  hand_edits: HandEdit[];
}

/** What a sync must process: the creator's new answers on issues, and canon edited by hand. */
export function readInbox(worldDir: string): Inbox {
  const repo = requireRepo(worldDir);
  catchUp(worldDir);
  const since = lastToolCommit(worldDir);
  const sinceDate = git(worldDir, ["log", "-1", "--format=%cI", since], "read the history").trim();
  const creator = ghUser();
  const all = listIssues(repo);
  const answers = all.flatMap((issue) => {
    const fresh = unsynced(issue, creator);
    return fresh.length ? [{ ...issue, comments: fresh }] : [];
  });
  const closed_unanswered = all
    .filter((i) => i.state === "CLOSED" && i.closed_at !== null && Date.parse(i.closed_at) > Date.parse(sinceDate))
    .filter((i) => unsynced(i, creator).length === 0 && lastMark(i) !== "synced")
    .map(({ number, title, url }) => ({ number, title, url }));
  return { since, answers: answers.sort((a, b) => a.number - b.number), closed_unanswered, hand_edits: handEdits(worldDir) };
}

export interface CommitProblem {
  code: ProblemCode | "commit-unresolved-conflict" | "commit-unknown-issue" | "commit-no-answer";
  message: string;
  file?: string;
}

export type CommitResult = { problems: CommitProblem[] } | { committed: boolean; sha: string; url: string; issues: number[] };

const isSyncCommit = (worldDir: string, ref: string) => git(worldDir, ["log", "-1", "--format=%B", ref], "read the history").includes(toolTrailer("sync"));

/**
 * The sync's one commit. Refused while world-check fails, or when a listed issue has no new answer from
 * the creator or an unanswered continuity conflict. Otherwise commits everything (with the tool's
 * trailer, listing the issues), pushes, then comments the commit on each issue, drops its continuity
 * label and closes it. Safe to run again after a failure: an unpushed sync commit is reused, and issues
 * already linked are left alone.
 */
export function commitSync(worldDir: string, numbers: number[]): CommitResult {
  const check = checkWorld(worldDir);
  if (!check.ok) return { problems: check.problems };
  const repo = requireRepo(worldDir);
  const creator = ghUser();

  const byNumber = new Map(listIssues(repo).map((i) => [i.number, i]));
  const problems: CommitProblem[] = [];
  for (const n of numbers) {
    const issue = byNumber.get(n);
    if (!issue) problems.push({ code: "commit-unknown-issue", message: `#${n} isn't an issue of ${repo}.` });
    else if (lastMark(issue) === "continuity" && unsynced(issue, creator).length === 0) {
      problems.push({ code: "commit-unresolved-conflict", message: `#${n} has a continuity conflict the creator hasn't answered yet: leave it open.` });
    } else if (unsynced(issue, creator).length === 0) {
      problems.push({ code: "commit-no-answer", message: `#${n} has no answer from the creator since it was last synced: there is nothing of it to commit.` });
    }
  }
  if (problems.length) return { problems };

  git(worldDir, ["add", "-A"], "stage the changes");
  const staged = exec("git", ["-C", worldDir, "diff", "--cached", "--quiet"]).status !== 0;
  const upstream = exec("git", ["-C", worldDir, "rev-parse", "-q", "--verify", "@{u}"]);
  const unpushed = upstream.status === 0 && git(worldDir, ["rev-list", "--count", "@{u}..HEAD"], "compare with GitHub").trim() !== "0";
  const reuse = !staged && unpushed && isSyncCommit(worldDir, "HEAD");
  // An empty commit only moves the sync point: past hand edits the creator committed, or to link answers that changed nothing.
  const needed = staged || (!reuse && (numbers.length > 0 || handEdits(worldDir).length > 0));
  if (needed) {
    const listed = numbers.map((n) => `- #${n} ${byNumber.get(n)!.title}`);
    const subject = numbers.length ? `Sync: ${numbers.map((n) => `#${n}`).join(", ")}` : "Sync: hand edits";
    const message = [subject, ...(listed.length ? ["", ...listed] : []), "", toolTrailer("sync")].join("\n");
    git(worldDir, ["commit", "-q", "--allow-empty", "-m", message], "commit");
  }
  const sha = git(worldDir, ["rev-parse", "HEAD"], "read the commit").trim();
  const url = `https://github.com/${repo}/commit/${sha}`;
  if (!needed && !reuse) return { committed: false, sha, url, issues: [] };
  git(worldDir, ["push", "-q", "-u", "origin", "HEAD"], "push (if GitHub has newer commits, run world-inbox to take them in, then commit again)");

  for (const n of numbers) {
    const issue = byNumber.get(n)!;
    mustRun("gh", ["issue", "comment", String(n), "--repo", repo, "--body", `Written into canon in ${url}.\n\n${commentMark("synced", sha)}`], `comment on #${n}`);
    if (issue.labels.includes("continuity")) mustRun("gh", ["issue", "edit", String(n), "--repo", repo, "--remove-label", "continuity"], `unlabel #${n}`);
    if (issue.state === "OPEN") mustRun("gh", ["issue", "close", String(n), "--repo", repo, "--reason", "completed"], `close #${n}`);
  }
  return { committed: true, sha, url, issues: numbers };
}
