import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses local defaults when nothing is set", () => {
    const config = loadConfig({});
    expect(config.port).toBe(4870);
    expect(config.databaseUrl).toBe("postgres://127.0.0.1:5432/jobhunter");
    expect(config.workersEnabled).toBe(true);
    expect([...config.allowedHosts]).toEqual(["127.0.0.1:4870", "localhost:4870"]);
  });

  it("allows the Vite dev origin only in development", () => {
    const dev = loadConfig({ NODE_ENV: "development" });
    const prod = loadConfig({ NODE_ENV: "production" });
    expect(dev.allowedOrigins.has("http://localhost:5173")).toBe(true);
    expect(prod.allowedOrigins.has("http://localhost:5173")).toBe(false);
    expect(prod.allowedOrigins.has("http://127.0.0.1:4870")).toBe(true);
  });

  it("can turn workers off", () => {
    expect(loadConfig({ JOBHUNTER_WORKERS: "off" }).workersEnabled).toBe(false);
  });

  it.each([
    ["a privileged port", { JOBHUNTER_PORT: "80" }],
    ["a non-numeric port", { JOBHUNTER_PORT: "abc" }],
    ["a non-postgres database URL", { DATABASE_URL: "mysql://localhost/x" }],
    ["an unknown log level", { LOG_LEVEL: "verbose" }],
  ])("rejects %s with a readable message", (_label, env) => {
    expect(() => loadConfig(env)).toThrow(/Invalid configuration/);
  });
});
