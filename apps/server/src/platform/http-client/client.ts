import {
  BlockedError,
  HttpError,
  HttpStatusError,
  TransientHttpError,
  type HttpGetOptions,
  type HttpPort,
  type HttpResponse,
} from "@jobhunter/core";
import type { Logger } from "../logger";
import { ALLOW_ALL, parseRobots, type RobotsPolicy } from "./robots";

/**
 * The only way the app talks to job sources (ADR 0005, architecture §10.4):
 * - robots.txt is checked before every request, including each redirect hop (RFC 9309; cached 24 h).
 * - Requests are spaced per host: at least `minHostIntervalMs`, or the site's Crawl-delay if longer.
 * - 429 and 5xx are retried with jittered exponential backoff, honouring Retry-After.
 * - Challenge pages and 401/403/406/451 raise BlockedError and are never retried or worked around.
 * - The User-Agent is honest and descriptive, with no personal details.
 */

export const ROBOTS_TOKEN = "JobHunterPersonal";
export const USER_AGENT = `${ROBOTS_TOKEN}/0.1 (single-user job search; respects robots.txt)`;

export interface PoliteHttpClientOptions {
  log: Logger;
  userAgent?: string;
  robotsToken?: string;
  fetch?: typeof globalThis.fetch;
  /** Milliseconds since the epoch. Injected so tests control time. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  minHostIntervalMs?: number;
  timeoutMs?: number;
  /** Retries after the first attempt. */
  maxRetries?: number;
  /**
   * Per-host rules, by hostname. `robotsExempt` is only for an official API that issues us a key and whose
   * terms permit our use (ADR 0012); every other politeness rule still applies. `minIntervalMs` slows a host
   * down to its documented rate limit.
   */
  hostRules?: Readonly<Record<string, HostRule>>;
  /** If a server asks us to wait longer than this, give up for this run instead of blocking a worker. */
  maxRetryAfterMs?: number;
  maxRedirects?: number;
  maxBodyBytes?: number;
  robotsTtlMs?: number;
  /** How long to wait before re-trying a robots.txt that returned 5xx or failed. */
  robotsFailureTtlMs?: number;
}

export interface HostRule {
  robotsExempt?: true;
  minIntervalMs?: number;
}

const HOUR = 60 * 60 * 1000;
/** Query parameters that carry credentials (Adzuna's app_id and app_key). Never logged, never kept in errors. */
const SECRET_PARAMS = /^(app_id|app_key|api_key|apikey|key|token|access_token|client_secret)$/i;

/** The URL with credential parameters masked: for logs and error messages, which end up on screen and on disk. */
export function redactUrl(url: URL): string {
  if (![...url.searchParams.keys()].some((k) => SECRET_PARAMS.test(k))) return url.href;
  const safe = new URL(url.href);
  for (const key of [...safe.searchParams.keys()]) if (SECRET_PARAMS.test(key)) safe.searchParams.set(key, "REDACTED");
  return safe.href;
}
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const FORBIDDEN = new Set([401, 403, 406, 451]);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** RFC 9309 asks parsers to handle at least 500 KiB. Anything beyond that is ignored. */
const ROBOTS_MAX_BYTES = 512 * 1024;
const CHALLENGE_MARKERS = ["challenges.cloudflare.com", "cf-chl-", "<title>just a moment", "captcha-delivery.com"];

interface HostState {
  nextAt: number;
  queue: Promise<void>;
}

interface CachedRobots {
  policy: RobotsPolicy | "unavailable";
  expiresAt: number;
}

export function createPoliteHttpClient(options: PoliteHttpClientOptions): HttpPort {
  const log = options.log;
  const userAgent = options.userAgent ?? USER_AGENT;
  const robotsToken = options.robotsToken ?? ROBOTS_TOKEN;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options.random ?? Math.random;
  const minHostIntervalMs = options.minHostIntervalMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const maxRetries = options.maxRetries ?? 3;
  const maxRetryAfterMs = options.maxRetryAfterMs ?? 120_000;
  const maxRedirects = options.maxRedirects ?? 5;
  const maxBodyBytes = options.maxBodyBytes ?? 50 * 1024 * 1024;
  const robotsTtlMs = options.robotsTtlMs ?? 24 * HOUR;
  const robotsFailureTtlMs = options.robotsFailureTtlMs ?? HOUR;
  const hostRules = options.hostRules ?? {};

  const hosts = new Map<string, HostState>();
  const robotsCache = new Map<string, CachedRobots>();

  /** Waits for this host's next free slot and reserves it. Concurrent callers queue in order. */
  function waitForTurn(host: string, intervalMs: number): Promise<void> {
    const state = hosts.get(host) ?? { nextAt: 0, queue: Promise.resolve() };
    hosts.set(host, state);
    const turn = state.queue.then(async () => {
      const wait = state.nextAt - now();
      if (wait > 0) await sleep(wait);
      state.nextAt = now() + intervalMs;
    });
    state.queue = turn.catch(() => undefined);
    return turn;
  }

  function send(url: URL, accept: string, redirect: "follow" | "manual", signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(timeoutMs);
    return fetchImpl(url, {
      redirect,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { "user-agent": userAgent, accept },
    });
  }

  async function robotsFor(url: URL): Promise<RobotsPolicy> {
    const cached = robotsCache.get(url.origin);
    if (cached && cached.expiresAt > now()) {
      if (cached.policy === "unavailable") {
        throw new TransientHttpError(
          `robots.txt for ${url.origin} is temporarily unavailable`,
          redactUrl(url),
          null,
          null,
        );
      }
      return cached.policy;
    }

    let policy: RobotsPolicy | "unavailable";
    const robotsUrl = new URL("/robots.txt", url.origin);
    try {
      await waitForTurn(url.host, minHostIntervalMs);
      const res = await send(robotsUrl, "text/plain", "follow");
      if (res.ok) {
        policy = parseRobots(await readBody(res, robotsUrl, ROBOTS_MAX_BYTES, true), robotsToken);
      } else {
        await discard(res);
        // RFC 9309 §2.3.1.3: a 4xx means no robots.txt, so anything is allowed.
        // §2.3.1.4: a 5xx means assume complete disallow for now.
        policy = res.status >= 400 && res.status < 500 ? ALLOW_ALL : "unavailable";
      }
    } catch (err) {
      log.warn({ err, url: robotsUrl.href }, "robots.txt fetch failed");
      policy = "unavailable";
    }

    const ttl = policy === "unavailable" ? robotsFailureTtlMs : robotsTtlMs;
    robotsCache.set(url.origin, { policy, expiresAt: now() + ttl });
    if (policy === "unavailable") {
      throw new TransientHttpError(
        `robots.txt for ${url.origin} is temporarily unavailable`,
        redactUrl(url),
        null,
        null,
      );
    }
    return policy;
  }

  async function backoff(attempt: number, retryAfterMs: number | null): Promise<void> {
    if (retryAfterMs !== null) return sleep(retryAfterMs);
    // "Equal jitter": half fixed, half random, capped at 30 s.
    const ceiling = Math.min(30_000, 1000 * 2 ** attempt);
    return sleep(ceiling / 2 + random() * (ceiling / 2));
  }

  type Outcome = { kind: "redirect"; location: string } | { kind: "response"; response: HttpResponse };

  /** A network failure (refused, reset, timed out) before or during the body: back off and retry, then report it as transient. */
  async function retryNetworkFailure(err: unknown, url: URL, attempt: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw err; // the caller cancelled: don't retry
    if (attempt >= maxRetries) {
      throw new TransientHttpError(`Request failed: ${describe(err)}`, redactUrl(url), null, null, { cause: err });
    }
    log.warn({ url: redactUrl(url), attempt, err }, "request failed, retrying");
    await backoff(attempt, null);
  }

  async function attemptWithRetries(url: URL, robots: RobotsPolicy, opts: HttpGetOptions): Promise<Outcome> {
    const intervalMs = Math.max(
      minHostIntervalMs,
      hostRules[url.hostname]?.minIntervalMs ?? 0,
      (robots.crawlDelaySeconds ?? 0) * 1000,
    );
    const accept = opts.accept ?? "application/json";

    for (let attempt = 0; ; attempt++) {
      await waitForTurn(url.host, intervalMs);

      let res: Response;
      let challenge: string | null;
      try {
        res = await send(url, accept, "manual", opts.signal);
        challenge = await detectChallenge(res, url); // may read an error page's body
      } catch (err) {
        await retryNetworkFailure(err, url, attempt, opts.signal);
        continue;
      }
      if (challenge) throw new BlockedError("challenge", redactUrl(url), res.status, challenge);
      if (FORBIDDEN.has(res.status)) {
        await discard(res);
        throw new BlockedError("forbidden", redactUrl(url), res.status);
      }

      if (RETRYABLE.has(res.status)) {
        await discard(res);
        const retryAfterMs = parseRetryAfter(res.headers.get("retry-after"), now());
        if (retryAfterMs !== null && retryAfterMs > maxRetryAfterMs) {
          throw new TransientHttpError(
            `HTTP ${res.status}; asked to wait ${retryAfterMs} ms`,
            redactUrl(url),
            res.status,
            retryAfterMs,
          );
        }
        if (attempt < maxRetries) {
          log.warn({ url: redactUrl(url), status: res.status, attempt }, "retryable response, backing off");
          await backoff(attempt, retryAfterMs);
          continue;
        }
        throw new TransientHttpError(
          `HTTP ${res.status} after ${attempt + 1} attempts`,
          redactUrl(url),
          res.status,
          retryAfterMs,
        );
      }

      if (REDIRECTS.has(res.status)) {
        await discard(res);
        const location = res.headers.get("location");
        if (!location)
          throw new HttpStatusError(`HTTP ${res.status} without a Location header`, redactUrl(url), res.status);
        return { kind: "redirect", location };
      }

      if (res.status < 200 || res.status >= 300) {
        await discard(res);
        throw new HttpStatusError(`HTTP ${res.status}`, redactUrl(url), res.status);
      }

      let body: string;
      try {
        body = await readBody(res, url, maxBodyBytes, false);
      } catch (err) {
        if (err instanceof HttpError) throw err; // too large: retrying won't change that
        await retryNetworkFailure(err, url, attempt, opts.signal); // the timeout covers the body too
        continue;
      }
      return {
        kind: "response",
        response: { status: res.status, url: url.href, headers: Object.fromEntries(res.headers), body },
      };
    }
  }

  return {
    async get(target, opts = {}) {
      let url = new URL(target);
      for (let hop = 0; hop <= maxRedirects; hop++) {
        // A keyed API whose terms permit our use (ADR 0012) is exempt from robots.txt, and only that.
        const robots = hostRules[url.hostname]?.robotsExempt ? ALLOW_ALL : await robotsFor(url);
        if (!robots.isAllowed(url.pathname + url.search)) {
          throw new BlockedError("robots", redactUrl(url), null, "disallowed by robots.txt");
        }
        const outcome = await attemptWithRetries(url, robots, opts);
        if (outcome.kind === "response") return outcome.response;
        url = new URL(outcome.location, url);
      }
      throw new HttpStatusError(`More than ${maxRedirects} redirects`, redactUrl(new URL(target)), 310);
    },
  };
}

/** Recognises bot-challenge pages (Cloudflare, DataDome). They're a stop signal, not an error to retry. */
async function detectChallenge(res: Response, url: URL): Promise<string | null> {
  if (res.headers.get("cf-mitigated") === "challenge") {
    await discard(res);
    return "Cloudflare challenge";
  }
  const isHtml = (res.headers.get("content-type") ?? "").includes("html");
  if (!isHtml || ![403, 429, 503].includes(res.status)) return null;
  // This reads the body. That's fine, because none of these statuses returns a body to the caller.
  const text = (await readBody(res, url, 64 * 1024, true)).toLowerCase();
  const marker = CHALLENGE_MARKERS.find((m) => text.includes(m));
  return marker ? `challenge page (${marker})` : null;
}

async function readBody(res: Response, url: URL, maxBytes: number, truncate: boolean): Promise<string> {
  const declared = Number(res.headers.get("content-length"));
  if (!truncate && Number.isFinite(declared) && declared > maxBytes) {
    await discard(res);
    throw new HttpError(`Response too large (${declared} bytes > ${maxBytes})`, redactUrl(url));
  }
  if (!res.body) return "";

  // Node's fetch types leave stream chunks as `any`. Bytes are what fetch actually yields.
  const reader: ReadableStreamDefaultReader<Uint8Array> = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      if (!truncate) throw new HttpError(`Response too large (> ${maxBytes} bytes)`, redactUrl(url));
      chunks.push(value.subarray(0, value.byteLength - (size - maxBytes)));
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function discard(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // Already consumed or closed. Nothing to release.
  }
}

/** Retry-After is either delay-seconds or an HTTP date (RFC 9110 §10.2.3). */
export function parseRetryAfter(value: string | null, nowMs: number): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? null : Math.max(0, date - nowMs);
}

function describe(err: unknown): string {
  if (err instanceof Error) {
    return err.name === "TimeoutError" ? "timed out" : err.message;
  }
  return String(err);
}
