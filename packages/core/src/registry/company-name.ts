/**
 * The registry key for a company: "Stripe, Inc." and "stripe" are the same company.
 *
 * Deliberately conservative: only legal-entity suffixes are removed. Descriptors such as "Software" or
 * "Technologies" are kept, because "Razorpay Software" vs "Razorpay" needs fuzzy matching (Phase 3),
 * not a key that could merge two different companies.
 */

const LEGAL_SUFFIXES = new Set([
  "private",
  "pvt",
  "limited",
  "ltd",
  "inc",
  "incorporated",
  "llc",
  "llp",
  "corp",
  "corporation",
  "co",
  "company",
  "plc",
  "gmbh",
  "ag",
  "sa",
  "bv",
  "pte",
  "pty",
]);

export function normalizeCompanyName(name: string): string {
  const tokens = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // drop accents: Société -> Societe
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens[0] === "the" && tokens.length > 1) tokens.shift();
  // Remove trailing legal suffixes ("Pvt. Ltd.", "Private Limited", "Inc."), but never the last remaining word.
  while (tokens.length > 1 && LEGAL_SUFFIXES.has(tokens[tokens.length - 1]!)) tokens.pop();

  return tokens.join(" ");
}
