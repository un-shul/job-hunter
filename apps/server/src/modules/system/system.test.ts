import { HEARTBEAT_STALE_AFTER_SECONDS, HealthReportSchema } from "@jobhunter/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHttpServer, type HttpServer } from "../../platform/http/server";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { registerSystemController } from "./system.controller";
import { createSystemRepository } from "./system.repository";
import { createSystemService } from "./system.service";

/**
 * Exercises every layer together: controller -> service -> repository -> real Postgres, plus the domain.
 * Only the queue probe and the clock are substituted, because they are the service's injected edges.
 */
describe("system module", () => {
  const NOW = new Date("2026-11-29T10:00:00.000Z");
  let schema: TestSchema;
  let app: HttpServer;
  let queueUp = true;

  const host = { host: "127.0.0.1:4870" };

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const service = createSystemService({
      repository: createSystemRepository(schema.db),
      probeQueue: () => (queueUp ? Promise.resolve() : Promise.reject(new Error("queue unreachable"))),
      now: () => NOW,
    });
    app = createHttpServer({
      log: silentLogger,
      policy: { allowedHosts: new Set([host.host]), allowedOrigins: new Set() },
    });
    registerSystemController(app, service);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await schema.drop();
  });

  const getHealth = async () => {
    const res = await app.inject({ method: "GET", url: "/api/health", headers: host });
    expect(res.statusCode).toBe(200);
    return HealthReportSchema.parse(res.json());
  };

  it("is degraded before any worker heartbeat", async () => {
    const report = await getHealth();
    expect(report.database.ok).toBe(true);
    expect(report.worker).toMatchObject({ ok: false, lastHeartbeatAt: null });
    expect(report.status).toBe("degraded");
  });

  it("is ok once a heartbeat has been recorded", async () => {
    const service = createSystemService({
      repository: createSystemRepository(schema.db),
      probeQueue: () => Promise.resolve(),
      now: () => new Date(NOW.getTime() - 10_000),
    });
    await service.recordHeartbeat();

    const report = await getHealth();
    expect(report.worker.ok).toBe(true);
    expect(report.worker.lastHeartbeatAt).toBe("2026-11-29T09:59:50.000Z");
    expect(report.status).toBe("ok");
  });

  it("overwrites the heartbeat instead of adding rows", async () => {
    const repository = createSystemRepository(schema.db);
    const stale = new Date(NOW.getTime() - (HEARTBEAT_STALE_AFTER_SECONDS + 60) * 1000);
    await repository.saveHeartbeat(stale);

    expect((await repository.getLastHeartbeat())?.toISOString()).toBe(stale.toISOString());
    const { rows } = await schema.pool.query<{ n: string }>("SELECT count(*) AS n FROM system_status");
    expect(rows[0]?.n).toBe("1");
    expect((await getHealth()).worker.ok).toBe(false);
  });

  it("reports the queue as down with its reason", async () => {
    queueUp = false;
    try {
      const report = await getHealth();
      expect(report.queue).toEqual({ ok: false, error: "queue unreachable" });
      expect(report.status).toBe("degraded");
    } finally {
      queueUp = true;
    }
  });
});
