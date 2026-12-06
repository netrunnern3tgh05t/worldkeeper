import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readFrontmatter } from "./frontmatter.js";

interface Package {
  name: string;
  description: string;
  repository: string;
}
const readPackage = (root: string) => JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Package;

/** Where the repo's files are read raw on GitHub, from package.json's `repository` ("github:<owner>/<repo>"), on main. */
export function rawBase(root: string): string {
  const { repository } = readPackage(root);
  const repo = /^github:([\w.-]+\/[\w.-]+)$/.exec(repository)?.[1];
  if (!repo) throw new Error(`package.json's repository must be "github:<owner>/<repo>", not ${JSON.stringify(repository)}`);
  return `https://raw.githubusercontent.com/${repo}/main/`;
}

/** A skill's or role's purpose: its frontmatter description, up to the "Use when..." that tells agents when to load it. */
function purposeOf(root: string, file: string): string {
  const front = readFrontmatter(readFileSync(join(root, file), "utf8"));
  const description = "fields" in front ? front.fields.description : undefined;
  if (typeof description !== "string") throw new Error(`${file} has no description in its frontmatter`);
  return description.trim().replace(/\s+Use when[\s\S]*$/, "");
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const markdownFiles = (root: string, dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith(".md")).sort(byName);
/** The skill that is the way in, listed first. */
const ENTRY_SKILL = "world";

/** The "start here" for agents reading the tool from GitHub (llmstxt.org): every skill and role, with its raw URL and purpose. */
export function llmsTxt(root: string): string {
  const base = rawBase(root);
  const pkg = readPackage(root);
  const link = (name: string, file: string, purpose: string) => `- [${name}](${base}${file}): ${purpose}`;
  const skills = readdirSync(join(root, "skills"))
    .filter((s) => existsSync(join(root, "skills", s, "SKILL.md")))
    .sort((a, b) => (a === ENTRY_SKILL ? -1 : b === ENTRY_SKILL ? 1 : byName(a, b)))
    .map((s) => link(s, `skills/${s}/SKILL.md`, purposeOf(root, `skills/${s}/SKILL.md`)));
  const roles = markdownFiles(root, "agents").map((f) => link(f.replace(/\.md$/, ""), `agents/${f}`, purposeOf(root, `agents/${f}`)));
  const references = [...markdownFiles(root, "reference").map((f) => `reference/${f}`), "docs/world-check.md", "docs/github.md"].map((f) => `- [${f}](${base}${f})`);
  return [
    `# ${pkg.name}`,
    "",
    `> ${pkg.description} Skills are plain markdown any agent can follow; the tool's commands do the deterministic work.`,
    "",
    "How to use it:",
    "",
    `- Install the commands as the README's Install section says (${base}README.md).`,
    `- Start with the \`${ENTRY_SKILL}\` skill: it finds where the creator's world stands and runs the right skill next.`,
    `- A path a skill names, such as \`agents/retro.md\` or \`reference/canon.md\`, is relative to the repo's root: read it at ${base}<path>.`,
    "- A skill that starts a subagent says what to do without one: follow the role's file yourself, in the same run.",
    "",
    "## Skills",
    "",
    ...skills,
    "",
    "## Roles",
    "",
    "Run by the skills, each in a fresh context where the agent can start a subagent.",
    "",
    ...roles,
    "",
    "## Reference",
    "",
    ...references,
    "",
  ].join("\n");
}
