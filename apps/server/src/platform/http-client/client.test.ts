import { HttpError, HttpStatusError, TransientHttpError, type HttpPort } from "@jobhunter/core";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../test-support/database";
import { createPoliteHttpClient, parseRetryAfter, redactUrl, USER_AGENT, type PoliteHttpClientOptions } from "./client";

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

/** A real local HTTP server. Each test installs its routes; every request is recorded. */
let server: Server;
let base: string;
let routes: Record<string, Handler>;
let requests: { path: string; userAgent: string | undefined }[];

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = req.url ?? "/";
    requests.push({ path, userAgent: req.headers["user-agent"] });
    const handler = routes[path] ?? routes[path.split("?")[0]!];
    if (handler) return handler(req, res);
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Virtual time: sleeping advances the clock instantly and records how long we were asked to wait. */
let clock: number;
let sleeps: number[];

beforeEach(() => {
  routes = {};
  requests = [];
  clock = 1_000_000;
  sleeps = [];
});

function client(overrides: Partial<PoliteHttpClientOptions> = {}): HttpPort {
  return createPoliteHttpClient({
    log: silentLogger,
    now: () => clock,
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    random: () => 0.5,
    timeoutMs: 2_000,
    ...overrides,
  });
}

const json =
  (body: unknown, status = 200, headers: Record<string, string> = {}): Handler =>
  (_req, res) => {
    res.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
  };
const text =
  (body: string, status = 200, headers: Record<string, string> = {}): Handler =>
  (_req, res) => {
    res.writeHead(status, { "content-type": "text/plain", ...headers }).end(body);
  };
/** Fails `failures` times with `status`, then succeeds. */
const flaky = (failures: number, status: number, headers: Record<string, string> = {}): Handler => {
  let calls = 0;
  return (req, res) => (++calls <= failures ? text("busy", status, headers)(req, res) : json({ ok: true })(req, res));
};
const pathsRequested = () => requests.map((r) => r.path);

describe("polite HTTP client", () => {
  it("fetches JSON with an honest User-Agent, checking robots.txt first", async () => {
    routes["/robots.txt"] = text("User-agent: *\nAllow: /");
    routes["/jobs"] = json({ jobs: [1, 2] });

    const res = await client().get(`${base}/jobs`);

    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ jobs: [1, 2] });
    expect(pathsRequested()).toEqual(["/robots.txt", "/jobs"]);
    expect(requests.every((r) => r.userAgent === USER_AGENT)).toBe(true);
    expect(USER_AGENT).not.toMatch(/@|github|gmail/i); // no personal details
  });

  it("caches robots.txt for 24 hours, then fetches it again", async () => {
    routes["/robots.txt"] = text("User-agent: *\nAllow: /");
    routes["/jobs"] = json({});
    const http = client();

    await http.get(`${base}/jobs`);
    await http.get(`${base}/jobs`);
    expect(pathsRequested().filter((p) => p === "/robots.txt")).toHaveLength(1);

    clock += 24 * 60 * 60 * 1000 + 1;
    await http.get(`${base}/jobs`);
    expect(pathsRequested().filter((p) => p === "/robots.txt")).toHaveLength(2);
  });

  it("refuses a disallowed URL without ever requesting it", async () => {
    routes["/robots.txt"] = text("User-agent: *\nDisallow: /private");
    routes["/private/jobs"] = json({});

    await expect(client().get(`${base}/private/jobs`)).rejects.toMatchObject({
      name: "BlockedError",
      reason: "robots",
    });
    expect(pathsRequested()).toEqual(["/robots.txt"]);
  });

  // ADR 0012: Adzuna's API host disallows every bot, but issues us a key and its terms permit our use.
  it("skips robots.txt only for a host with an explicit keyed-API exemption", async () => {
    routes["/robots.txt"] = text("User-agent: *\nDisallow: /");
    routes["/v1/api/jobs"] = json({ results: [] });
    const exempt = client({ hostRules: { "127.0.0.1": { robotsExempt: true } } });
    await expect(exempt.get(`${base}/v1/api/jobs`)).resolves.toMatchObject({ status: 200 });
    expect(pathsRequested()).toEqual(["/v1/api/jobs"]); // robots.txt never fetched

    await expect(client().get(`${base}/v1/api/jobs`)).rejects.toMatchObject({ reason: "robots" }); // everyone else
  });

  it("slows a host down to its own minimum interval", async () => {
    routes["/a"] = json({});
    routes["/b"] = json({});
    const http = client({ minHostIntervalMs: 1000, hostRules: { "127.0.0.1": { minIntervalMs: 3000 } } });
    await http.get(`${base}/a`);
    await http.get(`${base}/b`);
    expect(sleeps).toEqual([1000, 3000]); // robots.txt -> /a uses the default; /a -> /b the host's own
  });

  it("never puts credentials from the URL into errors", async () => {
    routes["/jobs"] = text("down", 500);
    const err: unknown = await client({ minHostIntervalMs: 0, maxRetries: 0 })
      .get(`${base}/jobs?app_id=me&app_key=s3cret&what=sde`)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TransientHttpError);
    expect(JSON.stringify({ ...(err as object), message: (err as Error).message })).not.toMatch(/s3cret|app_id=me/);
    expect(redactUrl(new URL("https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=a&app_key=b&what=sde"))).toBe(
      "https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=REDACTED&app_key=REDACTED&what=sde",
    );
  });

  it("treats a missing robots.txt (404) as allow-all", async () => {
    routes["/jobs"] = json({});
    await expect(client().get(`${base}/jobs`)).resolves.toMatchObject({ status: 200 });
  });

  it("treats a robots.txt 5xx as a temporary disallow, without hammering it", async () => {
    routes["/robots.txt"] = text("down", 503);
    routes["/jobs"] = json({});
    const http = client();

    await expect(http.get(`${base}/jobs`)).rejects.toBeInstanceOf(TransientHttpError);
    await expect(http.get(`${base}/jobs`)).rejects.toBeInstanceOf(TransientHttpError);
    expect(pathsRequested()).toEqual(["/robots.txt"]); // the failure is cached; /jobs never requested
  });

  it("spaces requests to the same host by at least the minimum interval", async () => {
    routes["/a"] = json({});
    routes["/b"] = json({});
    const http = client({ minHostIntervalMs: 1000 });

    await http.get(`${base}/a`); // robots.txt (404) + /a
    await http.get(`${base}/b`);
    expect(sleeps).toEqual([1000, 1000]);
  });

  it("honours a longer Crawl-delay", async () => {
    routes["/robots.txt"] = text("User-agent: *\nCrawl-delay: 5");
    routes["/a"] = json({});
    routes["/b"] = json({});
    const http = client({ minHostIntervalMs: 1000 });

    await http.get(`${base}/a`);
    await http.get(`${base}/b`);
    expect(sleeps).toEqual([1000, 5000]);
  });

  it("retries 5xx with backoff, then succeeds", async () => {
    routes["/jobs"] = flaky(2, 503);
    const res = await client({ minHostIntervalMs: 0 }).get(`${base}/jobs`);
    expect(res.status).toBe(200);
    expect(sleeps).toEqual([750, 1500]); // equal jitter with random = 0.5: 1s, then 2s ceilings
  });

  it("honours Retry-After on 429", async () => {
    routes["/jobs"] = flaky(1, 429, { "retry-after": "7" });
    await client({ minHostIntervalMs: 0 }).get(`${base}/jobs`);
    expect(sleeps).toEqual([7000]);
  });

  it("gives up for this run when asked to wait longer than allowed", async () => {
    routes["/jobs"] = flaky(1, 429, { "retry-after": "3600" });
    await expect(client({ minHostIntervalMs: 0 }).get(`${base}/jobs`)).rejects.toMatchObject({
      name: "TransientHttpError",
      retryAfterMs: 3_600_000,
    });
  });

  it("stops after the maximum number of retries", async () => {
    routes["/jobs"] = flaky(99, 500);
    await expect(client({ minHostIntervalMs: 0, maxRetries: 2 }).get(`${base}/jobs`)).rejects.toMatchObject({
      name: "TransientHttpError",
      status: 500,
    });
    expect(pathsRequested().filter((p) => p === "/jobs")).toHaveLength(3);
  });

  it.each([401, 403, 406, 451])("treats HTTP %i as blocked and never retries", async (status) => {
    routes["/jobs"] = text("no", status);
    await expect(client().get(`${base}/jobs`)).rejects.toMatchObject({
      name: "BlockedError",
      reason: "forbidden",
      status,
    });
    expect(pathsRequested().filter((p) => p === "/jobs")).toHaveLength(1);
  });

  it("recognises a Cloudflare challenge by header, even on a retryable status", async () => {
    routes["/jobs"] = text("...", 503, { "cf-mitigated": "challenge" });
    await expect(client().get(`${base}/jobs`)).rejects.toMatchObject({ name: "BlockedError", reason: "challenge" });
    expect(pathsRequested().filter((p) => p === "/jobs")).toHaveLength(1);
  });

  it("recognises a DataDome challenge page by its content", async () => {
    routes["/apply"] = (_req, res) => {
      res
        .writeHead(403, { "content-type": "text/html" })
        .end('<html><script src="https://geo.captcha-delivery.com/captcha/"></script></html>');
    };
    await expect(client().get(`${base}/apply`)).rejects.toMatchObject({ reason: "challenge" });
  });

  it("treats 404 as a definitive status error, without retrying", async () => {
    await expect(client().get(`${base}/missing`)).rejects.toBeInstanceOf(HttpStatusError);
    expect(pathsRequested().filter((p) => p === "/missing")).toHaveLength(1);
  });

  it("follows redirects and reports the final URL", async () => {
    routes["/old"] = (_req, res) => res.writeHead(301, { location: "/new" }).end();
    routes["/new"] = json({ moved: true });
    const res = await client().get(`${base}/old`);
    expect(res.url).toBe(`${base}/new`);
  });

  it("checks robots.txt on every redirect hop", async () => {
    routes["/robots.txt"] = text("User-agent: *\nDisallow: /private");
    routes["/start"] = (_req, res) => res.writeHead(302, { location: "/private/x" }).end();
    await expect(client().get(`${base}/start`)).rejects.toMatchObject({ reason: "robots" });
    expect(pathsRequested()).not.toContain("/private/x");
  });

  it("stops on redirect loops", async () => {
    routes["/loop"] = (_req, res) => res.writeHead(302, { location: "/loop" }).end();
    await expect(client({ maxRedirects: 3 }).get(`${base}/loop`)).rejects.toThrow(/More than 3 redirects/);
  });

  it("rejects responses larger than the limit", async () => {
    routes["/big"] = text("x".repeat(1000));
    const err = await client({ maxBodyBytes: 100 })
      .get(`${base}/big`)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err).not.toBeInstanceOf(TransientHttpError);
  });

  it("times out a hanging server as a transient error", async () => {
    routes["/hang"] = () => {
      /* never respond */
    };
    await expect(client({ timeoutMs: 50, maxRetries: 1 }).get(`${base}/hang`)).rejects.toMatchObject({
      name: "TransientHttpError",
      message: expect.stringMatching(/timed out/) as unknown,
    });
  });

  // Seen live: Greenhouse sent headers, then the body stalled past the timeout. That's a network failure, like any other.
  it("retries a response whose body stalls mid-stream", async () => {
    let calls = 0;
    routes["/stall-once"] = (_req, res) => {
      calls++;
      res.writeHead(200, { "content-type": "application/json" });
      if (calls === 1)
        res.write('{"jobs":['); // ...and never finishes
      else res.end('{"jobs":[]}');
    };
    const res = await client({ timeoutMs: 100, maxRetries: 1 }).get(`${base}/stall-once`);
    expect(res.body).toBe('{"jobs":[]}');
    expect(calls).toBe(2);
  });

  it("reports a body that keeps stalling as a transient timeout", async () => {
    routes["/stall"] = (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.write("{");
    };
    await expect(client({ timeoutMs: 50, maxRetries: 1 }).get(`${base}/stall`)).rejects.toMatchObject({
      name: "TransientHttpError",
      message: expect.stringMatching(/timed out/) as unknown,
    });
  });

  it("does not retry when the caller cancels", async () => {
    routes["/hang"] = () => {
      /* never respond */
    };
    const controller = new AbortController();
    const pending = client().get(`${base}/hang`, { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    await expect(pending).rejects.not.toBeInstanceOf(TransientHttpError);
    expect(pathsRequested().filter((p) => p === "/hang")).toHaveLength(1);
  });
});

describe("parseRetryAfter", () => {
  const now = Date.parse("2026-11-29T10:00:00Z");
  it.each([
    [null, null],
    ["120", 120_000],
    ["Sun, 29 Nov 2026 10:00:30 GMT", 30_000],
    ["Sun, 29 Nov 2026 09:00:00 GMT", 0],
    ["soon", null],
  ])("%s -> %s", (value, expected) => {
    expect(parseRetryAfter(value, now)).toBe(expected);
  });
});
