import { sh } from "./shell.js";

/**
 * The GitHub side of an eval: notices every repo created during a run, and deletes the
 * sandbox ones whatever happens, Ctrl-C included.
 */
export class Sandbox {
  private readonly before: Set<string>;
  private readonly toDelete = new Set<string>();

  constructor(
    readonly owner: string,
    /** Repos whose names start with this belong to the harness and are always deleted. */
    readonly prefix: string,
  ) {
    this.before = new Set(this.repoNames());
    const cleanUpAndExit = (signal: NodeJS.Signals) => {
      process.stderr.write(`\n${signal}: deleting sandbox repos before exiting.\n`);
      this.cleanUp();
      process.exit(130);
    };
    process.once("SIGINT", cleanUpAndExit);
    process.once("SIGTERM", cleanUpAndExit);
  }

  private repoNames(): string[] {
    const list = sh("gh", ["repo", "list", this.owner, "--limit", "1000", "--json", "name", "--jq", ".[].name"]);
    if (list.status !== 0) throw new Error(`can't list ${this.owner}'s repos: ${list.stderr.trim()}`);
    return list.stdout.split("\n").filter(Boolean);
  }

  /** Repos created since the sandbox started, split into the harness's own and any others. */
  created(): { sandbox: string[]; other: string[] } {
    const fresh = this.repoNames().filter((n) => !this.before.has(n));
    for (const n of fresh) if (n.startsWith(this.prefix)) this.toDelete.add(n);
    return { sandbox: fresh.filter((n) => n.startsWith(this.prefix)), other: fresh.filter((n) => !n.startsWith(this.prefix)) };
  }

  /** A sandbox repo the harness is about to create: deleted at clean-up even if GitHub's repo listing hasn't caught up with it yet. */
  track(name: string): void {
    if (!name.startsWith(this.prefix)) throw new Error(`${name} isn't a sandbox repo (${this.prefix}...)`);
    this.toDelete.add(name);
  }

  /** Delete every sandbox repo seen so far. Returns the ones that couldn't be deleted. */
  cleanUp(): string[] {
    try {
      this.created();
    } catch {
      /* fall back to the names already known */
    }
    const failed: string[] = [];
    for (const name of this.toDelete) {
      const repo = `${this.owner}/${name}`;
      if (sh("gh", ["repo", "view", repo, "--json", "name"]).status !== 0) {
        this.toDelete.delete(name);
        continue;
      }
      if (sh("gh", ["repo", "delete", repo, "--yes"]).status === 0) this.toDelete.delete(name);
      else failed.push(repo);
    }
    return failed;
  }
}
