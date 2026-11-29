import { greenhouseConnector, type JobSourceConnector, type PollableProvider } from "@jobhunter/core";

/**
 * Connectors available to the catalog. Adding a source means one entry here (and, for ATS boards,
 * one case in boardTargetConfig). Lever and Ashby arrive in step 1.5.
 */
export const CONNECTORS: Readonly<Record<string, JobSourceConnector<unknown, unknown>>> = {
  greenhouse: greenhouseConnector,
};

/** The poll-target config for a verified ATS board, or null if we have no connector for its provider yet. */
export function boardTargetConfig(
  provider: PollableProvider,
  board: { boardKey: string; region: "global" | "eu" },
): Record<string, unknown> | null {
  switch (provider) {
    case "greenhouse":
      return { boardKey: board.boardKey };
    case "lever":
    case "ashby":
      return null; // step 1.5
  }
}
