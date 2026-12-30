import {
  ashbyConnector,
  createAdzunaConnector,
  greenhouseConnector,
  himalayasConnector,
  leverConnector,
  type AdzunaCredentials,
  type JobSourceConnector,
  type PollableProvider,
} from "@jobhunter/core";

type Connectors = Readonly<Record<string, JobSourceConnector<unknown, unknown>>>;

/**
 * Connectors available to the catalog. Adding a source means one entry here (and, for ATS boards, one case
 * below). Adzuna is registered only when a key is configured.
 */
export function createConnectors(options: { adzuna: AdzunaCredentials | null }): Connectors {
  return {
    greenhouse: greenhouseConnector,
    lever: leverConnector,
    ashby: ashbyConnector,
    himalayas: himalayasConnector,
    ...(options.adzuna && { adzuna: createAdzunaConnector(options.adzuna) }),
  };
}

export const CONNECTORS = createConnectors({ adzuna: null });

/**
 * HTTP rules for Adzuna's API host (ADR 0012). Its robots.txt disallows all bots, but it issues us a key and
 * its terms permit personal job search. One request every 3 seconds stays under the 25 a minute that
 * third parties cite for the free tier (Adzuna shows the real limits only in your account).
 */
export const ADZUNA_HOST_RULES = { "api.adzuna.com": { robotsExempt: true, minIntervalMs: 3000 } } as const;

/** The poll-target config for a verified ATS board. */
export function boardTargetConfig(
  provider: PollableProvider,
  board: { boardKey: string; region: "global" | "eu" },
): Record<string, unknown> {
  switch (provider) {
    case "greenhouse":
    case "ashby":
      return { boardKey: board.boardKey };
    case "lever":
      return { boardKey: board.boardKey, region: board.region };
  }
}

export interface FeedTarget {
  connectorId: string;
  config: Record<string, unknown>;
  label: string;
  intervalMinutes: number;
}

/**
 * Feed queries, for remote jobs open to India at companies not in the registry.
 * Himalayas allows page 1 only (see the connector), so several narrow queries beat one broad one.
 * Every 4 hours: 6 queries x 6 polls = 36 requests a day.
 */
const HIMALAYAS_QUERIES = [
  "software engineer",
  "software developer",
  "backend engineer",
  "frontend engineer",
  "full stack engineer",
  "mobile engineer",
];

const HIMALAYAS_TARGETS: readonly FeedTarget[] = HIMALAYAS_QUERIES.map((query) => ({
  connectorId: "himalayas",
  config: { query, country: "IN" },
  label: `Himalayas · ${query} (open to India)`,
  intervalMinutes: 240,
}));

/**
 * Adzuna India searches, for jobs at employers we can't poll directly (Workday, Darwinbox, own career sites).
 * Each run reads up to 3 pages of the 50 newest from the last 2 days. Every 3 hours: at most
 * 8 queries x 3 pages x 8 runs = 192 requests a day; usually fewer, because short pages end early.
 */
const ADZUNA_QUERIES = [
  "software engineer",
  "software developer",
  "sde",
  "backend developer",
  "frontend developer",
  "full stack developer",
  "data engineer",
  "machine learning engineer",
];

const ADZUNA_TARGETS: readonly FeedTarget[] = ADZUNA_QUERIES.map((query) => ({
  connectorId: "adzuna",
  config: { query, maxDaysOld: 2, maxPages: 3 },
  label: `Adzuna · ${query} (India)`,
  intervalMinutes: 180,
}));

export function feedTargets(options: { adzuna: boolean }): readonly FeedTarget[] {
  return options.adzuna ? [...HIMALAYAS_TARGETS, ...ADZUNA_TARGETS] : HIMALAYAS_TARGETS;
}

export const FEED_TARGETS = feedTargets({ adzuna: false });
