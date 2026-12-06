/**
 * Runs against real GitHub with a throwaway private sandbox repo, created and deleted here.
 * Needs gh logged in with the delete_repo scope, and Git LFS. Run with: npm run test:github
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { copyFixture, fixture, run, tempDir } from "./helpers.js";

const enabled = process.env.WORLD_GITHUB_TESTS === "1";
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8" }).trim();

/** GitHub's issue and comment listings catch up a moment after a change; wait until `ready` holds, as a later run would. */
function settle(ready: () => boolean) {
  for (let i = 0; i < 30 && !ready(); i++) execFileSync("sleep", ["1"]);
}
const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();

describe.skipIf(!enabled)("on GitHub, with a sandbox repo", () => {
  const owner = enabled ? gh("api", "user", "--jq", ".login") : "";
  const repo = `${owner}/world-tool-sandbox-${Date.now()}`;
  const world = join(tempDir(), "world");
  const exists = () => {
    try {
      gh("repo", "view", repo, "--json", "name");
      return true;
    } catch {
      return false;
    }
  };

  // Refuse to create a sandbox this run couldn't delete.
  beforeAll(() => {
    const status = execFileSync("gh", ["auth", "status", "--hostname", "github.com"], { encoding: "utf8" });
    if (!status.includes("delete_repo")) {
      throw new Error("gh lacks the delete_repo scope. Run: gh auth refresh -h github.com -s delete_repo");
    }
    execFileSync("git", ["lfs", "version"]);
  });

  // Delete the sandbox whatever happened, so no manual cleanup is ever needed.
  afterAll(() => {
    if (exists()) gh("repo", "delete", repo, "--yes");
    expect(exists()).toBe(false);
  }, 60_000);

  it("world-publish creates a private repo with the labels and pushes the first commit", () => {
    run("world-scaffold", [world]);
    copyFileSync(join(fixture("purpose-complete"), "PURPOSE.md"), join(world, "PURPOSE.md"));
    const result = run("world-publish", [world, repo.split("/")[1]]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    expect(JSON.parse(gh("repo", "view", repo, "--json", "visibility")).visibility).toBe("PRIVATE");
    const labels = JSON.parse(gh("label", "list", "--repo", repo, "--json", "name")).map((l: { name: string }) => l.name);
    expect(labels).toEqual(expect.arrayContaining(["gap", "continuity", "primary"]));
    expect(gh("api", `repos/${repo}/commits`, "--jq", "length")).toBe("1");
    expect(git(world, "rev-parse", "--abbrev-ref", "@{u}")).toBe("origin/main");
    expect(git(world, "rev-parse", "@{u}")).toBe(git(world, "rev-parse", "HEAD"));
  }, 120_000);

  it("tracks images with Git LFS", () => {
    writeFileSync(join(world, "references", "anchor.png"), Buffer.from("89504e470d0a1a0a", "hex"));
    git(world, "add", "references/anchor.png");
    git(world, "commit", "-q", "-m", "Lock a reference");
    git(world, "push", "-q");
    expect(git(world, "lfs", "ls-files", "--name-only")).toContain("references/anchor.png");
    // On GitHub the file itself is an LFS pointer, not the image.
    const stored = gh("api", `repos/${repo}/contents/references/anchor.png`, "--jq", ".content");
    expect(Buffer.from(stored, "base64").toString("utf8")).toMatch(/^version https:\/\/git-lfs\.github\.com\/spec\/v1/);
  }, 120_000);

  it("world-preflight passes on the published world", () => {
    const result = run("world-preflight", [world, "--json"]);
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, repo, problems: [] });
    expect(result.status).toBe(0);
  }, 60_000);

  it("world-preflight fails with a fix when a label is missing, and world-publish restores it", () => {
    gh("label", "delete", "gap", "--repo", repo, "--yes");
    const result = run("world-preflight", [world, "--json"]);
    expect(JSON.parse(result.stdout).problems).toEqual([
      expect.objectContaining({ code: "labels-missing", fix: expect.stringContaining("gh label create gap") }),
    ]);
    expect(result.status).toBe(1);

    expect(run("world-publish", [world]).status).toBe(0);
    expect(run("world-preflight", [world]).status).toBe(0);
  }, 120_000);

  it("world-motivators --open-ticket opens the motivator gap ticket once", () => {
    const first = run("world-motivators", [world, "--open-ticket", "--json"]);
    expect(first.status).toBe(1);
    const url = JSON.parse(first.stdout).ticket;
    expect(url).toMatch(/\/issues\/1$/);
    // GitHub's issue listing catches up a moment after a create; wait for it, as a later run would.
    for (let i = 0; i < 30 && gh("api", `repos/${repo}/issues?state=open`, "--jq", "length") === "0"; i++) {
      execFileSync("sleep", ["1"]);
    }
    expect(JSON.parse(run("world-motivators", [world, "--open-ticket", "--json"]).stdout).ticket).toBe(url);

    const issues = JSON.parse(gh("issue", "list", "--repo", repo, "--state", "all", "--json", "title,labels"));
    expect(issues).toEqual([
      { title: "What makes this world worth exploring?", labels: [expect.objectContaining({ name: "gap" })] },
    ]);
  }, 60_000);

  it("world-conflict opens a continuity issue assigned to the creator, quoting canon", () => {
    mkdirSync(join(world, "places"), { recursive: true });
    writeFileSync(join(world, "places", "Greyhaven.md"), "---\nname: Greyhaven\n---\n\nThe only harbour that ships can find by night.\n");
    git(world, "add", "places/Greyhaven.md");
    git(world, "commit", "-q", "-m", "Add Greyhaven");
    const input = join(tempDir(), "conflict.yaml");
    writeFileSync(
      input,
      JSON.stringify({
        title: "Greyhaven: harbour or beach?",
        change: "A hand edit says Greyhaven has no harbour.",
        conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour that ships can find by night." }],
        fixes: ["Keep the harbour.", "Drop the harbour."],
      }),
    );
    const result = run("world-conflict", [world, input, "--json"]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const { number, reopened } = JSON.parse(result.stdout);
    expect(reopened).toBe(false);

    const issue = JSON.parse(gh("issue", "view", String(number), "--repo", repo, "--json", "state,labels,assignees,body"));
    expect(issue.state).toBe("OPEN");
    expect(issue.labels.map((l: { name: string }) => l.name)).toEqual(["continuity"]);
    expect(issue.assignees.map((a: { login: string }) => a.login)).toEqual([owner]);
    expect(issue.body).toContain("The only harbour that ships can find by night.");
    expect(issue.body).toContain("places/Greyhaven.md");
    expect(issue.body).toMatch(/1\. Keep the harbour\.\n2\. Drop the harbour\./);
  }, 60_000);

  it("world-conflict reopens an answered issue, labels and assigns it, and comments", () => {
    const url = gh("issue", "create", "--repo", repo, "--title", "Who rules Greyhaven?", "--label", "gap", "--body", "A question.");
    const number = url.split("/").pop()!;
    gh("issue", "close", number, "--repo", repo, "--comment", "Nobody: it has no harbour.");
    const input = join(tempDir(), "conflict.yaml");
    writeFileSync(
      input,
      JSON.stringify({
        issue: Number(number),
        change: "The answer says Greyhaven has no harbour.",
        conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour" }],
        fixes: ["Keep the harbour.", "Drop the harbour.", "Both: the harbour silted up."],
      }),
    );
    const result = run("world-conflict", [world, input, "--json"]);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, number: Number(number), url, reopened: true });

    const issue = JSON.parse(gh("issue", "view", number, "--repo", repo, "--json", "state,labels,assignees,comments"));
    expect(issue.state).toBe("OPEN");
    expect(issue.labels.map((l: { name: string }) => l.name).sort()).toEqual(["continuity", "gap"]);
    expect(issue.assignees.map((a: { login: string }) => a.login)).toEqual([owner]);
    expect(issue.comments.at(-1).body).toContain("The only harbour");
    expect(issue.comments.at(-1).body).toContain("3. Both: the harbour silted up.");
  }, 60_000);

  it("world-conflict quotes another answer by its issue, and refuses a quote that answer doesn't hold", () => {
    const url = gh("issue", "create", "--repo", repo, "--title", "Are Greyhaven's lights ever out?", "--label", "gap", "--body", "A question.");
    const answer = Number(url.split("/").pop());
    gh("issue", "comment", String(answer), "--repo", repo, "--body", "Greyhaven's lights never go out.");
    const conflict = (quote: string) => {
      const input = join(tempDir(), "conflict.yaml");
      writeFileSync(input, JSON.stringify({
        title: "Dark harbour or eternal lights?",
        change: "One answer says the harbour went dark.",
        conflicts: [{ issue: answer, quote }],
        fixes: ["Keep the lights.", "Keep the dark."],
      }));
      return run("world-conflict", [world, input, "--json"]);
    };
    expect(JSON.parse(conflict("The lights flicker.").stdout).problems.map((p: { code: string }) => p.code)).toEqual(["conflict-quote-not-found"]);
    const raised = conflict("Greyhaven's lights never go out.");
    expect(raised.stderr).toBe("");
    const { number } = JSON.parse(raised.stdout);
    expect(gh("issue", "view", String(number), "--repo", repo, "--json", "body", "--jq", ".body")).toContain(`The answer in #${answer}`);
  }, 60_000);

  it("world-inbox lists new answers and hand edits; world-commit commits, links and closes; then the inbox is empty", () => {
    // An answered gap: the creator comments and closes it.
    const url = gh("issue", "create", "--repo", repo, "--title", "Who lights the harbour?", "--label", "gap", "--body", "A question.");
    const number = Number(url.split("/").pop());
    gh("issue", "comment", String(number), "--repo", repo, "--body", "The Lantern Guild.");
    gh("issue", "close", String(number), "--repo", repo);
    settle(() => gh("api", `repos/${repo}/issues/comments?per_page=100`, "--jq", ".[].body").includes("The Lantern Guild.") &&
      gh("api", `repos/${repo}/issues?state=closed&per_page=100`, "--jq", ".[].number").split("\n").includes(String(number)));
    // Hand edits: a valid Greyhaven over the earlier tests' stub, and a new element, uncommitted.
    writeFileSync(join(world, "places", "Greyhaven.md"), "---\nname: Greyhaven\ntype: place\nsubtype: settlement\n---\n\n# Greyhaven\n\nThe only harbour that ships can find by night.\n\n> [!sparks]\n> - Who rules it?\n");
    // A new element, uncommitted.
    writeFileSync(join(world, "places", "Pier.md"), "---\nname: Pier\ntype: place\nsubtype: building\n---\n\n# Pier\n\n> [!sparks]\n> - Who built it?\n");
    // The style bible is canon too: a hand edit to it is one.
    mkdirSync(join(world, "visual"), { recursive: true });
    copyFileSync(join(fixture("visual-valid"), "visual", "Style Bible.md"), join(world, "visual", "Style Bible.md"));

    // world-status sends a world with answers waiting to world-sync first.
    expect(JSON.parse(run("world-status", [world, "--json"]).stdout)).toMatchObject({ state: "inbox", next: ["world-sync"] });

    const inbox = JSON.parse(run("world-inbox", [world, "--json"]).stdout);
    const answered = inbox.answers.find((a: { number: number }) => a.number === number);
    expect(answered).toMatchObject({ number, title: "Who lights the harbour?", state: "CLOSED", comments: [expect.objectContaining({ body: "The Lantern Guild." })] });
    // Earlier tests' issues: the continuity ones carry only tool comments or were answered before them.
    expect(inbox.hand_edits).toEqual(expect.arrayContaining([{ file: "places/Pier.md", change: "added" }, { file: "visual/Style Bible.md", change: "added" }]));

    const committed = run("world-commit", [world, "--issues", String(number), "--json"]);
    expect(committed.stderr).toBe("");
    expect(committed.status).toBe(0);
    const { sha } = JSON.parse(committed.stdout);
    expect(git(world, "rev-parse", "HEAD")).toBe(sha);
    expect(git(world, "rev-parse", "@{u}")).toBe(sha);
    expect(git(world, "log", "-1", "--format=%B")).toMatch(new RegExp(`#${number} Who lights the harbour\\?[\\s\\S]*World-Tool: sync`));
    const issue = JSON.parse(gh("issue", "view", String(number), "--repo", repo, "--json", "state,comments"));
    expect(issue.state).toBe("CLOSED");
    expect(issue.comments.at(-1).body).toContain(`/commit/${sha}`);

    const after = JSON.parse(run("world-inbox", [world, "--json"]).stdout);
    expect(after.answers.map((a: { number: number }) => a.number)).not.toContain(number);
    expect(after.hand_edits).toEqual([]);
    // world-status reports what world-inbox lists (earlier tests' issues may still wait in this repo):
    // with anything waiting it says sync; with nothing, the creator chooses a session or the world's look.
    const status = JSON.parse(run("world-status", [world, "--json"]).stdout);
    const numbers = (list: { number: number }[]) => list.map((i) => i.number);
    expect(status.waiting).toMatchObject({ answers: numbers(after.answers), closed_unanswered: numbers(after.closed_unanswered), hand_edits: [] });
    const waiting = after.answers.length + after.closed_unanswered.length > 0;
    expect(status).toMatchObject(waiting ? { state: "inbox", next: ["world-sync"] } : { state: "ready", next: ["world-session", "medium-visual"] });

    // Run again: nothing new is committed, and the issue isn't linked twice.
    const again = run("world-commit", [world, "--json"]);
    expect(JSON.parse(again.stdout)).toMatchObject({ ok: true, committed: false });
    expect(git(world, "rev-parse", "HEAD")).toBe(sha);
    const redo = run("world-commit", [world, "--issues", String(number), "--json"]);
    expect(JSON.parse(redo.stdout).problems.map((p: { code: string }) => p.code)).toEqual(["commit-no-answer"]);
  }, 120_000);

  it("world-inbox takes in canon edited on GitHub, and lists issues closed without an answer", () => {
    // An edit made elsewhere: a second clone commits and pushes.
    const other = join(tempDir(), "other");
    execFileSync("git", ["clone", "-q", `https://github.com/${repo}.git`, other]);
    writeFileSync(join(other, "places", "Greyhaven.md"), "---\nname: Greyhaven\ntype: place\nsubtype: settlement\n---\n\n# Greyhaven\n\nThe only harbour that ships can find by night. Its harbour wall is black stone.\n\n> [!sparks]\n> - Who rules it?\n");
    git(other, "add", "places/Greyhaven.md");
    git(other, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "Edit on another machine");
    git(other, "push", "-q");
    const url = gh("issue", "create", "--repo", repo, "--title", "Is it ever quiet?", "--label", "gap", "--body", "A question.");
    gh("issue", "close", url.split("/").pop()!, "--repo", repo);
    settle(() => gh("api", `repos/${repo}/issues?state=closed&per_page=100`, "--jq", ".[].html_url").split("\n").includes(url));

    const inbox = JSON.parse(run("world-inbox", [world, "--json"]).stdout);
    expect(inbox.hand_edits).toEqual([{ file: "places/Greyhaven.md", change: "modified" }]);
    expect(git(world, "rev-parse", "HEAD")).toBe(git(world, "rev-parse", "@{u}"));
    expect(inbox.closed_unanswered.map((i: { url: string }) => i.url)).toEqual([url]);
    expect(run("world-commit", [world, "--json"]).status).toBe(0); // moves the sync point past the edit
    expect(JSON.parse(run("world-inbox", [world, "--json"]).stdout).hand_edits).toEqual([]);
  }, 120_000);

  it("world-commit refuses to close an issue whose conflict is still unanswered, and closes it once answered", () => {
    const url = gh("issue", "create", "--repo", repo, "--title", "Is the harbour dark?", "--label", "gap", "--body", "A question.");
    const number = url.split("/").pop()!;
    gh("issue", "comment", number, "--repo", repo, "--body", "It went dark.");
    const input = join(tempDir(), "conflict.yaml");
    writeFileSync(input, JSON.stringify({ issue: Number(number), change: "It went dark.", conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour" }], fixes: ["a", "b"] }));
    expect(run("world-conflict", [world, input]).status).toBe(0);
    settle(() => gh("api", `repos/${repo}/issues?state=all&per_page=100`, "--jq", ".[].number").split("\n").includes(number));

    const refused = run("world-commit", [world, "--issues", number, "--json"]);
    expect(refused.status).toBe(1);
    expect(JSON.parse(refused.stdout).problems.map((p: { code: string }) => p.code)).toEqual(["commit-unresolved-conflict"]);
    expect(JSON.parse(run("world-inbox", [world, "--json"]).stdout).answers.map((a: { number: number }) => a.number)).not.toContain(Number(number));

    // A conflict opened as a new issue (its mark is in the body) can't be closed before it is answered either.
    const fresh = join(tempDir(), "fresh.yaml");
    writeFileSync(fresh, JSON.stringify({ title: "Dark or lit?", change: "A hand edit.", conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour" }], fixes: ["a", "b"] }));
    const opened = JSON.parse(run("world-conflict", [world, fresh, "--json"]).stdout).number;
    settle(() => gh("api", `repos/${repo}/issues?state=all&per_page=100`, "--jq", ".[].number").split("\n").includes(String(opened)));
    expect(JSON.parse(run("world-commit", [world, "--issues", String(opened), "--json"]).stdout).problems.map((p: { code: string }) => p.code)).toEqual([
      "commit-unresolved-conflict",
    ]);

    gh("issue", "comment", number, "--repo", repo, "--body", "Fix 1: keep the harbour lit.");
    expect(JSON.parse(run("world-inbox", [world, "--json"]).stdout).answers.find((a: { number: number }) => a.number === Number(number)).comments).toEqual([
      expect.objectContaining({ body: "Fix 1: keep the harbour lit." }),
    ]);
    const committed = run("world-commit", [world, "--issues", number, "--json"]);
    expect(committed.status).toBe(0);
    const issue = JSON.parse(gh("issue", "view", number, "--repo", repo, "--json", "state,labels"));
    expect(issue.state).toBe("CLOSED");
    expect(issue.labels.map((l: { name: string }) => l.name)).toEqual(["gap"]);
  }, 120_000);

  it("world-commit --session closes issues answered live, and a conflict from before the session, but not one raised during it", () => {
    const newIssue = (title: string) => gh("issue", "create", "--repo", repo, "--title", title, "--label", "gap", "--body", "A question.").split("/").pop()!;
    const raise = (issue: string) => {
      const input = join(tempDir(), "conflict.yaml");
      writeFileSync(input, JSON.stringify({ issue: Number(issue), change: "A change.", conflicts: [{ file: "places/Greyhaven.md", quote: "The only harbour" }], fixes: ["a", "b"] }));
      expect(run("world-conflict", [world, input]).status).toBe(0);
    };
    const answered = newIssue("Who leads the Guild?");
    const settled = newIssue("Is the harbour old?");
    const reraised = newIssue("Is the harbour deep?");
    raise(settled); // before the session: the session may settle it
    raise(reraised);
    const marked = () => gh("api", `repos/${repo}/issues/comments?per_page=100`, "--jq", '.[] | select(.body | contains("world-tool:continuity")) | .issue_url');
    const listed = () => gh("api", `repos/${repo}/issues?state=open&per_page=100`, "--jq", ".[].number").split("\n");
    settle(() => [settled, reraised].every((n) => listed().includes(n) && marked().split("\n").some((u) => u.endsWith(`/issues/${n}`))));
    const { path } = JSON.parse(run("world-session-start", [world, "--json"]).stdout);
    // Earlier tests may leave conflicts of their own open: the stamp lists every open one.
    const stamped = /session-started conflicts=(\S+)/.exec(readFileSync(join(world, path), "utf8"))?.[1] ?? "";
    expect(stamped.split(",")).toEqual(expect.arrayContaining([`${settled}:1`, `${reraised}:1`]));
    const disputed = newIssue("Is the harbour lit?");
    const unlogged = newIssue("Who rows the boats?");
    writeFileSync(join(world, path), readFileSync(join(world, path), "utf8") + `\n- **Decided:** Old Marrow leads the Guild. (#${answered})\n- **Decided:** the harbour is old. (#${settled})\n- **Decided:** it's lit. (#${disputed})\n- **Decided:** it's deep. (#${reraised})\n`);
    raise(disputed); // during the session: it stays open
    raise(reraised); // raised again during the session: it stays open too

    const codes = (issues: string) => JSON.parse(run("world-commit", [world, "--session", path, "--issues", issues, "--json"]).stdout).problems.map((p: { code: string }) => p.code);
    expect(codes(`${answered},${disputed},${unlogged},${reraised},${settled}`)).toEqual(["commit-unresolved-conflict", "commit-no-answer", "commit-unresolved-conflict"]);

    const committed = run("world-commit", [world, "--session", path, "--issues", `${answered},${settled}`, "--json"]);
    expect(committed.stderr).toBe("");
    const { sha } = JSON.parse(committed.stdout);
    expect(git(world, "log", "-1", "--format=%B")).toMatch(/World-Tool: session/);
    expect(git(world, "show", "--name-only", "--format=", sha)).toContain(path);
    const issue = JSON.parse(gh("issue", "view", answered, "--repo", repo, "--json", "state,comments"));
    expect(issue.state).toBe("CLOSED");
    expect(issue.comments.at(-1).body).toContain("Answered in the session");
    expect(issue.comments.at(-1).body).toContain(`/commit/${sha}`);
    expect(JSON.parse(gh("issue", "view", settled, "--repo", repo, "--json", "state,labels")).state).toBe("CLOSED");
    // The next sync doesn't take the session's work for hand edits.
    expect(JSON.parse(run("world-inbox", [world, "--json"]).stdout).hand_edits).toEqual([]);
  }, 120_000);

  it("world-agenda orders continuity issues, primary gaps, other gaps, then the quiet sparks", () => {
    const open = (title: string, labels: string[], body = "A question.") =>
      Number(gh("issue", "create", "--repo", repo, "--title", title, ...labels.flatMap((l) => ["--label", l]), "--body", body).split("/").pop());
    const gap = open("A plain gap?", ["gap"]);
    const primary = open("A primary gap?", ["gap", "primary"]);
    // The detail the creator settles a conflict from is its latest raising: the body first, then a comment raising it again.
    const conflict = open("A conflict", ["continuity"], "Canon says the harbour is lit.\n\nFixes:\n1. Keep it lit.\n\n<!-- world-tool:continuity -->");
    const reraised = "Raised again: the harbour is dark in places/Greyhaven.md.\n\nFixes:\n1. Keep it lit.\n2. Take the edit.\n\n<!-- world-tool:continuity -->";
    gh("issue", "comment", String(conflict), "--repo", repo, "--body", reraised);
    // A promoted spark is on the agenda as its issue, not again as a spark.
    const lookout = join(world, "places", "Lookout.md");
    writeFileSync(lookout, "---\nname: Lookout\ntype: place\nsubtype: building\n---\n\n# Lookout\n\n> [!sparks]\n> - Who keeps watch?\n> - What does it smell like?\n");
    const promoted = open("Who keeps watch?", ["gap"], "A question.\n\n<!-- gap: places/Lookout.md#spark:Who keeps watch? -->");
    const closed = open("A closed gap?", ["gap"]);
    gh("issue", "close", String(closed), "--repo", repo);
    const mine = [gap, primary, conflict, promoted];
    try {
      // GitHub's issue listing catches up a moment after a create; wait for it, as a later run would.
      const listed = () => JSON.parse(gh("api", `repos/${repo}/issues?state=all&per_page=100`, "--jq", "[.[].number]")) as number[];
      const commented = () => gh("api", `repos/${repo}/issues/comments?per_page=100`, "--jq", ".[].body").includes("Raised again");
      for (let i = 0; i < 30 && !([...mine, closed].every((n) => listed().includes(n)) && commented()); i++) execFileSync("sleep", ["1"]);

      const agenda = JSON.parse(run("world-agenda", [world, "--json"]).stdout) as { kind: string; number?: number; question: string; detail?: string }[];
      const order = ["continuity", "primary-gap", "gap", "spark"];
      const kinds = agenda.map((i) => i.kind);
      // Earlier tests leave issues of their own: the order of kinds, and these issues' kinds, are what matter.
      expect(kinds).toEqual([...kinds].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
      const kindOf = (n: number) => agenda.find((i) => i.number === n)?.kind;
      expect([conflict, primary, gap, promoted, closed].map(kindOf)).toEqual(["continuity", "primary-gap", "gap", "gap", undefined]);
      const sparks = agenda.filter((i) => i.kind === "spark").map((i) => i.question);
      expect(sparks).toContain("What does it smell like?");
      expect(sparks).not.toContain("Who keeps watch?");
      // What the creator needs to take each issue up: a conflict's latest raising, a gap's body.
      const detailOf = (n: number) => agenda.find((i) => i.number === n)?.detail;
      expect(detailOf(conflict)).toBe(reraised);
      expect(detailOf(primary)).toBe("A question.");
    } finally {
      rmSync(lookout);
      for (const n of mine) gh("issue", "close", String(n), "--repo", repo);
    }
  }, 180_000);

  it("world-gap opens a gap issue in the standard form, once", () => {
    mkdirSync(join(world, "story"), { recursive: true });
    writeFileSync(join(world, "places", "Greyhaven.md"), "---\nname: Greyhaven\ntype: place\nsubtype: settlement\n---\n\n# Greyhaven\n\nThe only harbour that ships can find by night.\n\n## History\n\n> [!sparks]\n> - Who rules it?\n");
    const input = join(tempDir(), "gap.yaml");
    writeFileSync(input, JSON.stringify({ id: "places/Greyhaven.md#History", question: "What is Greyhaven's history?", context: "Its history is empty.", why: "The novel opens there.", assumption: "It was founded by fishers.", affected: ["places/Greyhaven.md"], primary: true }));
    const first = run("world-gap", [world, input, "--json"]);
    expect(first.stderr).toBe("");
    const { number, created } = JSON.parse(first.stdout);
    expect(created).toBe(true);
    const issue = JSON.parse(gh("issue", "view", String(number), "--repo", repo, "--json", "title,labels,body"));
    expect(issue.title).toBe("What is Greyhaven's history?");
    expect(issue.labels.map((l: { name: string }) => l.name).sort()).toEqual(["gap", "primary"]);
    expect(issue.body).toContain("**Why it matters:** The novel opens there.");
    expect(issue.body).toContain("**I assumed:** It was founded by fishers.");
    expect(issue.body).toContain("<!-- gap: places/Greyhaven.md#History -->");

    for (let i = 0; i < 30 && !gh("api", `repos/${repo}/issues?state=all&per_page=100`, "--jq", ".[].body").includes("gap: places/Greyhaven.md#History"); i++) {
      execFileSync("sleep", ["1"]);
    }
    expect(JSON.parse(run("world-gap", [world, input, "--json"]).stdout)).toMatchObject({ number, created: false });
  }, 120_000);

  it("world-preflight says when it can't read a repo's labels, rather than calling them missing", () => {
    const orphan = copyFixture("world-valid");
    git(orphan, "init", "-q");
    git(orphan, "remote", "add", "origin", `https://github.com/${owner}/world-tool-no-such-repo-${Date.now()}.git`);
    const report = JSON.parse(run("world-preflight", [orphan, "--json"]).stdout);
    expect(report.problems).toEqual([
      expect.objectContaining({ code: "labels-unreadable", fix: expect.stringContaining("gh repo view") }),
    ]);
  }, 60_000);

  // Last: it pushes to the sandbox from another clone, so the world falls behind its remote.
  it("world-retro-pr opens a PR on a retro/ branch, leaving the default branch alone", () => {
    const tool = join(tempDir(), "tool");
    execFileSync("git", ["clone", "-q", `https://github.com/${repo}.git`, tool]);
    mkdirSync(join(tool, "skills", "world-new"), { recursive: true });
    writeFileSync(join(tool, "skills", "world-new", "SKILL.md"), "# world-new\n\n### 5. Choose the generation mode\n\nAsk.\n");
    git(tool, "add", "-A");
    git(tool, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "Add a skill");
    git(tool, "push", "-q");
    const head = git(tool, "rev-parse", "HEAD");

    const proposal = join(tempDir(), "proposal.yaml");
    writeFileSync(proposal, JSON.stringify({
      skill: "world-new",
      reason: "The creator asked where their API key is kept, and the skill doesn't say.",
      run: "world-new run of 2026-12-05",
      edits: [{ file: "skills/world-new/SKILL.md", old: "Ask.", new: "Ask. The key is never stored in the world repo." }],
    }));
    const env = { ...process.env, WORLD_TOOL_REPO: repo, WORLD_RETRO_DRY_RUN: "" };
    const result = run("world-retro-pr", [proposal, "--json"], env);
    expect(result.stderr).toBe("");
    const { url, branch } = JSON.parse(result.stdout);
    expect(branch).toMatch(/^retro\/world-new-/);
    const pr = JSON.parse(gh("pr", "view", url, "--json", "headRefName,baseRefName,body,files,state"));
    expect(pr).toMatchObject({ headRefName: branch, state: "OPEN" });
    expect(pr.files.map((f: { path: string }) => f.path)).toEqual(["skills/world-new/SKILL.md"]);
    expect(pr.body).toContain("API key");
    expect(pr.body).toContain("world-new run of 2026-12-05");
    const defaultBranch = gh("repo", "view", repo, "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name");
    expect(pr.baseRefName).toBe(defaultBranch);
    expect(gh("api", `repos/${repo}/commits/${defaultBranch}`, "--jq", ".sha")).toBe(head);
  }, 120_000);
});
