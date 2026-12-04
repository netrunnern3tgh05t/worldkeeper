#!/usr/bin/env node
import { formatProblem } from "../problems.js";
import { writeTemplates } from "../templates.js";
import { loadWorldTypes } from "../world-types.js";
import { parseArgs, requireDirectory } from "./args.js";

const { positionals } = parseArgs(
  {
    usage:
      "Usage: world-templates [world-dir]\n\n" +
      "Rewrites _templates/ with one Templater template per subtype: the built-in types\n" +
      "plus the world's own from _schema/types.yaml. Exit 1 if that file is invalid.\n",
    flags: [],
    positionals: { min: 0, max: 1 },
  },
  process.argv.slice(2),
);
const worldDir = positionals[0] ?? ".";
requireDirectory("world-templates", worldDir);

const { types, problems } = loadWorldTypes(worldDir);
if (problems.length > 0) {
  process.stdout.write(`world-templates: wrote nothing.\n${problems.map(formatProblem).join("\n")}\n`);
  process.exit(1);
}
const written = writeTemplates(worldDir, types);
process.stdout.write(`world-templates: wrote ${written.length} templates to _templates/.\n`);
