import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { SESSIONS_FOLDER } from "./layout.js";

/** A session log's stamp: the conflicts open when it started, each with its count of continuity marks. */
const STAMP = /<!-- world-tool:session-started conflicts=(none|\d+:\d+(?:,\d+:\d+)*) -->/;

const stamp = (conflicts: Map<number, number>) =>
  `<!-- world-tool:session-started conflicts=${[...conflicts].map(([n, count]) => `${n}:${count}`).join(",") || "none"} -->`;

/** Whether a file's text is a session log from startSession. */
export const isSessionLog = (text: string) => STAMP.test(text);

/** The creator's calendar day, not UTC's. */
const localDay = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

/**
 * Start a session log for today (numbered for a later session that day), stamped with the conflicts
 * open on GitHub as it starts: those may be settled in the session, ones raised during it may not.
 */
export function startSession(worldDir: string, conflicts: Map<number, number>, now = new Date()): { path: string } {
  const day = localDay(now);
  mkdirSync(join(worldDir, SESSIONS_FOLDER), { recursive: true });
  let n = 1;
  while (existsSync(join(worldDir, SESSIONS_FOLDER, `${day}${n === 1 ? "" : `-${n}`}.md`))) n++;
  const suffix = n === 1 ? "" : `-${n}`;
  const path = `${SESSIONS_FOLDER}/${day}${suffix}.md`;
  writeFileSync(join(worldDir, path), `# Session ${day}${suffix}\n\n${stamp(conflicts)}\n\n## Agenda\n\n## Log\n\n## Draft changes\n`);
  return { path };
}

export interface Session {
  /** The log's path in the world, as sessions/<name>.md. */
  path: string;
  text: string;
  /** The conflicts open when the session started: issue number → continuity marks then. */
  conflicts: Map<number, number>;
}

/** A session log, if `path` is one: a file directly in sessions/ (symlinks resolved) started by startSession. */
export function readSession(worldDir: string, path: string): Session | undefined {
  const full = join(worldDir, path);
  if (!existsSync(full)) return undefined;
  const rel = relative(realpathSync(worldDir), realpathSync(full)).split("\\").join("/");
  if (!new RegExp(`^${SESSIONS_FOLDER}/[^/]+\\.md$`).test(rel)) return undefined;
  const text = readFileSync(full, "utf8");
  const found = STAMP.exec(text)?.[1];
  if (found === undefined) return undefined;
  const conflicts = new Map(found === "none" ? [] : found.split(",").map((pair) => pair.split(":").map(Number) as [number, number]));
  return { path: rel, text, conflicts };
}
