/** Where the vault machinery lives in a world repo. */
export const TEMPLATES_FOLDER = "_templates";
export const SCHEMA_FOLDER = "_schema";
export const WORLD_TYPES_FILE = `${SCHEMA_FOLDER}/types.yaml`;

/** Folders that are vault machinery, not world content. */
export const MACHINERY_FOLDERS: readonly string[] = [TEMPLATES_FOLDER, SCHEMA_FOLDER];
