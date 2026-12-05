import { gapInPlay } from "./gap-issue.js";
import { findGapCandidates } from "./gaps.js";
import { type Issue, isOpenConflict, latestConflict, listIssues, requireRepo } from "./issues.js";

export interface AgendaItem {
  /** The order is reference/gaps.md's: see its "Spark promotion" section. */
  kind: "continuity" | "primary-gap" | "gap" | "spark";
  /** The issue's title, or the spark's question. */
  question: string;
  number?: number;
  url?: string;
  /** For an issue, what the creator needs to take it up: a conflict's latest raising (its quotes and fixes), a gap's body. */
  detail?: string;
  /** For a spark: the element it's in, and its candidate id (for world-gap, if it's promoted). */
  file?: string;
  id?: string;
}

const ORDER: AgendaItem["kind"][] = ["continuity", "primary-gap", "gap", "spark"];

/** An open issue's place on the agenda; none for an issue that is neither a conflict nor a gap. */
function issueKind(issue: Issue): AgendaItem["kind"] | undefined {
  if (isOpenConflict(issue)) return "continuity";
  if (issue.state !== "OPEN" || !issue.labels.includes("gap")) return undefined;
  return issue.labels.includes("primary") ? "primary-gap" : "gap";
}

/** What a session works through, in reference/gaps.md's order. A spark whose gap issue is in play is on it as that issue. */
export function buildAgenda(worldDir: string): AgendaItem[] {
  const all = listIssues(requireRepo(worldDir)).sort((a, b) => a.number - b.number);
  const issues = all.flatMap((i): AgendaItem[] => {
    const kind = issueKind(i);
    return kind ? [{ kind, question: i.title, number: i.number, url: i.url, detail: kind === "continuity" ? latestConflict(i) : i.body }] : [];
  });
  const sparks = findGapCandidates(worldDir)
    .filter((c) => c.reason === "spark" && !all.some((i) => gapInPlay(i, c.id)))
    .map((c): AgendaItem => ({ kind: "spark", question: c.question!, file: c.file, id: c.id }));
  return [...issues, ...sparks].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
