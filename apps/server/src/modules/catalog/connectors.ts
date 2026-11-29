import {
  ashbyConnector,
  greenhouseConnector,
  leverConnector,
  type JobSourceConnector,
  type PollableProvider,
} from "@jobhunter/core";

/** Connectors available to the catalog. Adding a source means one entry here (and, for ATS boards, one case below). */
export const CONNECTORS: Readonly<Record<string, JobSourceConnector<unknown, unknown>>> = {
  greenhouse: greenhouseConnector,
  lever: leverConnector,
  ashby: ashbyConnector,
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
