/**
 * robots.txt parsing and matching, following RFC 9309. Pure: no I/O.
 *
 * - Use the group(s) naming our product token. Otherwise use the `*` group(s). With neither, everything is allowed.
 * - The longest matching pattern wins. On a tie, Allow wins. `*` is a wildcard and a trailing `$` anchors the end.
 * - `/robots.txt` itself is always allowed.
 * - Crawl-delay isn't in the RFC, but we honour it when present (ADR 0005: be polite).
 */

export interface RobotsPolicy {
  /** `pathAndQuery` is the URL's pathname plus its search string, e.g. "/v1/boards/x/jobs?content=true". */
  isAllowed(pathAndQuery: string): boolean;
  readonly crawlDelaySeconds: number | null;
}

export const ALLOW_ALL: RobotsPolicy = { isAllowed: () => true, crawlDelaySeconds: null };

interface Rule {
  allow: boolean;
  /** Pattern length decides precedence (longest match wins). */
  length: number;
  regex: RegExp;
}

interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelaySeconds: number | null;
}

export function parseRobots(text: string, productToken: string): RobotsPolicy {
  const groups = parseGroups(text);
  const token = productToken.toLowerCase();

  let matched = groups.filter((g) => g.agents.includes(token));
  if (matched.length === 0) matched = groups.filter((g) => g.agents.includes("*"));
  if (matched.length === 0) return ALLOW_ALL;

  const rules = matched.flatMap((g) => g.rules);
  const crawlDelaySeconds = matched.map((g) => g.crawlDelaySeconds).find((d) => d !== null) ?? null;

  return {
    crawlDelaySeconds,
    isAllowed(pathAndQuery) {
      if (pathAndQuery === "/robots.txt") return true;
      let best: Rule | null = null;
      for (const rule of rules) {
        if (!rule.regex.test(pathAndQuery)) continue;
        if (!best || rule.length > best.length || (rule.length === best.length && rule.allow && !best.allow)) {
          best = rule;
        }
      }
      return best ? best.allow : true;
    },
  };
}

function parseGroups(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  // Consecutive User-agent lines share one group. A rule line ends the run of agent lines.
  let collectingAgents = false;

  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === "user-agent") {
      if (!current || !collectingAgents) {
        current = { agents: [], rules: [], crawlDelaySeconds: null };
        groups.push(current);
      }
      // Match on the product token only, e.g. "Googlebot/2.1" -> "googlebot".
      current.agents.push(value.split("/")[0]!.trim().toLowerCase());
      collectingAgents = true;
      continue;
    }

    // Records outside the group grammar (Sitemap, Content-Signal, ...) don't end a run of agent lines.
    if (key !== "allow" && key !== "disallow" && key !== "crawl-delay") continue;
    collectingAgents = false;
    if (!current) continue; // rules before any User-agent line belong to no group

    if (key === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) current.crawlDelaySeconds ??= seconds;
    } else if (value !== "") {
      // An empty "Disallow:" means nothing is disallowed, so it adds no rule.
      current.rules.push({ allow: key === "allow", length: value.length, regex: toRegex(value) });
    }
  }
  return groups;
}

function toRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}
