import { describe, expect, it } from "vitest";
import {
  assessHealth,
  HealthReportSchema,
  HEARTBEAT_STALE_AFTER_SECONDS,
  isHeartbeatFresh,
  type HealthFacts,
} from "./health";

const NOW = new Date("2026-11-29T10:00:00.000Z");
const secondsAgo = (s: number) => new Date(NOW.getTime() - s * 1000);

const healthy: HealthFacts = {
  checkedAt: NOW,
  database: { ok: true, latencyMs: 1.234 },
  queue: { ok: true },
  lastHeartbeatAt: secondsAgo(30),
};

describe("isHeartbeatFresh", () => {
  it.each([
    { label: "no heartbeat yet", at: null, fresh: false },
    { label: "recent", at: secondsAgo(30), fresh: true },
    { label: "exactly at the threshold", at: secondsAgo(HEARTBEAT_STALE_AFTER_SECONDS), fresh: true },
    { label: "one second past the threshold", at: secondsAgo(HEARTBEAT_STALE_AFTER_SECONDS + 1), fresh: false },
    { label: "slightly in the future (clock skew)", at: secondsAgo(-2), fresh: true },
  ])("$label -> $fresh", ({ at, fresh }) => {
    expect(isHeartbeatFresh(at, NOW)).toBe(fresh);
  });
});

describe("assessHealth", () => {
  it("is ok when database, queue and workers are all healthy", () => {
    const report = assessHealth(healthy);
    expect(report.status).toBe("ok");
    expect(report.database).toEqual({ ok: true, latencyMs: 1.2, error: null });
    expect(report.worker.ok).toBe(true);
  });

  it.each<[string, Partial<HealthFacts>]>([
    ["database down", { database: { ok: false, error: "connection refused" } }],
    ["queue down", { queue: { ok: false, error: "schema not installed" } }],
    ["workers stale", { lastHeartbeatAt: secondsAgo(HEARTBEAT_STALE_AFTER_SECONDS + 60) }],
    ["workers never ran", { lastHeartbeatAt: null }],
  ])("is degraded when %s", (_label, override) => {
    expect(assessHealth({ ...healthy, ...override }).status).toBe("degraded");
  });

  it("reports the failure reason and no latency when the database is down", () => {
    const report = assessHealth({ ...healthy, database: { ok: false, error: "connection refused" } });
    expect(report.database).toEqual({ ok: false, latencyMs: null, error: "connection refused" });
  });

  it("always produces output that satisfies the API contract", () => {
    const variants: HealthFacts[] = [
      healthy,
      { ...healthy, lastHeartbeatAt: null },
      { ...healthy, database: { ok: false, error: "x" }, queue: { ok: false, error: "y" } },
    ];
    for (const facts of variants) {
      expect(() => HealthReportSchema.parse(assessHealth(facts))).not.toThrow();
    }
  });
});
