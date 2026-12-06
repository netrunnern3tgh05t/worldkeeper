#!/usr/bin/env node
/** Regenerate llms.txt at the repo's root from the skills' and roles' frontmatter: npm run llms. */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { llmsTxt } from "./llms.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
writeFileSync(join(root, "llms.txt"), llmsTxt(root));
