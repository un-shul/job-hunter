import { HealthReportSchema } from "@jobhunter/core";
import type { HttpServer } from "../../platform/http/server";
import type { SystemService } from "./system.service";

export function registerSystemController(app: HttpServer, service: SystemService): void {
  // Always 200: the body says whether the system is healthy. That keeps the UI simple; a monitor reads `status`.
  app.get("/api/health", async () => HealthReportSchema.parse(await service.getHealth()));
}
