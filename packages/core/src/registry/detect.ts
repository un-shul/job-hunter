import type { AtsProvider } from "./ats-provider";

/**
 * Recognising which ATS hosts a company's jobs. Pure.
 *
 * - detectFromUrl: from one URL (a job link, a board URL, an API URL or an embed src).
 * - detectFromHtml: from a careers page. It scans every URL in the HTML, including JSON-escaped ones, plus
 *   platform markers. It returns candidates ranked by how often they appear.
 *
 * Detection only proposes. A board enters the registry after it's verified against the live API (registry service).
 */

export type BoardRegion = "global" | "eu";

export interface BoardRef {
  provider: AtsProvider;
  boardKey: string;
  region: BoardRegion;
  /** Present when the URL points at one specific job. */
  jobId: string | null;
}

export interface DetectedBoard extends Omit<BoardRef, "jobId"> {
  /** The URL or marker that identified it, shown to the user. */
  evidence: string;
}

/** Subdomains that are a platform's own pages, not a customer's board. */
const PLATFORM_SUBDOMAINS = new Set(["www", "app", "api", "help", "support", "docs", "status", "blog", "developers"]);

const ref = (provider: AtsProvider, boardKey: string, region: BoardRegion = "global", jobId: string | null = null) =>
  ({ provider, boardKey, region, jobId }) satisfies BoardRef;

function segments(url: URL): string[] {
  return url.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
}

/** Board key from a customer subdomain, e.g. acme.recruitee.com -> "acme". */
function subdomainKey(host: string, suffix: RegExp): string | null {
  const match = suffix.exec(host);
  const key = match?.[1];
  return key && !PLATFORM_SUBDOMAINS.has(key) ? key : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORKDAY_LOCALE = /^[a-z]{2}-[A-Z]{2}$/;

const matchers: Array<(url: URL, host: string, path: string[]) => BoardRef | null> = [
  // Greenhouse. The public API is global even for EU-hosted boards (Groww), so the region is always "global".
  (url, host, [a, b, c, d, e]) => {
    if (host === "boards-api.greenhouse.io") {
      // /v1/boards/{token}/jobs/{id}
      return a === "v1" && b === "boards" && c
        ? ref("greenhouse", c.toLowerCase(), "global", d === "jobs" && e ? e : null)
        : null;
    }
    if (!/^(job-)?boards(\.eu)?\.greenhouse\.io$/.test(host)) return null;
    if (a === "embed") {
      const token = url.searchParams.get("for");
      return token ? ref("greenhouse", token.toLowerCase(), "global", url.searchParams.get("token")) : null;
    }
    if (!a) return null;
    const jobId = b === "jobs" && c && /^\d+$/.test(c) ? c : url.searchParams.get("gh_jid");
    return ref("greenhouse", a.toLowerCase(), "global", jobId);
  },
  // Lever: separate global and EU instances, each with its own API host.
  (_url, host, [a, b, c, d]) => {
    const api = /^api(\.eu)?\.lever\.co$/.exec(host);
    if (api) {
      return a === "v0" && b === "postings" && c
        ? ref("lever", c.toLowerCase(), api[1] ? "eu" : "global", d ?? null)
        : null;
    }
    const jobs = /^jobs(\.eu)?\.lever\.co$/.exec(host);
    if (!jobs || !a) return null;
    return ref("lever", a.toLowerCase(), jobs[1] ? "eu" : "global", b && UUID.test(b) ? b : null);
  },
  // Ashby
  (_url, host, [a, b, c]) => {
    if (host === "api.ashbyhq.com") return a === "posting-api" && b === "job-board" && c ? ref("ashby", c) : null;
    if (host !== "jobs.ashbyhq.com" || !a) return null;
    return ref("ashby", a, "global", b && UUID.test(b) ? b : null);
  },
  // SmartRecruiters
  (_url, host, [a, b, c, d, e]) => {
    if (host === "api.smartrecruiters.com") {
      // /v1/companies/{company}/postings/{id}
      return a === "v1" && b === "companies" && c
        ? ref("smartrecruiters", c, "global", d === "postings" && e ? e : null)
        : null;
    }
    if (host !== "jobs.smartrecruiters.com" && host !== "careers.smartrecruiters.com") return null;
    if (a === "oneclick-ui" && b === "company" && c) return ref("smartrecruiters", c);
    return a ? ref("smartrecruiters", a, "global", b && /^\d+$/.test(b) ? b : null) : null;
  },
  // Workday: tenant + data-centre shard + career site, e.g. nvidia.wd5 / NVIDIAExternalCareerSite
  (_url, host, path) => {
    const match = /^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/.exec(host);
    if (!match) return null;
    const rest = WORKDAY_LOCALE.test(path[0] ?? "") ? path.slice(1) : path;
    const site = rest[0];
    return site && site !== "wday" ? ref("workday", `${match[1]}.${match[2]}/${site}`) : null;
  },
  // Workable. apply.workable.com/j/<code> is a job short-link that doesn't name the account.
  (_url, host, [a, b, c]) =>
    host === "apply.workable.com" && a && a !== "api" && a !== "j"
      ? ref("workable", a, "global", b === "j" && c ? c : null)
      : null,
  // Rippling
  (_url, host, [a]) => (host === "ats.rippling.com" && a ? ref("rippling", a) : null),
  // Providers identified by a customer subdomain
  (_url, host) => {
    const bySubdomain: Array<[AtsProvider, RegExp]> = [
      ["recruitee", /^([a-z0-9-]+)\.recruitee\.com$/],
      ["personio", /^([a-z0-9-]+)\.jobs\.personio\.(?:de|com)$/],
      ["teamtailor", /^([a-z0-9-]+)\.teamtailor\.com$/],
      ["turbohire", /^([a-z0-9-]+)\.turbohire\.co$/],
      ["zoho_recruit", /^([a-z0-9-]+)\.zohorecruit\.(?:com|in|eu)$/],
      ["icims", /^([a-z0-9-]+)\.icims\.com$/],
      ["avature", /^([a-z0-9-]+)\.avature\.net$/],
      ["eightfold", /^([a-z0-9-]+)\.eightfold\.ai$/],
    ];
    for (const [provider, pattern] of bySubdomain) {
      const key = subdomainKey(host, pattern);
      if (key) return ref(provider, key);
    }
    return null;
  },
];

export function detectFromUrl(url: URL): BoardRef | null {
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  const path = segments(url);
  for (const match of matchers) {
    const found = match(url, host, path);
    if (found) return found;
  }
  return null;
}

const URL_IN_TEXT = /(?:https?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[/?#][^\s"'<>\\`)]*)?/gi;

export function detectFromHtml(pageUrl: URL, html: string): DetectedBoard[] {
  // Unescape JSON-encoded URLs ("https:\/\/jobs.lever.co\/cred") and HTML entities in query strings.
  const text = html.replace(/\\\//g, "/").replace(/&amp;/g, "&");
  const found = new Map<string, DetectedBoard & { count: number }>();

  const add = ({ provider, boardKey, region }: Omit<BoardRef, "jobId">, evidence: string) => {
    const key = `${provider}|${boardKey}|${region}`;
    const existing = found.get(key);
    if (existing) existing.count++;
    else found.set(key, { provider, boardKey, region, evidence, count: 1 }); // board-level: no jobId
  };

  const self = detectFromUrl(pageUrl);
  if (self) add(self, pageUrl.href);

  for (const raw of text.match(URL_IN_TEXT) ?? []) {
    let url: URL;
    try {
      url = new URL(raw.startsWith("//") ? `${pageUrl.protocol}${raw}` : raw);
    } catch {
      continue;
    }
    const board = detectFromUrl(url);
    if (board) add(board, url.href);
  }

  // Eightfold often runs on the company's own domain (Microsoft: apply.careers.microsoft.com), with no eightfold.ai URL.
  if (
    ![...found.values()].some((b) => b.provider === "eightfold") &&
    /eightfold/i.test(text) &&
    /pcsx|eightfold\.ai/i.test(text)
  ) {
    add(
      { provider: "eightfold", boardKey: pageUrl.hostname, region: "global" },
      "Eightfold markers on the careers page",
    );
  }

  return [...found.values()].sort((a, b) => b.count - a.count).map(({ count, ...board }) => board);
}
