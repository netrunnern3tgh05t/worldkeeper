import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonElements } from "../canon-elements.js";

/** A fingerprint of the world's canon elements: it changes when the agent writes to canon. */
export function canonPrint(world: string | undefined): string {
  if (!world || !existsSync(world)) return "";
  const hash = createHash("sha256");
  for (const e of [...canonElements(world)].sort((a, b) => a.file.localeCompare(b.file))) hash.update(`${e.file}\0${readFileSync(join(world, e.file))}\0`);
  return hash.digest("hex");
}
