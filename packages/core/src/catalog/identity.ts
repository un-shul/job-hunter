/**
 * Identity helpers for deduplication. Pure.
 * The strongest identity is the ATS job reference (provider, board, job id). Canonical URLs are the fallback.
 */

/** Query parameters that track the visit rather than identify the job. Note: gh_jid identifies a job and is kept. */
const TRACKING_PARAMS = new Set([
  "gh_src",
  "lever-source",
  "lever-origin",
  "source",
  "src",
  "ref",
  "referrer",
  "trk",
  "trackingid",
  "refid",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
]);

/** A stable form of a job URL: lower-case host, no fragment, no tracking parameters, sorted query, no trailing slash. */
export function canonicalizeUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  const kept = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAMS.has(key.toLowerCase()) && !key.toLowerCase().startsWith("utm_"))
    .sort(([a], [b]) => a.localeCompare(b));
  url.search = new URLSearchParams(kept).toString();
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

/** For matching and fuzzy comparison: lower case, punctuation removed except C++ / C# / .NET style symbols. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\.+(?=\s|$)/g, " ") // dots ending a word ("Sr."), but keep ".net" and "node.js"
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic JSON (object keys sorted at every level), so the same content always hashes the same,
 * however a source orders its fields.
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}
