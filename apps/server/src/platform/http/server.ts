import Fastify, { type FastifyError } from "fastify";
import type { Logger } from "../logger";
import { securityGuard, type GuardPolicy } from "./guards";

export function createHttpServer(options: { log: Logger; policy: GuardPolicy }) {
  const app = Fastify({
    loggerInstance: options.log,
    trustProxy: false,
    bodyLimit: 1024 * 1024,
  });

  app.addHook("onRequest", securityGuard(options.policy));

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (status >= 500) {
      request.log.error({ err: error }, "unhandled error");
    }
    // Never leak internals in 5xx responses. Client errors (4xx) carry Fastify's validation message.
    return reply.code(status).send({ error: status >= 500 ? "Internal Server Error" : error.message });
  });

  return app;
}

export type HttpServer = ReturnType<typeof createHttpServer>;
