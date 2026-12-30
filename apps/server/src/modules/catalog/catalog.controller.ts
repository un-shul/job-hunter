import { FreshnessSchema, RefreshResponseSchema } from "@jobhunter/core";
import type { HttpServer } from "../../platform/http/server";
import type { CatalogService } from "./catalog.service";

/**
 * How fresh the list is, and "Check now". `dispatchNow` queues the due polls right away; it's null when the
 * background workers are off, and then "Check now" only marks sources due for the next run.
 */
export function registerCatalogController(
  app: HttpServer,
  service: CatalogService,
  dispatchNow: (() => Promise<void>) | null,
): void {
  app.get("/api/freshness", async () => FreshnessSchema.parse(await service.freshness()));

  // POST because it changes state. The security guard requires JSON and a same-origin Origin.
  app.post("/api/refresh", async () => {
    const queued = await service.requestRefresh();
    if (queued && dispatchNow) await dispatchNow();
    return RefreshResponseSchema.parse({ queued });
  });
}
