import type { z } from "zod";
import type { NormalizedJob } from "../catalog/job";
import type { HttpPort } from "./http";

/**
 * A job source: an ATS board API (Greenhouse, Lever, ...), a feed (Himalayas) or an aggregator (Adzuna).
 * Adding a source means writing one of these and registering it. Nothing else changes.
 *
 * Connectors never touch the database. All network I/O goes through `ctx.http`, so they can be
 * tested against recorded responses.
 */
export interface JobSourceConnector<Config, Cursor = never> {
  readonly id: string;
  readonly kind: "ats_board" | "feed" | "aggregator";
  /** Validates a target's config (board key, search query, ...) when it's saved. */
  readonly configSchema: z.ZodType<Config>;
  readonly capabilities: SourceCapabilities;
  readonly policy: SourcePolicy;

  /** Fetch one page. Return `next: null` when the listing is complete. */
  fetchPage(ctx: FetchContext, config: Config, cursor: Cursor | null): Promise<FetchPage<Cursor>>;

  /** Pure: raw payload to normalized job. It can be re-run over stored raw records when normalization improves. */
  normalize(record: RawRecord, config: Config, context: NormalizeContext): NormalizeResult;
}

/** What the platform knows that the payload may not, for example the registry's name for the company. */
export interface NormalizeContext {
  /** The company as named in the registry, e.g. "Razorpay" rather than "Razorpay Software Private Limited". */
  companyName: string | null;
}

export interface SourceCapabilities {
  /** False for snippet-only sources (Adzuna, Jooble): their jobs are stored as leads. */
  fullDescription: boolean;
  /** True when one complete fetch lists every open job for the target, so absence means closed. */
  completeSnapshot: boolean;
}

/** The source's terms, as data the platform enforces. `termsUrl` points to the clause we rely on. */
export interface SourcePolicy {
  /** Never poll one target more often than this. */
  minIntervalMinutes: number;
  dailyRequestBudget: number | null;
  attribution: { label: string; href: string } | null;
  /** "source_link": the source's terms require that Apply uses its own link (for example Himalayas). */
  applyVia: "employer" | "source_link";
  purgeOnExpiry: boolean;
  termsUrl: string;
}

export interface FetchContext {
  http: HttpPort;
  signal: AbortSignal;
  now(): Date;
}

export interface RawRecord {
  externalId: string;
  /** Stored verbatim (jsonb), so normalization can be re-run later. */
  payload: unknown;
}

export interface FetchPage<Cursor> {
  records: RawRecord[];
  next: Cursor | null;
}

export type NormalizeResult = { ok: true; job: NormalizedJob } | { ok: false; reason: string };
