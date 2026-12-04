/** Quote one argument for a POSIX shell, so a command shown to the user can be pasted as-is. */
export const shellQuote = (arg: string) => (/^[A-Za-z0-9_/.:=@%+,-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`);

export const shellCommand = (program: string, args: readonly string[]) => [program, ...args].map(shellQuote).join(" ");
