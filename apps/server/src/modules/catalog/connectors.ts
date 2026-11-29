import {
  ashbyConnector,
  greenhouseConnector,
  himalayasConnector,
  leverConnector,
  type JobSourceConnector,
  type PollableProvider,
} from "@jobhunter/core";

/** Connectors available to the catalog. Adding a source means one entry here (and, for ATS boards, one case below). */
export const CONNECTORS: Readonly<Record<string, JobSourceConnector<unknown, unknown>>> = {
  greenhouse: greenhouseConnector,
  lever: leverConnector,
  ashby: ashbyConnector,
  himalayas: himalayasConnector,
};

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

export const FEED_TARGETS: readonly FeedTarget[] = HIMALAYAS_QUERIES.map((query) => ({
  connectorId: "himalayas",
  config: { query, country: "IN" },
  label: `Himalayas · ${query} (open to India)`,
  intervalMinutes: 240,
}));
