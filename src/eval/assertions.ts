import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonElements } from "../canon-elements.js";
import { readFrontmatter } from "../frontmatter.js";
import { MOTIVATOR_TICKET_TITLE, findMotivators } from "../motivators.js";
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
  /** The agent talked to the creator at least this many times. */
  min_exchanges?: number;
  /** Criteria a model judges from the creator's notes, the conversation and the files written. */
  judge?: string[];
}

export interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface RunFacts {
  world: string;
  repo: string;
  notes: string;
  transcript: { agent: string; creator: string }[];
  judgeModel: string;
  toolRepo: string;
}

const node = (toolRepo: string, cli: string, args: string[]) => sh("node", [join(toolRepo, "dist", "cli", `${cli}.js`), ...args]);

function readFields(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  const result = readFrontmatter(readFileSync(path, "utf8"));
  return "fields" in result ? result.fields : {};
}

export function assertExpectations(expect: Expectations, run: RunFacts): Check[] {
  const checks: Check[] = [];
  const check = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });
  const { world, repo, toolRepo } = run;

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
    const files = existsSync(world)
      ? ["PURPOSE.md", "world.yaml", ...canonElements(world).map((e) => e.file)]
          .filter((f) => existsSync(join(world, f)))
          .map((f) => `--- ${f} ---\n${readFileSync(join(world, f), "utf8")}`)
          .join("\n\n")
      : "(no world was written)";
    const transcript = run.transcript.map((t) => `AGENT: ${t.agent}\nCREATOR: ${t.creator}`).join("\n\n");
    for (const v of judge(expect.judge, { notes: run.notes, transcript, files }, run.judgeModel)) {
      check(`judge: ${v.criterion}`, v.pass, v.reason);
    }
  }
  return checks;
}
