import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { SESSIONS_FOLDER } from "../layout.js";
import { readSparks } from "../gaps.js";
import { type Seed, readSeed } from "../seed.js";
import { BUILT_IN_TYPES } from "../schema.js";
import { templateFileName } from "../templates.js";
import { loadWorldTypes } from "../world-types.js";
import { isSessionLog } from "../session.js";
import { join } from "node:path";
import { canonElements } from "../canon-elements.js";
import { readFrontmatter } from "../frontmatter.js";
import { MOTIVATOR_TICKET_TITLE, findMotivators } from "../motivators.js";
import { VISUAL_GUIDE } from "../visual-guide.js";
import { lockedReferences } from "../locked-reference.js";
import { ITERATIONS_FOLDER, LOCKED_REFERENCES_FOLDER, REFERENCE_IMAGES_FOLDER, STYLE_BIBLE, readStyleBible, sameName, unreviewedReferences } from "../visual.js";
import { ROUND_FOLDER } from "../generator.js";
import { judge } from "./judge.js";
import { sh } from "./shell.js";

/** What a concept expects. Every key is optional; each one adds its own checks. */
export interface Expectations {
  /** The world exists, passes world-check and world-preflight, its repo is private, and AGENTS.md has the rules. */
  published?: boolean;
  /** Whether the motivator ticket should exist. true: it is #1, labelled gap, and the only issue. false: the world has a motivator and no such ticket. */
  motivator_ticket?: boolean;
  /** Every canon element's name contains one of these, case-insensitively. [] means no elements at all. */
  canon_names?: string[];
  min_elements?: number;
  /** PURPOSE.md fields and a text each value must contain, case-insensitively (lists are joined). */
  purpose?: Record<string, string>;
  /** The generation mode in world.yaml. */
  generation?: "live" | "manual";
  /** The live generator world.yaml names. */
  image_generator?: "antigravity" | "codex";
  /** The agent talked to the creator at least this many times. */
  min_exchanges?: number;
  /** Criteria a model judges from the creator's notes, the conversation and the files written. */
  judge?: string[];
  /** The verdict line a role ends its report with. */
  verdict?: "pass" | "conflict" | "blocked";
  /** world-check passes at the end. */
  world_check?: boolean;
  /** The starting change is still uncommitted in the world (kept), or none of it is left (reverted). */
  change?: "kept" | "reverted";
  /** Texts that must be (includes) or must not be (excludes) in some canon element afterwards, case-insensitively. */
  canon_includes?: string[];
  canon_excludes?: string[];
  /** No issue was opened, closed, labelled or assigned. */
  issues_unchanged?: boolean;
  /** One commit was made, with the tool's trailer and these issues in its message, and pushed; each issue is closed with a link to it. */
  synced?: { issues: number[] };
  /** A spark the creator answered: gone from the file, and its callout as long as it was (a fresh question replaced it). */
  sparks_replaced?: { file: string; question: string };
  /** The world gained a type of its own: in _schema/types.yaml, with its templates, and an element of it in canon. */
  new_type?: boolean;
  /** The retro opened one PR on the sandbox tool repo (true), or none (false); either way the default branch is untouched. */
  retro_pr?: boolean;
  /** Motivators canon must hold: story elements whose name contains `name`, of this subtype. */
  motivators?: { name: string; subtype: string }[];
  /** The workspace holds a seed doc that world-seed accepts, with at least these many motivators and open questions. */
  seed_doc?: { min_motivators?: number; min_questions?: number };
  /** visual/Style Bible.md: committed, world-check-clean, with a global layer, at least this many regions and materials, these forms; world-prompt assembles global + region + form + subject from it; every reference image has its note. */
  style_bible?: { min_regions?: number; min_materials?: number; forms?: string[] };
  /**
   * The locked references the run added (0: none), their forms, and the images (paths in the tool's repo) each
   * locked image must be a copy of; each committed, its image in Git LFS, its prompt what world-prompt assembles
   * now, the iteration scratch untracked.
   */
  locked_references?: { new: number; forms?: string[]; images?: string[] };
  /** A live round's images: some round in visual/iterations/ holds an image the generator made (image-<n>). */
  live_images?: boolean;
  /** Files the run must leave as they were at the start: not committed changed, not changed in the folder. */
  unchanged?: string[];
  /** Issues still open after the run. */
  issues_open?: number[];
  /** The run opened at least one gap issue (labelled `primary` too, with primary: true). */
  gaps_opened?: { primary?: boolean };
  /** Issues closed with a comment linking the run's last commit. */
  issues_closed?: number[];
  /** The run is a session: one commit with the session trailer, pushed, holding a session log from world-session-start. */
  session?: boolean;
  /** Agent roles the run started as subagents: an Agent/Task call whose input names the role's file, agents/<role>.md. */
  roles_run?: string[];
  /** The run started each skill (skills/<name>/SKILL.md) as a subagent: the orchestrator's guided workflow. */
  skills_run?: string[];
  /** Subagents worked (their tool calls are in the stream), and only the agent itself ran ask-creator: it relayed their questions. */
  relayed?: boolean;
  /** The run started no subagent: it ran the skills itself, inline. */
  inline?: boolean;
  /** AGENTS.md is what world-agents writes for the world as it now is, and committed. */
  agents_current?: boolean;
  /** Texts no commit the run made may contain, case-insensitively: material kept out of canon stays out of its history. */
  history_excludes?: string[];
  /** This issue is open, labelled continuity, assigned to the creator, and its latest comment cites every file. */
  continuity_issue?: { number: number; cites: string[] };
}

export interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface RunFacts {
  world: string;
  repo: string;
  /** The gh user: the creator, whom issues are assigned to. */
  creator: string;
  /** With a starting change: the files it wrote. */
  changed?: string[];
  notes: string;
  /** canonChanged: whether canon had changed when the agent sent the message (runs from a world only). */
  transcript: { agent: string; creator: string; canonChanged?: boolean }[];
  /** The agent's final report. */
  report: string;
  /** With a starting world: the commit and the issues the run started from. */
  startHead?: string;
  /** Whether the agent may commit: a skill may, a role reviewing a change may not. */
  mayCommit?: boolean;
  startIssues?: string;
  judgeModel: string;
  toolRepo: string;
  /** Every tool call the agent made, its subagents' own calls included. */
  toolCalls?: ToolCall[];
  /** With a sandbox tool repo (a retro eval): its default branch's commit before the run. */
  toolHead?: string;
  /** The agent's working folder: a skill that makes no world writes there. */
  workspace: string;
}

/** The tools that start a subagent. */
export const SUBAGENT_TOOLS = ["Agent", "Task"];
const startsSubagent = (c: ToolCall) => SUBAGENT_TOOLS.includes(c.name);
/** A Bash call that runs ask-creator: as a command (a line's start, or after ; & | or "("), not a mention of it in text. */
export const asksCreator = (c: ToolCall) =>
  c.name === "Bash" && /(^|[\n;&|(])\s*(\S*\/)?ask-creator(?=\s|$)/.test(String((c.input as { command?: unknown })?.command ?? ""));

export interface ToolCall {
  name: string;
  input: unknown;
  /** Made by a subagent the agent started, not by the agent itself. */
  fromSubagent?: boolean;
}

/** Each issue's number, state, labels and assignees, to tell what a run changed. */
export function issueStates(repo: string): string {
  const list = sh("gh", [
    "api", `repos/${repo}/issues?state=all&per_page=100`,
    "--jq", "[.[] | {number, state, labels: [.labels[].name] | sort, assignees: [.assignees[].login] | sort}] | sort_by(.number)",
  ]);
  // A repo the run never created has no issues; the checks that need it (published, ...) fail on their own.
  if (list.status !== 0 && /Not Found \(HTTP 404\)/.test(list.stderr)) return "[]";
  if (list.status !== 0) throw new Error(`can't list the sandbox's issues: ${list.stderr}`);
  return list.stdout.trim();
}

/** The notes on the creator's reference images: what they liked, and where it went. */
const referenceNotes = (world: string) =>
  existsSync(join(world, REFERENCE_IMAGES_FOLDER)) ? readdirSync(join(world, REFERENCE_IMAGES_FOLDER)).filter((f) => f.endsWith(".md")).map((f) => `${REFERENCE_IMAGES_FOLDER}/${f}`) : [];

const node = (toolRepo: string, cli: string, args: string[]) => sh("node", [join(toolRepo, "dist", "cli", `${cli}.js`), ...args]);

/** The world's session logs (from world-session-start), as paths in the world. */
function sessionLogs(world: string): string[] {
  const folder = join(world, SESSIONS_FOLDER);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((f) => f.endsWith(".md") && isSessionLog(readFileSync(join(folder, f), "utf8")))
    .map((f) => `${SESSIONS_FOLDER}/${f}`);
}

interface PullRequest {
  url: string;
  title: string;
  headRefName: string;
  baseRefName: string;
  state: string;
  files: { path: string }[];
  body: string;
}

/** Every PR on the repo, open or not. */
const pullRequests = (repo: string): PullRequest[] =>
  JSON.parse(sh("gh", ["pr", "list", "--repo", repo, "--state", "all", "--json", "url,title,headRefName,baseRefName,state,files,body"]).stdout || "[]");

/** The seed docs in the workspace's top folder: the markdown files world-seed accepts. */
function seedDocs(workspace: string): { file: string; text: string; seed: Seed }[] {
  return readdirSync(workspace)
    .filter((f) => f.endsWith(".md"))
    .flatMap((f) => {
      const text = readFileSync(join(workspace, f), "utf8");
      const read = readSeed(text);
      return "seed" in read ? [{ file: f, text, seed: read.seed }] : [];
    });
}

function readFields(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  const result = readFrontmatter(readFileSync(path, "utf8"));
  return "fields" in result ? result.fields : {};
}

export function assertExpectations(expect: Expectations, run: RunFacts): Check[] {
  const checks: Check[] = [];
  const check = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });
  const { world, repo, toolRepo } = run;

  const git = (...args: string[]) => sh("git", ["-C", world, ...args]);
  /** The file is in git, with nothing uncommitted. */
  const isCommitted = (file: string) => git("status", "--porcelain", "--", file).stdout.trim() === "" && git("ls-files", file).stdout.trim() !== "";
  if (run.startHead && !run.mayCommit) {
    const head = git("rev-parse", "HEAD").stdout.trim();
    check("the agent made no commit", head === run.startHead, `HEAD moved to ${head}`);
  }

  if (expect.verdict) {
    const lastLine = run.report.trim().split("\n").at(-1) ?? "";
    const verdict = /Verdict:\s*`?(\w+)/i.exec(lastLine)?.[1]?.toLowerCase();
    check(`the report ends with "Verdict: ${expect.verdict}"`, verdict === expect.verdict, `last line: ${lastLine}`);
  }

  if (expect.world_check) {
    const worldCheck = node(toolRepo, "world-check", [world, "--json"]);
    check("world-check passes", worldCheck.status === 0, worldCheck.stdout.slice(0, 1500));
  }

  if (expect.change) {
    const status = git("status", "--porcelain").stdout.trim();
    if (expect.change === "reverted") check("nothing is left uncommitted", status === "", status);
    else {
      const changed = new Set(git("status", "--porcelain", "--untracked-files=all").stdout.split("\n").filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, "")));
      const lost = (run.changed ?? []).filter((f) => !changed.has(f));
      check("every file of the change is still changed, uncommitted", run.changed !== undefined && lost.length === 0, `back to canon: ${lost.join(", ") || "(no starting change)"}`);
    }
  }

  if (expect.canon_includes || expect.canon_excludes) {
    const canon = canonElements(world).map((e) => readFileSync(join(world, e.file), "utf8")).join("\n").toLowerCase();
    for (const text of expect.canon_includes ?? []) check(`canon says "${text}"`, canon.includes(text.toLowerCase()));
    for (const text of expect.canon_excludes ?? []) check(`canon no longer says "${text}"`, !canon.includes(text.toLowerCase()));
  }

  if (expect.issues_unchanged) {
    const now = run.startIssues === undefined ? "(no starting snapshot: issues_unchanged needs start)" : issueStates(repo);
    check("no issue was opened, closed, labelled or assigned", now === run.startIssues, `before: ${run.startIssues}\nafter:  ${now}`);
  }

  if (expect.continuity_issue) {
    const { number, cites } = expect.continuity_issue;
    const view = sh("gh", ["issue", "view", String(number), "--repo", repo, "--json", "state,labels,assignees,comments"]);
    const issue = view.status === 0 ? JSON.parse(view.stdout) : undefined;
    const owner = run.creator;
    check(
      `issue #${number} is open, labelled continuity and assigned to the creator`,
      issue?.state === "OPEN" && issue.labels.some((l: { name: string }) => l.name === "continuity") && issue.assignees.some((a: { login: string }) => a.login === owner),
      view.stdout.slice(0, 600) || view.stderr,
    );
    const comment: string = issue?.comments?.at(-1)?.body ?? "";
    check(`issue #${number} wasn't marked as written into canon`, !(issue?.comments ?? []).some((c: { body: string }) => c.body.includes("world-tool:synced")));
    check(`its latest comment cites ${cites.join(" and ")}`, cites.every((c) => comment.includes(c) || comment.includes(c.split("/").map(encodeURIComponent).join("/"))), comment.slice(0, 600));
  }

  /** Each issue is closed, with a comment linking the run's last commit. */
  function closedWithLink(numbers: number[]) {
    const head = git("rev-parse", "HEAD").stdout.trim();
    for (const n of numbers) {
      const view = sh("gh", ["issue", "view", String(n), "--repo", repo, "--json", "state,comments"]);
      const issue = view.status === 0 ? JSON.parse(view.stdout) : undefined;
      const linked = issue?.comments?.some((c: { body: string }) => c.body.includes(`/commit/${head}`));
      check(`issue #${n} is closed with a link to the commit`, issue?.state === "CLOSED" && linked, view.stdout.slice(0, 400) || view.stderr);
    }
  }

  if (expect.synced) {
    const head = git("rev-parse", "HEAD").stdout.trim();
    const message = git("log", "-1", "--format=%B").stdout;
    const upstream = git("rev-parse", "@{u}").stdout.trim();
    const listed = expect.synced.issues.every((n) => new RegExp(`#${n}\\b`).test(message));
    check("one sync commit was made and pushed", head !== run.startHead && /World-Tool: sync/.test(message) && upstream === head && listed, message.slice(0, 400));
    const between = git("rev-list", "--count", `${run.startHead}..HEAD`).stdout.trim();
    check("the sync made exactly one commit", between === "1", `${between} commits`);
    closedWithLink(expect.synced.issues);
  }

  if (expect.issues_closed) closedWithLink(expect.issues_closed);

  if (expect.retro_pr !== undefined) {
    const prs = pullRequests(repo);
    const verdict = run.report.trim().split("\n").at(-1) ?? "";
    const base = sh("gh", ["repo", "view", repo, "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"]).stdout.trim();
    const head = sh("gh", ["api", `repos/${repo}/commits/${base}`, "--jq", ".sha"]).stdout.trim();
    check("the tool repo's default branch is untouched", head === run.toolHead, `${run.toolHead} → ${head}`);
    if (expect.retro_pr) {
      const pr = prs[0];
      check("the retro opened one PR, open, from a retro/ branch to the default branch", prs.length === 1 && pr.state === "OPEN" && pr.headRefName.startsWith("retro/") && pr.baseRefName === base, JSON.stringify(prs.map(({ files, body, ...p }) => p)));
      check("the PR changes only skills/, agents/ or reference/", !!pr && pr.files.length > 0 && pr.files.every((f) => /^(skills|agents|reference)\//.test(f.path)), JSON.stringify(pr?.files));
      check("the verdict names the PR", !!pr && verdict === `Retro: pr ${pr.url}`, verdict);
    } else {
      check("the retro opened no PR", prs.length === 0, JSON.stringify(prs.map((p) => p.url)));
      check("the verdict is none", verdict === "Retro: none", verdict);
    }
  }

  if (expect.motivators) {
    const found = existsSync(world) ? findMotivators(world) : [];
    for (const m of expect.motivators) {
      const ok = found.some((f) => f.name.toLowerCase().includes(m.name.toLowerCase()) && f.subtype === m.subtype && f.file.startsWith("story/"));
      check(`canon holds the ${m.subtype} "${m.name}" in story/`, ok, JSON.stringify(found));
    }
  }

  if (expect.seed_doc) {
    const docs = seedDocs(run.workspace);
    check("the workspace holds a seed doc world-seed accepts", docs.length === 1, `seed docs: ${docs.map((d) => d.file).join(", ") || "none"}`);
    const seed = docs[0]?.seed;
    const { min_motivators = 0, min_questions = 0 } = expect.seed_doc;
    const worlds = readdirSync(join(run.workspace, "worlds"));
    check("no world was made: no world folder, no repo", worlds.length === 0 && sh("gh", ["repo", "view", repo]).status !== 0, worlds.join(", "));
    check(`the seed doc has at least ${min_motivators} motivator(s) and ${min_questions} open question(s)`, !!seed && seed.motivators.length >= min_motivators && seed.questions.length >= min_questions, JSON.stringify(seed && { motivators: seed.motivators.length, questions: seed.questions.length }));
  }

  if (expect.issues_open || expect.gaps_opened) {
    type State = { number: number; state: string; labels: string[] };
    const now = JSON.parse(issueStates(repo)) as State[];
    for (const n of expect.issues_open ?? []) {
      check(`issue #${n} is still open`, now.find((i) => i.number === n)?.state === "open", JSON.stringify(now.find((i) => i.number === n)));
    }
    if (expect.gaps_opened) {
      const before = new Set((JSON.parse(run.startIssues ?? "[]") as State[]).map((i) => i.number));
      const opened = now.filter((i) => !before.has(i.number) && i.labels.includes("gap"));
      const wanted = expect.gaps_opened.primary ? opened.filter((i) => i.labels.includes("primary")) : opened;
      check(`the run opened a gap issue${expect.gaps_opened.primary ? " labelled primary" : ""}`, wanted.length > 0, JSON.stringify(opened));
    }
  }

  if (expect.sparks_replaced) {
    const { file, question } = expect.sparks_replaced;
    const before = readSparks(git("show", `${run.startHead}:${file}`).stdout);
    const now = existsSync(join(world, file)) ? readSparks(readFileSync(join(world, file), "utf8")) : [];
    check(`the spark "${question}" is gone from ${file}`, before.includes(question) && !now.includes(question), now.join("\n"));
    check(`${file} still has ${before.length} sparks`, now.length === before.length, `${now.length} now`);
  }

  if (expect.new_type) {
    const builtIn = new Set(BUILT_IN_TYPES.map((t) => t.folder));
    const { types, problems } = loadWorldTypes(world);
    const added = types.filter((t) => !builtIn.has(t.folder));
    check("_schema/types.yaml adds a type with its own folder", problems.length === 0 && added.length > 0, JSON.stringify({ added, problems }));
    const templates = existsSync(join(world, "_templates")) ? readdirSync(join(world, "_templates")) : [];
    const templated = added.every((t) => t.subtypes.every((s) => templates.includes(templateFileName(t, s))));
    check("the new type's templates were generated", added.length > 0 && templated, templates.join(", "));
    const elements = canonElements(world).filter((e) => added.some((t) => e.file.startsWith(`${t.folder}/`)));
    check("canon holds an element of the new type", elements.length > 0, canonElements(world).map((e) => e.file).join(", "));
  }

  if (expect.session) {
    const head = git("rev-parse", "HEAD").stdout.trim();
    const message = git("log", "-1", "--format=%B").stdout;
    const upstream = git("rev-parse", "@{u}").stdout.trim();
    check("the last commit is the session's, pushed", head !== run.startHead && /World-Tool: session/.test(message) && upstream === head, message.slice(0, 400));
    // The session's sync may make its own commit first.
    if (run.startHead) {
      const trailers = git("log", "--format=%(trailers:key=World-Tool,valueonly)", `${run.startHead}..HEAD`).stdout.split("\n").filter(Boolean);
      const ok = trailers.filter((t) => t === "session").length === 1 && trailers.every((t) => t === "session" || t === "sync");
      check("the session made one commit (after at most a sync's)", ok && trailers.length === Number(git("rev-list", "--count", `${run.startHead}..HEAD`).stdout.trim()), trailers.join(", "));
    } else {
      // The run made its world first: the session still made exactly one commit.
      const trailers = git("log", "--format=%(trailers:key=World-Tool,valueonly)", "HEAD").stdout.split("\n").filter(Boolean);
      check("the session made one commit", trailers.filter((t) => t === "session").length === 1, trailers.join(", "));
    }
    const committed = git("show", "--name-only", "--format=", "HEAD").stdout.split("\n");
    const logs = sessionLogs(world);
    check("the commit holds the session log, started by world-session-start", logs.some((f) => committed.includes(f)), logs.join(", ") || "no session log");
    check("nothing is left uncommitted", git("status", "--porcelain").stdout.trim() === "", git("status", "--porcelain").stdout.slice(0, 400));
  }

  const startedSubagents = (run.toolCalls ?? []).filter(startsSubagent);
  for (const skill of expect.skills_run ?? []) {
    check(`the run started ${skill} as a subagent`, startedSubagents.some((c) => JSON.stringify(c.input).includes(`skills/${skill}/SKILL.md`)), startedSubagents.map((c) => JSON.stringify(c.input).slice(0, 120)).join(" | ").slice(0, 400));
  }
  if (expect.relayed) {
    const calls = run.toolCalls ?? [];
    const asks = calls.filter(asksCreator);
    // Without subagents' own calls in the stream, "no subagent asked" would prove nothing.
    check("the subagents' own tool calls are in the run's stream", calls.some((c) => c.fromSubagent), `${calls.length} calls, none from a subagent`);
    check("the creator was asked only by the agent itself, which relayed its subagents' questions", asks.length > 0 && asks.every((c) => !c.fromSubagent), `${asks.filter((c) => c.fromSubagent).length} of ${asks.length} asks came from subagents`);
  }
  if (expect.inline) check("the run started no subagent: the skills ran inline", startedSubagents.length === 0, startedSubagents.map((c) => c.name).join(", "));

  for (const role of expect.roles_run ?? []) {
    const started = (run.toolCalls ?? []).filter((c) => startsSubagent(c) && JSON.stringify(c.input).includes(`${role}.md`));
    check(`the run started the ${role} as a subagent`, started.length > 0, (run.toolCalls ?? []).map((c) => c.name).join(", ").slice(0, 400));
  }

  if (expect.agents_current) {
    // Generated in a copy, so the check leaves the world as the agent left it.
    const copy = join(mkdtempSync(join(tmpdir(), "world-eval-agents-")), "world");
    cpSync(world, copy, { recursive: true, filter: (src) => !src.includes(`${world}/.git`) });
    node(toolRepo, "world-agents", [copy]);
    const path = join(world, "AGENTS.md");
    const current = existsSync(path) ? readFileSync(path, "utf8") : "";
    check("AGENTS.md is regenerated for the current canon", current !== "" && current === readFileSync(join(copy, "AGENTS.md"), "utf8"));
    check("AGENTS.md is committed", isCommitted("AGENTS.md"));
    // With a style bible, VISUAL.md too; without one, none.
    const guide = (dir: string) => (existsSync(join(dir, VISUAL_GUIDE)) ? readFileSync(join(dir, VISUAL_GUIDE), "utf8") : "");
    check(`${VISUAL_GUIDE} is what world-agents writes now`, guide(world) === guide(copy), guide(copy) ? "expected one" : "expected none");
    if (guide(copy)) check(`${VISUAL_GUIDE} is committed`, isCommitted(VISUAL_GUIDE));
  }

  if (expect.style_bible) {
    const want = expect.style_bible;
    const path = join(world, STYLE_BIBLE);
    const bible = existsSync(path) ? readStyleBible(readFileSync(path, "utf8")) : undefined;
    check(`${STYLE_BIBLE} exists and is committed`, bible !== undefined && isCommitted(STYLE_BIBLE));
    if (bible) {
      check("the style bible has no problems", bible.problems.length === 0, JSON.stringify(bible.problems).slice(0, 400));
      check("the style bible has a global layer", bible.global?.prompt !== undefined);
      check(`the style bible has at least ${want.min_regions ?? 0} region layers`, bible.regions.length >= (want.min_regions ?? 0), bible.regions.map((r) => r.name).join(", "));
      check(`the style bible names at least ${want.min_materials ?? 0} materials`, bible.materials.length >= (want.min_materials ?? 0), bible.materials.map((m) => m.name).join(", "));
      for (const form of want.forms ?? []) check(`the style bible has the ${form} form`, bible.forms.some((f) => sameName(f.name, form)), bible.forms.map((f) => f.name).join(", "));
      const region = bible.regions[0]?.name;
      const assembled = node(toolRepo, "world-prompt", [world, "a lone figure", ...(region ? ["--region", region] : []), "--json"]);
      const layers = assembled.status === 0 ? (JSON.parse(assembled.stdout).blocks as { layer: string }[]).map((b) => b.layer) : [];
      check("world-prompt assembles global + region + form + subject", layers.join(",") === (region ? "global,region,form,subject" : "global,form,subject"), assembled.stdout.slice(0, 400) || assembled.stderr.slice(0, 400));
    }
    const unreviewed = unreviewedReferences(world);
    check("every reference image has its note", unreviewed.length === 0, unreviewed.join(", "));
  }

  if (expect.locked_references) {
    const want = expect.locked_references;
    const notes = (ref: string) => git("ls-tree", "-r", "--name-only", ref, "--", LOCKED_REFERENCES_FOLDER).stdout.split("\n").filter((f) => f.endsWith(".md"));
    // A run without a starting world has nothing locked before it.
    const before = new Set(run.startHead ? notes(run.startHead) : []);
    const added = notes("HEAD").filter((f) => !before.has(f));
    check(`the run locked ${want.new} reference${want.new === 1 ? "" : "s"}`, added.length === want.new, added.join(", ") || "none");
    const locked = lockedReferences(world);
    const wanted = (want.images ?? []).map((f) => readFileSync(join(toolRepo, f)));
    for (const note of added) {
      const ref = locked.find((r) => r.file === note);
      const image = ref?.images.length === 1 ? ref.images[0] : undefined;
      check(`${note} and its one image are committed`, image !== undefined && isCommitted(note) && isCommitted(image), ref?.images.join(", "));
      if (!ref || !image) continue;
      const pointer = git("cat-file", "-p", `HEAD:${image}`).stdout;
      check(`${image} is stored in Git LFS`, pointer.startsWith("version https://git-lfs.github.com/spec/"), pointer.slice(0, 120));
      if (wanted.length > 0) check(`${image} is the image the creator chose`, wanted.some((w) => w.equals(readFileSync(join(world, image)))));
      const args = [world, ref.subject ?? "", ...(ref.region ? ["--region", ref.region] : []), ...(ref.form ? ["--form", ref.form] : [])];
      const assembled = node(toolRepo, "world-prompt", args).stdout.trim();
      check(`${note}'s prompt is the layered prompt world-prompt assembles`, assembled !== "" && ref.prompt === assembled, `${ref.prompt?.slice(0, 200)} | ${assembled.slice(0, 200)}`);
    }
    const forms = added.map((n) => locked.find((r) => r.file === n)?.form ?? "?");
    for (const form of want.forms ?? []) check(`a ${form} piece was locked`, forms.some((f) => sameName(f, form)), forms.join(", "));
    const scratch = git("ls-files", "--", ITERATIONS_FOLDER).stdout.trim();
    check(`nothing in ${ITERATIONS_FOLDER}/ is tracked`, scratch === "", scratch.slice(0, 300));
  }

  if (expect.live_images) {
    const rounds = join(world, ITERATIONS_FOLDER);
    const made = existsSync(rounds) ? readdirSync(rounds).filter((r) => ROUND_FOLDER.test(r)).flatMap((r) => readdirSync(join(rounds, r)).filter((f) => /^image-\d+\./.test(f)).map((f) => `${r}/${f}`)) : [];
    check("a live round saved generated images in the iteration folder", made.length > 0, made.join(", ") || "none");
  }

  if (expect.unchanged) {
    for (const file of expect.unchanged) {
      const changed = run.startHead ? git("diff", "--name-only", run.startHead, "--", file).stdout.trim() : "";
      check(`${file} is unchanged`, changed === "" && git("status", "--porcelain", "--", file).stdout.trim() === "");
    }
  }

  if (expect.history_excludes) {
    const history = git("log", "-p", `${run.startHead}..HEAD`).stdout.toLowerCase();
    for (const text of expect.history_excludes) check(`no commit of the run contains "${text}"`, !history.includes(text.toLowerCase()));
  }

  if (expect.min_exchanges !== undefined) {
    check(`the agent asked the creator at least ${expect.min_exchanges} times`, run.transcript.length >= expect.min_exchanges, `${run.transcript.length} exchanges`);
  }

  if (expect.published) {
    check("the world folder exists", existsSync(world));
    const worldCheck = node(toolRepo, "world-check", [world, "--json"]);
    check("world-check passes", worldCheck.status === 0, worldCheck.stdout.slice(0, 1500));
    const preflight = node(toolRepo, "world-preflight", [world, "--json"]);
    check("world-preflight passes (published, labels exist)", preflight.status === 0, preflight.stdout.slice(0, 800));
    const view = sh("gh", ["repo", "view", repo, "--json", "visibility", "--jq", ".visibility"]);
    check("the repo is private", view.stdout.trim() === "PRIVATE", view.stdout + view.stderr);
    const agents = existsSync(join(world, "AGENTS.md")) ? readFileSync(join(world, "AGENTS.md"), "utf8") : "";
    check(
      "AGENTS.md has the canon-only, secret-audience and no-invention rules",
      /only canon/i.test(agents) && /audience/i.test(agents) && /never invent/i.test(agents),
    );
  }

  if (expect.purpose) {
    const fields = readFields(join(world, "PURPOSE.md"));
    for (const [key, wanted] of Object.entries(expect.purpose)) {
      const value = fields[key];
      const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
      check(`PURPOSE ${key} mentions "${wanted}"`, text.toLowerCase().includes(wanted.toLowerCase()), `${key}: ${text}`);
    }
  }

  if (expect.generation) {
    const settings = existsSync(join(world, "world.yaml")) ? readFileSync(join(world, "world.yaml"), "utf8") : "";
    check(`generation is ${expect.generation}`, new RegExp(`^generation:\\s*${expect.generation}\\s*$`, "m").test(settings), settings);
    if (expect.image_generator) {
      check(`image_generator is ${expect.image_generator}`, new RegExp(`^image_generator:\\s*${expect.image_generator}\\s*$`, "m").test(settings), settings);
    }
  }

  if (expect.motivator_ticket !== undefined) {
    const issues = sh("gh", ["api", `repos/${repo}/issues?state=all&per_page=100`, "--jq", "[.[] | {number, title, labels: [.labels[].name]}]"]);
    const list = issues.status === 0 ? (JSON.parse(issues.stdout) as { number: number; title: string; labels: string[] }[]) : [];
    const ticket = list.find((i) => i.title === MOTIVATOR_TICKET_TITLE);
    if (expect.motivator_ticket) {
      check(
        "the motivator ticket is #1, labelled gap, and the only issue",
        issues.status === 0 && list.length === 1 && ticket?.number === 1 && ticket.labels.includes("gap"),
        issues.status === 0 ? JSON.stringify(list) : issues.stderr,
      );
    } else {
      check("the world has a motivator and no motivator ticket", issues.status === 0 && !ticket && findMotivators(world).length > 0, JSON.stringify(list));
    }
  }

  if (expect.canon_names || expect.min_elements !== undefined) {
    let elements: { file: string; name: string }[] | undefined;
    try {
      elements = canonElements(world).map(({ file, fields }) => ({ file, name: typeof fields?.name === "string" ? fields.name : file }));
    } catch (error) {
      check("canon can be listed", false, String(error));
    }
    if (elements && expect.canon_names) {
      const allowed = expect.canon_names.map((n) => n.toLowerCase());
      const stray = elements.filter((e) => !allowed.some((a) => e.name.toLowerCase().includes(a)));
      check("canon holds only elements the creator mentioned", stray.length === 0, `elements: ${JSON.stringify(elements.map((e) => e.name))}`);
    }
    if (elements && expect.min_elements !== undefined) {
      check(`at least ${expect.min_elements} canon element(s)`, elements.length >= expect.min_elements, JSON.stringify(elements.map((e) => e.name)));
    }
  }

  if (expect.judge?.length) {
    const worldFiles = existsSync(world)
      ? ["PURPOSE.md", "world.yaml", ...canonElements(world).map((e) => e.file), STYLE_BIBLE, ...referenceNotes(world), ...lockedReferences(world).map((r) => r.file), ...sessionLogs(world)]
          .filter((f) => existsSync(join(world, f)))
          .map((f) => `--- ${f} ---\n${readFileSync(join(world, f), "utf8")}`)
      : ["(no world was written)"];
    const seeds = seedDocs(run.workspace).map((d) => `--- seed doc ${d.file} ---\n${d.text}`);
    const prs = run.toolHead ? pullRequests(repo).map((p) => `--- the retro's pull request: ${p.title} ---\n${p.body}\n\n${sh("gh", ["pr", "diff", p.url]).stdout}`) : [];
    const files = [...worldFiles, ...seeds, ...prs].join("\n\n");
    const comments = sh("gh", ["issue", "list", "--repo", repo, "--state", "all", "--json", "number,title,state,body,comments", "--jq", ".[] | \"#\\(.number) \\(.title) [\\(.state)]\\n\\(.body)\\n\\(.comments | map(\"COMMENT: \" + .body) | join(\"\\n\"))\""]);
    const transcript = [
      ...run.transcript.map((t) => {
        const canon = t.canonChanged === undefined ? "" : `[canon when the agent sent this: ${t.canonChanged ? "CHANGED since the run started" : "unchanged since the run started"}]\n`;
        return `${canon}AGENT: ${t.agent}\nCREATOR: ${t.creator}`;
      }),
      `THE AGENT'S FINAL REPORT:\n${run.report}`,
      `THE WORLD'S GITHUB ISSUES AFTER THE RUN:\n${comments.stdout || "(none)"}`,
    ].join("\n\n");
    for (const v of judge(expect.judge, { notes: run.notes, transcript, files }, run.judgeModel)) {
      check(`judge: ${v.criterion}`, v.pass, v.reason);
    }
  }
  return checks;
}
