/**
 * When to poll a target next. Pure.
 *
 * - success: the target's own interval.
 * - transient failure (429, 5xx, timeout): back off from 15 min, doubling, never longer than the interval.
 * - blocked (robots.txt, challenge, 403) or gone (404): wait a day. Never hammer a site that said no (ADR 0005).
 */
export type RunOutcome = "success" | "transient" | "blocked" | "gone";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function nextRunAt(now: Date, intervalMinutes: number, outcome: RunOutcome, consecutiveFailures: number): Date {
  switch (outcome) {
    case "success":
      return new Date(now.getTime() + intervalMinutes * MINUTE);
    case "transient": {
      const backoff = 15 * MINUTE * 2 ** Math.max(0, consecutiveFailures);
      return new Date(now.getTime() + Math.min(backoff, intervalMinutes * MINUTE));
    }
    case "blocked":
    case "gone":
      return new Date(now.getTime() + DAY);
  }
}
