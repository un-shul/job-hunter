import { createHash } from "node:crypto";

/** Content fingerprints for raw records and postings. Pair it with core's stableStringify for objects. */
export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
