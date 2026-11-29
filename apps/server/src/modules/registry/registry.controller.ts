import { AddCompanyRequestSchema, AddCompanyResponseSchema, CompanyListSchema } from "@jobhunter/core";
import { z } from "zod";
import type { HttpServer } from "../../platform/http/server";
import type { RegistryService } from "./registry.service";

export function registerRegistryController(app: HttpServer, service: RegistryService): void {
  app.get("/api/companies", async () => CompanyListSchema.parse({ companies: await service.listCompanies() }));

  app.post("/api/companies", async (request, reply) => {
    const input = AddCompanyRequestSchema.safeParse(request.body);
    if (!input.success) {
      return reply.code(400).send({ error: z.prettifyError(input.error) });
    }
    const result = await service.addCompany(input.data);
    return reply.code(201).send(AddCompanyResponseSchema.parse(result));
  });
}
