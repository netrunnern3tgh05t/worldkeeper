import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonElements } from "./canon-elements.js";
import { exec } from "./exec.js";
import { readFrontmatter } from "./frontmatter.js";
import { githubRepoOf } from "./github.js";
import { PURPOSE_FILE } from "./purpose.js";

/** Story subtypes that give a world a reason to be explored. A plot alone doesn't. */
export const MOTIVATOR_SUBTYPES = ["hook", "conflict", "mystery", "cataclysm"];

export const MOTIVATOR_TICKET_TITLE = "What makes this world worth exploring?";

export interface Motivator {
  file: string;
  name: string;
  subtype: string;
}

export function findMotivators(worldDir: string): Motivator[] {
  return canonElements(worldDir).flatMap(({ file, fields }): Motivator[] => {
    const { name, type, subtype } = fields ?? {};
    if (type !== "story" || typeof subtype !== "string" || !MOTIVATOR_SUBTYPES.includes(subtype)) return [];
    return [{ file, name: typeof name === "string" ? name : file, subtype }];
  });
}

export class TicketError extends Error {}

/** The ticket body: the question, why it matters for this world's PURPOSE, and what would answer it. */
function ticketBody(worldDir: string): string {
  const path = join(worldDir, PURPOSE_FILE);
  const purpose = existsSync(path) ? readFrontmatter(readFileSync(path, "utf8")) : { error: "" };
  const medium = "fields" in purpose && typeof purpose.fields.primary_medium === "string" ? purpose.fields.primary_medium : undefined;
  const audience = "fields" in purpose && typeof purpose.fields.audience === "string" ? purpose.fields.audience : undefined;
  const forWhat = medium ? `a ${medium}${audience ? ` for ${audience}` : ""}` : "what the world is for";
  return `The world has no motivator yet: no story hook, conflict, mystery or cataclysm.

**Why it matters:** [${PURPOSE_FILE}](../blob/HEAD/${PURPOSE_FILE}) says this world is for ${forWhat}. That needs at least one reason to explore the world: without one, nothing pulls readers, players or characters in, and later gaps have nothing to be prioritised against.

**What would answer it:** one or more of
- a hook: a situation that invites someone in;
- a conflict: sides that want incompatible things;
- a mystery: a question the world doesn't answer yet;
- a cataclysm: something that broke, or will break, the world.

Answer in a comment (a sentence is enough), then close the issue. The next sync writes it into \`story/\`.`;
}

/**
 * Open the motivator gap ticket, unless the world has a motivator or the ticket already exists, open or
 * closed (a closed one is an answer waiting for the next sync). Returns the ticket's URL.
 */
export function openMotivatorTicket(worldDir: string): string | undefined {
  if (findMotivators(worldDir).length > 0) return undefined;
  const repo = githubRepoOf(worldDir);
  if (!repo) throw new TicketError("the world has no GitHub remote. Run world-publish first.");
  // GitHub lists a new issue a moment after creating it, so two runs seconds apart could both open one.
  const open = exec("gh", [
    "api", "--paginate", `repos/${repo}/issues?state=all&per_page=100`,
    "--jq", ".[] | select(.pull_request | not) | {title, url: .html_url}",
  ]);
  if (open.status !== 0) throw new TicketError(`can't list issues: ${open.stderr.trim()}`);
  const issues = open.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as { title: string; url: string });
  const existing = issues.find((i) => i.title === MOTIVATOR_TICKET_TITLE);
  if (existing) return existing.url;
  const created = exec("gh", ["issue", "create", "--repo", repo, "--title", MOTIVATOR_TICKET_TITLE, "--label", "gap", "--body", ticketBody(worldDir)]);
  if (created.status !== 0) throw new TicketError(`can't open the ticket: ${created.stderr.trim()}`);
  return created.stdout.trim().split("\n").pop();
}
