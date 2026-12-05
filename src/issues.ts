import { mustRun, StepError } from "./exec.js";
import { githubRepoOf } from "./github.js";
import { markedKind, type CommentKind } from "./tool-marks.js";

/** The world's GitHub repo as `owner/name`, or a StepError telling the creator to publish first. */
export function requireRepo(worldDir: string): string {
  const repo = githubRepoOf(worldDir);
  if (!repo) throw new StepError("the world has no GitHub remote. Run world-publish first.");
  return repo;
}

/** A markdown link from an issue to a file in the repo. */
export const blobLink = (file: string) => `[${file}](../blob/HEAD/${file.split("/").map(encodeURIComponent).join("/")})`;

export interface Comment {
  author: string;
  created_at: string;
  body: string;
}

export interface Issue {
  number: number;
  title: string;
  url: string;
  state: "OPEN" | "CLOSED";
  closed_at: string | null;
  labels: string[];
  body: string;
  comments: Comment[];
}

const lines = (text: string) => text.split("\n").filter(Boolean);

/** Every issue (not pull request), each with its comments: two paginated calls, whatever the number of issues. */
export function listIssues(repo: string): Issue[] {
  const comments = new Map<number, Comment[]>();
  for (const line of lines(
    mustRun("gh", ["api", "--paginate", `repos/${repo}/issues/comments?per_page=100`, "--jq", '.[] | {issue: (.issue_url | split("/") | last | tonumber), author: .user.login, created_at, body}'], "read the issue comments"),
  )) {
    const { issue, ...comment } = JSON.parse(line) as Comment & { issue: number };
    comments.set(issue, [...(comments.get(issue) ?? []), comment]);
  }
  return lines(
    mustRun(
      "gh",
      ["api", "--paginate", `repos/${repo}/issues?state=all&per_page=100`, "--jq", ".[] | select(.pull_request | not) | {number, title, url: .html_url, state, closed_at, labels: [.labels[].name], body}"],
      "list the issues",
    ),
  ).map((line) => {
    const i = JSON.parse(line) as Omit<Issue, "state" | "comments" | "body"> & { state: string; body: string | null };
    const own = (comments.get(i.number) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { ...i, state: i.state === "open" ? "OPEN" : "CLOSED", body: i.body ?? "", comments: own };
  });
}

const marks = (issue: Issue) => [issue.body, ...issue.comments.map((c) => c.body)].map(markedKind).filter((k) => k !== undefined);

/** The latest tool mark on an issue, its body counting as the first comment (a new continuity issue is marked there). */
export const lastMark = (issue: Issue): CommentKind | undefined => marks(issue).at(-1);

/** An open conflict: an open issue the tool last marked as a continuity conflict, or one labelled `continuity`. */
export const isOpenConflict = (issue: Issue) => issue.state === "OPEN" && (lastMark(issue) === "continuity" || issue.labels.includes("continuity"));

/** The text of the conflict's latest raising: the last comment carrying the continuity mark, else the body. */
export const latestConflict = (issue: Issue) => [issue.body, ...issue.comments.map((c) => c.body)].filter((b) => markedKind(b) === "continuity").at(-1) ?? issue.body;

/** How many times a continuity conflict has been raised on the issue: it grows when one is raised again. */
export const continuityMarks = (issue: Issue) => marks(issue).filter((k) => k === "continuity").length;

/** What the creator has said on an issue since the tool's last mark on it: their comments, nobody else's. */
export function unsynced(issue: Issue, creator: string): Comment[] {
  const marked = issue.comments.map((c, i) => (markedKind(c.body) === undefined ? -1 : i));
  return issue.comments.slice(Math.max(...marked, -1) + 1).filter((c) => c.author === creator);
}

/** The gh user: the creator, whose comments are answers. */
export const ghUser = () => mustRun("gh", ["api", "user", "--jq", ".login"], "read the gh user").trim();
