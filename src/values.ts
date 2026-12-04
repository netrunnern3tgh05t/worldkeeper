export const isFilledString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/** The first line of an error's message, for one-line problem messages. */
export const firstLine = (error: unknown) => (error instanceof Error ? error.message : String(error)).split("\n")[0];
