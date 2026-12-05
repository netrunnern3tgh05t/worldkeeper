/**
 * How the tool marks its own work, so a later sync can tell it from the creator's: a trailer on its
 * commits, and an HTML comment on its issue comments.
 */

/** The commit trailer: `World-Tool: sync`. The last commit carrying it is where the last sync ended. */
export const TOOL_TRAILER = "World-Tool";
export const toolTrailer = (kind: "publish" | "sync" | "session") => `${TOOL_TRAILER}: ${kind}`;

export type CommentKind = "synced" | "continuity";

/** The invisible marker ending a tool comment: `<!-- world-tool:synced abc123 -->`. */
export const commentMark = (kind: CommentKind, detail = "") => `<!-- world-tool:${kind}${detail ? ` ${detail}` : ""} -->`;

/** The kind of tool comment this is, or undefined for one the creator wrote. */
export function markedKind(body: string): CommentKind | undefined {
  return /<!-- world-tool:(synced|continuity)\b/.exec(body)?.[1] as CommentKind | undefined;
}
