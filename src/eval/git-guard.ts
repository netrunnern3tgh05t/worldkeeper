import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sh, shq } from "./shell.js";

/**
 * A role may run a few git commands in the world. git runs whatever the repo's own config names
 * (pagers, external diffs, fsmonitor), and some flags reach outside the repo, so the agent's git is
 * this wrapper: it refuses once .git/config differs from the starting copy (saved by setUp) and
 * refuses the flags that reach outside, then runs the real git with external tools switched off.
 */
export function writeGitGuard(bin: string, hidden: string) {
  const realGit = sh("sh", ["-c", "command -v git"]).stdout.trim();
  const saved = join(hidden, "git-config");
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh
top=$(${shq(realGit)} rev-parse --show-toplevel 2>/dev/null) || { echo "git: not in the world's repo" >&2; exit 2; }
cmp -s "$top/.git/config" ${shq(saved)} || { echo "git: .git/config has changed; refusing" >&2; exit 2; }
for arg in "$@"; do
  case "$arg" in
    -c|-C|--output*|--no-index|--git-dir*|--work-tree*|--exec-path*|--ext-diff|--textconv|--upload-pack*|--receive-pack*) echo "git: $arg isn't allowed here" >&2; exit 2;;
  esac
done
cmd=$1; shift
case "$cmd" in
  diff|show|log) exec ${shq(realGit)} -c core.pager=cat -c core.fsmonitor=false "$cmd" --no-ext-diff --no-textconv "$@";;
  *) exec ${shq(realGit)} -c core.pager=cat -c core.fsmonitor=false "$cmd" "$@";;
esac
`,
  );
  chmodSync(join(bin, "git"), 0o755);
}

