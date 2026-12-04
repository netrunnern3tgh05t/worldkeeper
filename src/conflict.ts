import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { parse } from "yaml";
import { exec } from "./exec.js";
import { githubRepoOf, isOwnRepo } from "./github.js";
import { isFilledString } from "./values.js";

/** A continuity conflict, as the reviewer reports it: what the change said, the canon it contradicts, and the ways out. */
export interface Conflict {
  /** The issue the change answered: reopened. Without one, a new issue is opened under `title`. */
  issue?: number;
  title?: string;
  /** What the change said, and where it came from. */
  change: string;
  /** What the change contradicts: canon (a committed file), or another answer (an issue's text). */
  conflicts: Citation[];
  /** 2-3 possible fixes, for the creator to choose from. */
  fixes: string[];
}

export type Citation = { file: string; quote: string } | { issue: number; quote: string };

export type ConflictProblemCode =
  | "conflict-invalid-file"
  | "conflict-missing-change"
  | "conflict-missing-issue-or-title"
  | "conflict-no-quotes"
  | "conflict-file-missing"
  | "conflict-quote-not-found"
  | "conflict-fixes-count";

export interface ConflictProblem {
  code: ConflictProblemCode;
  message: string;
}

export class GitHubError extends Error {}

/** Quotes match whatever the line breaks, spacing and callout markers ("> ") around them. */
const flatten = (text: string) => text.replace(/^[ \t]*(?:>[ \t]?)+/gm, "").replace(/\s+/g, " ").trim();

/**
 * A canon file's text. In a git world, canon is what's committed: the change under review is
 * uncommitted, so a quote from it can't pass as canon. Elsewhere, the file as it is.
 */
function canonText(worldDir: string, file: string): string | undefined {
  const path = resolve(worldDir, file);
  if (!path.startsWith(resolve(worldDir) + sep)) return undefined;
  if (isOwnRepo(worldDir) && exec("git", ["-C", worldDir, "rev-parse", "--verify", "-q", "HEAD"]).status === 0) {
    const committed = exec("git", ["-C", worldDir, "show", `HEAD:${file}`]);
    return committed.status === 0 ? committed.stdout : undefined;
  }
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

/** An issue's body and comments: where another answer in the same change came from. */
function issueText(worldDir: string, issue: number): string | undefined {
  const repo = githubRepoOf(worldDir);
  if (!repo) return undefined;
  const view = exec("gh", ["issue", "view", String(issue), "--repo", repo, "--json", "body,comments", "--jq", "[.body, .comments[].body] | join(\"\\n\")"]);
  return view.status === 0 ? view.stdout : undefined;
}

/** Read and check a conflict file. A conflict is posted only when every quote really is in the canon file it cites. */
export function readConflict(worldDir: string, path: string): { conflict: Conflict } | { problems: ConflictProblem[] } {
  let data: unknown;
  try {
    data = parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { problems: [{ code: "conflict-invalid-file", message: `${path} can't be read as YAML: ${String(error).split("\n")[0]}` }] };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { problems: [{ code: "conflict-invalid-file", message: `${path} must be a YAML mapping with change, conflicts and fixes.` }] };
  }
  const input = data as Record<string, unknown>;
  const problems: ConflictProblem[] = [];
  const problem = (code: ConflictProblemCode, message: string) => problems.push({ code, message });

  if (!isFilledString(input.change)) problem("conflict-missing-change", `"change" must say what the change said and where it came from.`);
  const issue = Number.isInteger(input.issue) && (input.issue as number) > 0 ? (input.issue as number) : undefined;
  if (!issue && !isFilledString(input.title)) problem("conflict-missing-issue-or-title", `give "issue" (the issue the change answered) or "title" (for a new issue).`);

  const conflicts = Array.isArray(input.conflicts) ? input.conflicts : [];
  if (conflicts.length === 0) problem("conflict-no-quotes", `"conflicts" must list at least one { file, quote } from canon.`);
  let canon: string | undefined;
  for (const c of conflicts) {
    const { file, quote, issue: answer } = (c ?? {}) as Record<string, unknown>;
    if (Number.isInteger(answer) && isFilledString(quote) && file === undefined) {
      const text = issueText(worldDir, answer as number);
      if (text === undefined) problem("conflict-file-missing", `issue #${answer} can't be read.`);
      else if (!flatten(text).includes(flatten(quote))) problem("conflict-quote-not-found", `issue #${answer} doesn't contain the quote "${quote}". Quote the answer word for word.`);
    } else if (!isFilledString(file) || !isFilledString(quote) || flatten(quote) === "") {
      problem("conflict-no-quotes", `each conflict needs a "quote", and a "file" (canon) or an "issue" (another answer).`);
    } else if ((canon = canonText(worldDir, file)) === undefined) {
      problem("conflict-file-missing", `${file} isn't in the world's canon.`);
    } else if (!flatten(canon).includes(flatten(quote))) {
      problem("conflict-quote-not-found", `${file} doesn't contain the quote "${quote}". Quote canon word for word.`);
    }
  }
  const fixes = Array.isArray(input.fixes) ? input.fixes.filter(isFilledString) : [];
  if (fixes.length < 2 || fixes.length > 3) problem("conflict-fixes-count", `"fixes" must offer 2 or 3 possible fixes; it has ${fixes.length}.`);

  if (problems.length) return { problems };
  return {
    conflict: {
      ...(issue ? { issue } : { title: (input.title as string).trim() }),
      change: (input.change as string).trim(),
      conflicts: conflicts.map((c): Citation => (c.file === undefined ? { issue: c.issue, quote: c.quote.trim() } : { file: c.file, quote: c.quote.trim() })),
      fixes,
    },
  };
}

/** The issue text: why nothing was written, the change, the canon it contradicts, and the fixes. */
export function conflictBody(c: Conflict): string {
  const blockquote = (text: string) => text.split("\n").map((l) => `> ${l}`).join("\n");
  const link = (file: string) => `[${file}](../blob/HEAD/${file.split("/").map(encodeURIComponent).join("/")})`;
  return `**This change contradicts canon, so none of it was written to canon.**

**The change**

${blockquote(c.change)}

**What it contradicts**

${c.conflicts.map((q) => `${"file" in q ? link(q.file) : `The answer in #${q.issue}`}:\n\n${blockquote(q.quote)}`).join("\n\n")}

**Possible fixes**

${c.fixes.map((f, i) => `${i + 1}. ${f}`).join("\n")}

Reply with the fix you choose (or another one) in a comment, then close the issue. The next sync applies it.`;
}

const gh = (args: string[], what: string) => {
  const result = exec("gh", args);
  if (result.status !== 0) throw new GitHubError(`can't ${what}: ${(result.stderr || result.stdout).trim()}`);
  return result.stdout.trim();
};

/**
 * Raise the conflict on GitHub, assigned to the creator (the gh user) and labelled continuity: reopen
 * the source issue with a comment, or open a new issue.
 */
export function raiseConflict(worldDir: string, c: Conflict): { number: number; url: string; reopened: boolean } {
  const repo = githubRepoOf(worldDir);
  if (!repo) throw new GitHubError("the world has no GitHub remote. Run world-publish first.");
  const body = conflictBody(c);
  if (c.issue === undefined) {
    const url = gh(["issue", "create", "--repo", repo, "--title", c.title!, "--label", "continuity", "--assignee", "@me", "--body", body], "open the issue");
    const created = url.split("\n").pop()!;
    return { number: Number(created.split("/").pop()), url: created, reopened: false };
  }
  const n = String(c.issue);
  const [state, url] = gh(["issue", "view", n, "--repo", repo, "--json", "state,url", "--jq", ".state, .url"], `read issue #${n}`).split("\n");
  const issue = { state, url };
  // The explanation first: an issue reopened without it would leave the creator guessing.
  gh(["issue", "comment", n, "--repo", repo, "--body", body], `comment on issue #${n}`);
  if (issue.state !== "OPEN") gh(["issue", "reopen", n, "--repo", repo], `reopen issue #${n}`);
  gh(["issue", "edit", n, "--repo", repo, "--add-label", "continuity", "--add-assignee", "@me"], `label and assign issue #${n}`);
  return { number: c.issue, url: issue.url, reopened: true };
}
