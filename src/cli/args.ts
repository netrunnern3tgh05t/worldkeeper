/** Shared argument handling for the CLIs: --help prints usage (exit 0), bad arguments exit 2. */
import { statSync } from "node:fs";

export interface CliSpec {
  usage: string;
  flags: readonly string[];
  /** How many positional arguments are accepted. */
  positionals: { min: number; max: number };
}

export function parseArgs(spec: CliSpec, argv: string[]): { flags: Set<string>; positionals: string[] } {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(spec.usage);
    process.exit(0);
  }
  const flags = new Set(argv.filter((a) => a.startsWith("-")));
  const positionals = argv.filter((a) => !a.startsWith("-"));
  const unknown = [...flags].filter((f) => !spec.flags.includes(f));
  if (unknown.length > 0) usageError(spec, `unknown option ${unknown.join(", ")}`);
  if (positionals.length < spec.positionals.min || positionals.length > spec.positionals.max) {
    usageError(spec, "wrong number of arguments");
  }
  return { flags, positionals };
}

export function usageError(spec: CliSpec, reason: string): never {
  process.stderr.write(`${reason}\n\n${spec.usage}`);
  process.exit(2);
}

/** Exit 2 unless `path` is an existing directory. */
export function requireDirectory(command: string, path: string): void {
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    process.stderr.write(`${command}: ${path} is not a directory.\n`);
    process.exit(2);
  }
}
