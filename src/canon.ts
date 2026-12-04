import { BUILT_IN_TYPES, NON_ELEMENT_CANON_FOLDERS } from "./schema.js";

/** The canon folders every world repo has. */
export const CANON_FOLDERS: readonly string[] = [...BUILT_IN_TYPES.map((t) => t.folder), ...NON_ELEMENT_CANON_FOLDERS];
