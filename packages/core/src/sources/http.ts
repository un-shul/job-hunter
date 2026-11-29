/**
 * The HTTP capability connectors are given. The implementation (politeness, robots.txt, retries)
 * lives in the server's platform layer. Connectors only see this interface, so they stay pure and testable.
 */

export interface HttpGetOptions {
  /** Defaults to application/json. */
  accept?: string;
  signal?: AbortSignal;
}

/** Only successful (2xx) responses are returned. Everything else is thrown as one of the errors below. */
export interface HttpResponse {
  status: number;
  /** Final URL after redirects. */
  url: string;
  headers: Readonly<Record<string, string>>;
  body: string;
}

export interface HttpPort {
  get(url: string, options?: HttpGetOptions): Promise<HttpResponse>;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly url: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

/**
 * The site said no: a robots.txt disallow, a bot challenge (Cloudflare, DataDome) or 401/403/406/451.
 * Never retried automatically and never worked around (ADR 0005).
 */
export class BlockedError extends HttpError {
  constructor(
    readonly reason: "robots" | "challenge" | "forbidden",
    url: string,
    readonly status: number | null,
    detail?: string,
  ) {
    super(`Blocked (${reason}${status ? `, HTTP ${status}` : ""})${detail ? `: ${detail}` : ""}`, url);
  }
}

/** A definitive failure such as 404 or 410, or too many redirects. Retrying won't help. */
export class HttpStatusError extends HttpError {
  constructor(
    message: string,
    url: string,
    readonly status: number,
  ) {
    super(message, url);
  }
}

/** Temporary: 429, 5xx, timeouts, network errors, robots.txt unreachable. Safe to retry on a later run. */
export class TransientHttpError extends HttpError {
  constructor(
    message: string,
    url: string,
    readonly status: number | null,
    readonly retryAfterMs: number | null,
    options?: { cause?: unknown },
  ) {
    super(message, url, options);
  }
}
