/** Where the vault machinery lives in a world repo. */
export const TEMPLATES_FOLDER = "_templates";
export const SCHEMA_FOLDER = "_schema";
export const WORLD_TYPES_FILE = `${SCHEMA_FOLDER}/types.yaml`;

/** Session logs: how canon was decided, not canon. */
export const SESSIONS_FOLDER = "sessions";

/** Folders that aren't world content: vault machinery and session logs. No type may live in them. */
export const MACHINERY_FOLDERS: readonly string[] = [TEMPLATES_FOLDER, SCHEMA_FOLDER, SESSIONS_FOLDER];
