import { checkWorld } from "./check.js";
import { exec, mustRun } from "./exec.js";
import { basename } from "node:path";
import { type Comment, type Issue, blobLink, continuityMarks, ghUser, lastMark, listIssues, requireRepo, unsynced } from "./issues.js";
import { SESSIONS_FOLDER } from "./layout.js";
import { type Session, readSession } from "./session.js";
import type { ProblemCode } from "./problems.js";
import { PURPOSE_FILE } from "./purpose.js";
import { TOOL_TRAILER, commentMark, toolTrailer } from "./tool-marks.js";
import { STYLE_BIBLE } from "./visual.js";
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

/** Canon files, the style bible and PURPOSE.md changed since the tool's last commit: in later commits, uncommitted, or new. */
export function handEdits(worldDir: string): HandEdit[] {
  const since = lastToolCommit(worldDir);
  const { types } = loadWorldTypes(worldDir);
  const watched = (file: string) => file === PURPOSE_FILE || file === STYLE_BIBLE || (file.endsWith(".md") && types.some((t) => file.startsWith(`${t.folder}/`)));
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
  code: ProblemCode | "commit-unresolved-conflict" | "commit-unknown-issue" | "commit-no-answer" | "commit-session-invalid";
  message: string;
  file?: string;
}

export type CommitResult = { problems: CommitProblem[] } | { committed: boolean; sha: string; url: string; issues: number[] };

/** What sets a sync's commit apart from a session's: which issues it may close, and how it says so. */
interface CommitKind {
  trailer: "sync" | "session";
  /** Why the issue can't be closed by this commit, if it can't. */
  refusal(issue: Issue): CommitProblem | undefined;
  subject(numbers: number[]): string;
  /** The comment's opening, before "in <commit url>". */
  said: string;
}

const unresolved = (n: number): CommitProblem => ({ code: "commit-unresolved-conflict", message: `#${n} has a continuity conflict the creator hasn't answered yet: leave it open.` });
const issueList = (numbers: number[]) => numbers.map((n) => `#${n}`).join(", ");

/** A sync closes the issues the creator answered on GitHub since the last sync. */
function syncKind(creator: string): CommitKind {
  return {
    trailer: "sync",
    refusal: (issue) => {
      if (unsynced(issue, creator).length) return undefined;
      if (lastMark(issue) === "continuity") return unresolved(issue.number);
      return { code: "commit-no-answer", message: `#${issue.number} has no answer from the creator since it was last synced: there is nothing of it to commit.` };
    },
    subject: (numbers) => (numbers.length ? `Sync: ${issueList(numbers)}` : "Sync: canon edits"),
    said: "Written into canon",
  };
}

/**
 * A session closes the issues its log records as answered live. A conflict open when the session
 * started may be settled in it; one raised (or raised again) during the session may not.
 */
function sessionKind(session: Session, creator: string): CommitKind {
  const name = basename(session.path, ".md");
  return {
    trailer: "session",
    refusal: (issue) => {
      if (!new RegExp(`#${issue.number}\\b`).test(session.text)) {
        return { code: "commit-no-answer", message: `#${issue.number} isn't in the session log: record its answer there, or leave it out.` };
      }
      const settled = unsynced(issue, creator).length > 0 || session.conflicts.get(issue.number) === continuityMarks(issue);
      return lastMark(issue) === "continuity" && !settled ? unresolved(issue.number) : undefined;
    },
    subject: (numbers) => `Session ${name}${numbers.length ? `: ${issueList(numbers)}` : ""}`,
    said: `Answered in the session ${blobLink(session.path)}, and written into canon`,
  };
}

/**
 * The one commit of a sync, or of a session (`sessionPath`: its log). Refused while world-check fails,
 * or when a listed issue can't be closed (see syncKind and sessionKind). Otherwise commits everything
 * (with the tool's trailer, listing the issues), pushes, then comments the commit on each issue, drops
 * its continuity label and closes it. Safe to run again after a failure: an unpushed tool commit is
 * reused, and issues already linked are refused as having nothing new.
 */
export function commitCanon(worldDir: string, numbers: number[], sessionPath?: string): CommitResult {
  const check = checkWorld(worldDir);
  if (!check.ok) return { problems: check.problems };
  const session = sessionPath === undefined ? undefined : readSession(worldDir, sessionPath);
  if (sessionPath !== undefined && !session) {
    return { problems: [{ code: "commit-session-invalid", message: `${sessionPath} isn't a session log started by world-session-start in ${SESSIONS_FOLDER}/.` }] };
  }
  const repo = requireRepo(worldDir);
  const creator = ghUser();
  const kind = session ? sessionKind(session, creator) : syncKind(creator);

  const byNumber = new Map(listIssues(repo).map((i) => [i.number, i]));
  const problems = numbers.flatMap((n) => {
    const issue = byNumber.get(n);
    const problem = issue ? kind.refusal(issue) : { code: "commit-unknown-issue" as const, message: `#${n} isn't an issue of ${repo}.` };
    return problem ? [problem] : [];
  });
  if (problems.length) return { problems };

  git(worldDir, ["add", "-A"], "stage the changes");
  const staged = exec("git", ["-C", worldDir, "diff", "--cached", "--quiet"]).status !== 0;
  const upstream = exec("git", ["-C", worldDir, "rev-parse", "-q", "--verify", "@{u}"]);
  const unpushed = upstream.status === 0 && git(worldDir, ["rev-list", "--count", "@{u}..HEAD"], "compare with GitHub").trim() !== "0";
  const reuse = !staged && unpushed && git(worldDir, ["log", "-1", "--format=%B"], "read the history").includes(toolTrailer(kind.trailer));
  // An empty commit only moves the sync point: past hand edits the creator committed, or to link answers that changed nothing.
  const needed = staged || (!reuse && (numbers.length > 0 || handEdits(worldDir).length > 0));
  if (needed) {
    const listed = numbers.map((n) => `- #${n} ${byNumber.get(n)!.title}`);
    const message = [kind.subject(numbers), ...(listed.length ? ["", ...listed] : []), "", toolTrailer(kind.trailer)].join("\n");
    git(worldDir, ["commit", "-q", "--allow-empty", "-m", message], "commit");
  }
  const sha = git(worldDir, ["rev-parse", "HEAD"], "read the commit").trim();
  const url = `https://github.com/${repo}/commit/${sha}`;
  if (!needed && !reuse) return { committed: false, sha, url, issues: [] };
  git(worldDir, ["push", "-q", "-u", "origin", "HEAD"], "push (if GitHub has newer commits, run world-inbox to take them in, then commit again)");

  for (const n of numbers) {
    const issue = byNumber.get(n)!;
    mustRun("gh", ["issue", "comment", String(n), "--repo", repo, "--body", `${kind.said} in ${url}.\n\n${commentMark("synced", sha)}`], `comment on #${n}`);
    if (issue.labels.includes("continuity")) mustRun("gh", ["issue", "edit", String(n), "--repo", repo, "--remove-label", "continuity"], `unlabel #${n}`);
    if (issue.state === "OPEN") mustRun("gh", ["issue", "close", String(n), "--repo", repo, "--reason", "completed"], `close #${n}`);
  }
  return { committed: true, sha, url, issues: numbers };
}
