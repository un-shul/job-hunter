import {
  JobDetailSchema,
  JobListQuerySchema,
  JobListResponseSchema,
  MarkRequestSchema,
  MarkResponseSchema,
  SourcesResponseSchema,
  VisitResponseSchema,
} from "@jobhunter/core";
import { z } from "zod";
import type { HttpServer } from "../../platform/http/server";
import type { JobsService } from "./jobs.service";

const IdParams = z.object({ id: z.coerce.number().int().positive() });

export function registerJobsController(app: HttpServer, service: JobsService): void {
  app.get("/api/jobs", async (request, reply) => {
    const query = JobListQuerySchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: z.prettifyError(query.error) });
    return JobListResponseSchema.parse(await service.listJobs(query.data));
  });

  app.get("/api/jobs/:id", async (request, reply) => {
    const params = IdParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Invalid job id" });
    const job = await service.getJob(params.data.id);
    if (!job) return reply.code(404).send({ error: "No such job" });
    return JobDetailSchema.parse(job);
  });

  // Your mark on a job: { "mark": "applied" | "hidden" | null }. The security guard requires JSON and a same-origin Origin.
  app.post("/api/jobs/:id/mark", async (request, reply) => {
    const params = IdParams.safeParse(request.params);
    const body = MarkRequestSchema.safeParse(request.body);
    if (!params.success || !body.success)
      return reply.code(400).send({ error: "Expected { mark: applied | hidden | null }" });
    const result = await service.setMark(params.data.id, body.data.mark);
    if (!result) return reply.code(404).send({ error: "No such job" });
    return MarkResponseSchema.parse(result);
  });

  // POST because it changes state (the visit window). The security guard requires JSON and a same-origin Origin.
  app.post("/api/visits", async () => VisitResponseSchema.parse(await service.recordVisit()));

  app.get("/api/sources", async () => SourcesResponseSchema.parse(await service.sources()));
}
