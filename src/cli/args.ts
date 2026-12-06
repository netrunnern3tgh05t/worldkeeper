/** Shared argument handling for the CLIs: --help prints usage (exit 0), bad arguments exit 2. */
import { statSync } from "node:fs";

export interface CliSpec {
  usage: string;
  flags: readonly string[];
  /** Options that take a value: `--issues 1,2` or `--issues=1,2`. */
  options?: readonly string[];
  /** Options that take a value and may be given more than once: `--ref a.png --ref b.png`. */
  repeatable?: readonly string[];
  /** How many positional arguments are accepted. */
  positionals: { min: number; max: number };
}

export function parseArgs(
  spec: CliSpec,
  argv: string[],
): { flags: Set<string>; positionals: string[]; options: Map<string, string>; repeated: Map<string, string[]> } {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(spec.usage);
    process.exit(0);
  }
  const options = new Map<string, string>();
  const repeated = new Map<string, string[]>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const [name, inline] = argv[i].split(/=(.*)/s, 2);
    const repeatable = spec.repeatable?.includes(name) ?? false;
    if (!spec.options?.includes(name) && !repeatable) {
      rest.push(argv[i]);
      continue;
    }
    const value = inline ?? argv[++i];
    if (value === undefined || value.startsWith("-")) usageError(spec, `${name} needs a value`);
    if (repeatable) repeated.set(name, [...(repeated.get(name) ?? []), value]);
    else if (options.has(name)) usageError(spec, `${name} given twice`);
    else options.set(name, value);
  }
  const flags = new Set(rest.filter((a) => a.startsWith("-")));
  const positionals = rest.filter((a) => !a.startsWith("-"));
  const unknown = [...flags].filter((f) => !spec.flags.includes(f));
  if (unknown.length > 0) usageError(spec, `unknown option ${unknown.join(", ")}`);
  if (positionals.length < spec.positionals.min || positionals.length > spec.positionals.max) {
    usageError(spec, "wrong number of arguments");
  }
  return { flags, positionals, options, repeated };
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
