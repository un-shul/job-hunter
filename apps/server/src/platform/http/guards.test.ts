import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { silentLogger } from "../../test-support/database";
import { checkRequest, type GuardPolicy, type RequestFacts } from "./guards";
import { createHttpServer, type HttpServer } from "./server";

const policy: GuardPolicy = {
  allowedHosts: new Set(["127.0.0.1:4870", "localhost:4870"]),
  allowedOrigins: new Set(["http://127.0.0.1:4870", "http://localhost:5173"]),
};
const ok: RequestFacts = {
  method: "POST",
  host: "127.0.0.1:4870",
  origin: "http://127.0.0.1:4870",
  contentType: "application/json; charset=utf-8",
};

describe("checkRequest (pure)", () => {
  it.each<[string, Partial<RequestFacts>, number | "allow"]>([
    ["a same-origin JSON POST", {}, "allow"],
    ["a GET without Origin", { method: "GET", origin: undefined, contentType: undefined }, "allow"],
    ["a POST from the Vite dev origin", { origin: "http://localhost:5173" }, "allow"],
    ["a DELETE without a body", { method: "DELETE", contentType: undefined }, "allow"],
    ["a rebinding attack (foreign Host)", { method: "GET", host: "evil.example:4870" }, 421],
    ["a missing Host header", { host: undefined }, 421],
    [
      "a cross-site form POST",
      { origin: "https://evil.example", contentType: "application/x-www-form-urlencoded" },
      403,
    ],
    ["a POST without Origin", { origin: undefined }, 403],
    ["a same-origin text/plain POST", { contentType: "text/plain" }, 415],
    ["a PUT with no content type", { method: "PUT", contentType: undefined }, 415],
  ])("%s -> %s", (_label, override, expected) => {
    const decision = checkRequest({ ...ok, ...override }, policy);
    expect(decision.allow ? "allow" : decision.status).toBe(expected);
  });

  it("treats the Host header case-insensitively", () => {
    expect(checkRequest({ ...ok, host: "LOCALHOST:4870" }, policy).allow).toBe(true);
  });
});

describe("security guards on a running server", () => {
  let app: HttpServer;
  beforeAll(async () => {
    app = createHttpServer({ log: silentLogger, policy });
    app.get("/api/ping", () => ({ pong: true }));
    app.post("/api/echo", (request) => ({ body: request.body }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  it("serves allowed requests", async () => {
    const res = await app.inject({ method: "GET", url: "/api/ping", headers: { host: "127.0.0.1:4870" } });
    expect(res.statusCode).toBe(200);
  });

  it("rejects a foreign Host before reaching the route", async () => {
    const res = await app.inject({ method: "GET", url: "/api/ping", headers: { host: "attacker.example" } });
    expect(res.statusCode).toBe(421);
    expect(res.json()).toEqual({ error: "Unexpected Host header" });
  });

  it("rejects a cross-site POST", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/echo",
      headers: { host: "127.0.0.1:4870", origin: "https://evil.example", "content-type": "application/json" },
      payload: "{}",
    });
    expect(res.statusCode).toBe(403);
  });

  it("accepts a same-origin JSON POST", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/echo",
      headers: { host: "127.0.0.1:4870", origin: "http://127.0.0.1:4870", "content-type": "application/json" },
      payload: JSON.stringify({ hello: "world" }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ body: { hello: "world" } });
  });
});
