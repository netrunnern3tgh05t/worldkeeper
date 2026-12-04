#!/usr/bin/env node
import { PublishError, publishWorld } from "../publish.js";
import { parseArgs, requireDirectory } from "./args.js";

const { positionals } = parseArgs(
  {
    usage:
      "Usage: world-publish <world-dir> [repo]\n\n" +
      "Makes the world a git repo with Git LFS, makes the first commit, creates the private GitHub\n" +
      "repo `repo` (name or owner/name) and pushes, then creates the world labels. Run again to push\n" +
      "and refresh the labels; repo can then be left out. Exit 1 if a step fails.\n",
    flags: [],
    positionals: { min: 1, max: 2 },
  },
  process.argv.slice(2),
);
const [worldDir, repoName] = positionals;
requireDirectory("world-publish", worldDir);

try {
  const { repo, created } = publishWorld(worldDir, repoName);
  process.stdout.write(`world-publish: ${created ? "created and pushed" : "pushed"} https://github.com/${repo} (private), labels ready.\n`);
} catch (error) {
  if (!(error instanceof PublishError)) throw error;
  process.stderr.write(`world-publish: ${error.message}\n`);
  process.exit(1);
}
