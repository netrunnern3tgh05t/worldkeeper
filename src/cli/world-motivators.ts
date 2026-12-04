#!/usr/bin/env node
import { MOTIVATOR_TICKET_TITLE, TicketError, findMotivators, openMotivatorTicket } from "../motivators.js";
import { parseArgs, requireDirectory } from "./args.js";

const { flags, positionals } = parseArgs(
  {
    usage:
      "Usage: world-motivators [world-dir] [--json] [--open-ticket]\n\n" +
      "Lists the world's motivators: story hooks, conflicts, mysteries and cataclysms.\n" +
      `Exit 0: it has at least one. Exit 1: it has none. With --open-ticket and none, opens the\n` +
      `gap ticket "${MOTIVATOR_TICKET_TITLE}" (once) and prints its URL.\n`,
    flags: ["--json", "--open-ticket"],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-motivators", worldDir);

const motivators = findMotivators(worldDir);
let ticket: string | undefined;
if (flags.has("--open-ticket")) {
  try {
    ticket = openMotivatorTicket(worldDir);
  } catch (error) {
    if (!(error instanceof TicketError)) throw error;
    process.stderr.write(`world-motivators: ${error.message}\n`);
    process.exit(2);
  }
}
const ok = motivators.length > 0;
if (flags.has("--json")) {
  process.stdout.write(JSON.stringify({ ok, motivators, ...(ticket ? { ticket } : {}) }, null, 2) + "\n");
} else if (ok) {
  process.stdout.write(`world-motivators: ${motivators.map((m) => `${m.name} (${m.subtype})`).join(", ")}.\n`);
} else {
  process.stdout.write(`world-motivators: none.${ticket ? ` Ticket: ${ticket}` : ""}\n`);
}
process.exitCode = ok ? 0 : 1;
