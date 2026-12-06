import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { checkWorld } from "./check.js";
import { githubRepoOf } from "./github.js";
import { isOpenConflict, listIssues } from "./issues.js";
import { readSeed } from "./seed.js";
import { SETTINGS_FILE } from "./settings.js";
import { readInbox } from "./sync.js";

/** The skills the orchestrator runs. */
export type Skill = "world-explore" | "world-new" | "world-sync" | "world-session" | "medium-visual";

/**
 * Where a folder stands, and the skill that comes next:
 * - no-world: no world (the folder may not exist yet) and no seed doc: explore the idea first.
 * - seed: no world, but a seed doc from world-explore in the folder or beside it: create the world from it.
 * - worlds-inside: no world here, but worlds in its subfolders: the creator picks one, and status runs on it.
 * - unfinished: a scaffolded world that world-check doesn't pass yet: finish world-new.
 * - unpublished: a world world-check passes that isn't on GitHub yet: finish world-new by publishing.
 * - inbox: answers, closed issues or hand edits wait to be synced: sync first.
 * - ready: nothing waits: the creator chooses a session (develop the world) or medium-visual (its look).
 */
export interface Status {
  state: "no-world" | "seed" | "worlds-inside" | "unfinished" | "unpublished" | "inbox" | "ready";
  next: Skill[];
  why: string;
  /** Seed docs in the folder or its parent, as paths from the folder (state seed). */
  seed_docs?: string[];
  /** The worlds in the folder's subfolders (state worlds-inside). */
  worlds?: string[];
  /** What the creator is waiting on, or what waits for them (inbox and ready). */
  waiting?: { answers: number[]; closed_unanswered: number[]; hand_edits: string[]; conflicts: number[] };
}

const isDir = (path: string) => existsSync(path) && statSync(path).isDirectory();
const isWorld = (path: string) => existsSync(join(path, SETTINGS_FILE));

/** A folder's markdown files that world-seed accepts, as paths from `from`. */
function seedDocsIn(dir: string, from: string): string[] {
  if (!isDir(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .filter((e) => {
      try {
        return "seed" in readSeed(readFileSync(join(dir, e.name), "utf8"));
      } catch {
        return false;
      }
    })
    .map((e) => relative(from, join(dir, e.name)))
    .sort();
}

/** Where the folder stands; it needn't exist yet. Asks GitHub (reading as world-inbox does, which fast-forwards) once the world is published. */
export function worldStatus(dir: string): Status {
  if (!isWorld(dir)) {
    const worlds = isDir(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && isWorld(join(dir, e.name))).map((e) => e.name).sort() : [];
    if (worlds.length > 0) return { state: "worlds-inside", next: [], why: `There is no world here, but ${worlds.length === 1 ? "there is one" : "there are worlds"} in its subfolders: ${worlds.join(", ")}.`, worlds };
    const seeds = [...seedDocsIn(dir, dir), ...seedDocsIn(dirname(dir), dir)];
    return seeds.length > 0
      ? { state: "seed", next: ["world-new"], why: `${seeds.join(", ")} ${seeds.length === 1 ? "is a seed doc" : "are seed docs"}, and there is no world here yet.`, seed_docs: seeds }
      : { state: "no-world", next: ["world-explore"], why: "There is no world here, and no seed doc to make one from." };
  }
  const problems = checkWorld(dir).problems;
  if (problems.length > 0) return { state: "unfinished", next: ["world-new"], why: `The world is scaffolded, but world-check finds ${problems.length} problem${problems.length === 1 ? "" : "s"} (run world-check to see them).` };
  const repo = githubRepoOf(dir);
  if (!repo) return { state: "unpublished", next: ["world-new"], why: "world-check passes, but the world isn't on GitHub yet." };

  const inbox = readInbox(dir);
  const conflicts = listIssues(repo).filter(isOpenConflict).map((i) => i.number);
  const waiting = {
    answers: inbox.answers.map((a) => a.number),
    closed_unanswered: inbox.closed_unanswered.map((c) => c.number),
    hand_edits: inbox.hand_edits.map((e) => e.file),
    conflicts,
  };
  if (waiting.answers.length + waiting.closed_unanswered.length + waiting.hand_edits.length > 0) {
    return { state: "inbox", next: ["world-sync"], why: "Answers, closed issues or hand edits are waiting to be synced: sync first, so the next session starts from current canon.", waiting };
  }
  const open = conflicts.length > 0 ? ` Continuity conflicts wait on the creator's answer (${conflicts.map((n) => `#${n}`).join(", ")}): a session takes them first.` : "";
  return { state: "ready", next: ["world-session", "medium-visual"], why: `Nothing waits to be synced.${open}`, waiting };
}
