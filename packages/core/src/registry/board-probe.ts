import { z } from "zod";
import type { AtsProvider } from "./ats-provider";
import type { BoardRegion } from "./detect";

/**
 * Providers we can poll in Phase 1. SmartRecruiters has a public API, but its API host's robots.txt
 * disallows us, so it is deliberately absent (ADR 0005). Everything else is a known blind spot for now.
 */
export const POLLABLE_PROVIDERS = ["greenhouse", "lever", "ashby"] as const satisfies readonly AtsProvider[];
export type PollableProvider = (typeof POLLABLE_PROVIDERS)[number];

export function isPollable(provider: AtsProvider): provider is PollableProvider {
  return (POLLABLE_PROVIDERS as readonly string[]).includes(provider);
}

/** Why we can't poll a provider, in words for the UI. */
export function blindSpotReason(provider: AtsProvider | null): string {
  switch (provider) {
    case null:
      return "No ATS board found. The careers page may load jobs with JavaScript. Add a job or board link.";
    case "smartrecruiters":
      return "SmartRecruiters' API host disallows automated access in robots.txt, so we don't poll it (ADR 0005).";
    case "workday":
      return "Workday has no official public job API. Support via published sitemaps is planned for Phase 5.";
    default:
      return "There's no public job feed we can use for this provider yet. It's tracked as a known blind spot.";
  }
}

export interface PollableBoard {
  provider: PollableProvider;
  boardKey: string;
  region: BoardRegion;
}

/** A cheap public request that proves a board exists. Every provider answers 404 for an unknown board (checked live 2026-11-29). */
export function boardProbeUrl(board: PollableBoard): string {
  const key = encodeURIComponent(board.boardKey);
  switch (board.provider) {
    case "greenhouse":
      return `https://boards-api.greenhouse.io/v1/boards/${key}/jobs`;
    case "lever":
      return `https://${board.region === "eu" ? "api.eu.lever.co" : "api.lever.co"}/v0/postings/${key}?mode=json&limit=1`;
    case "ashby":
      return `https://api.ashbyhq.com/posting-api/job-board/${key}`;
  }
}

const GreenhouseProbe = z.object({ jobs: z.array(z.unknown()), meta: z.object({ total: z.number() }).optional() });
const LeverProbe = z.array(z.unknown());
const AshbyProbe = z.object({ jobs: z.array(z.unknown()) });

/**
 * Pure: what a successful (200) probe says.
 * Throws if the body isn't the shape we expect. That means the API changed, and failing loudly is the point.
 */
export function parseBoardProbe(provider: PollableProvider, body: string): { jobCount: number | null } {
  const json: unknown = JSON.parse(body);
  switch (provider) {
    case "greenhouse": {
      const parsed = GreenhouseProbe.parse(json);
      return { jobCount: parsed.meta?.total ?? parsed.jobs.length };
    }
    case "lever":
      LeverProbe.parse(json);
      return { jobCount: null }; // fetched with limit=1, so the count is unknown
    case "ashby":
      return { jobCount: AshbyProbe.parse(json).jobs.length };
  }
}
