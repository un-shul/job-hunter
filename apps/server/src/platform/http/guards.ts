import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Browser-facing protections for a localhost API (ADR 0007).
 * - Host allow-list: defeats DNS rebinding.
 * - Origin check on state-changing methods: defeats CSRF.
 * - JSON-only bodies: cross-site pages can only send form-encoded or text/plain "simple" requests
 *   without a CORS preflight, and we never grant CORS.
 */

export interface GuardPolicy {
  allowedHosts: ReadonlySet<string>;
  allowedOrigins: ReadonlySet<string>;
}

export interface RequestFacts {
  method: string;
  host: string | undefined;
  origin: string | undefined;
  contentType: string | undefined;
}

export type GuardDecision = { allow: true } | { allow: false; status: 403 | 415 | 421; reason: string };

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** DELETE is exempt: it usually has no body, and as a non-simple method it always needs a CORS preflight. */
const BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

export function checkRequest(req: RequestFacts, policy: GuardPolicy): GuardDecision {
  if (!req.host || !policy.allowedHosts.has(req.host.toLowerCase())) {
    return { allow: false, status: 421, reason: "Unexpected Host header" };
  }

  const method = req.method.toUpperCase();
  if (!STATE_CHANGING.has(method)) return { allow: true };

  if (!req.origin || !policy.allowedOrigins.has(req.origin)) {
    return { allow: false, status: 403, reason: "Missing or disallowed Origin" };
  }
  if (BODY_METHODS.has(method)) {
    const mediaType = req.contentType?.split(";")[0]?.trim().toLowerCase();
    if (mediaType !== "application/json") {
      return { allow: false, status: 415, reason: "Request body must be application/json" };
    }
  }
  return { allow: true };
}

/** An `onRequest` hook that enforces the policy before any route runs. */
export function securityGuard(policy: GuardPolicy) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const decision = checkRequest(
      {
        method: request.method,
        host: request.headers.host,
        origin: request.headers.origin,
        contentType: request.headers["content-type"],
      },
      policy,
    );
    if (!decision.allow) {
      request.log.warn({ reason: decision.reason }, "request rejected by security guard");
      await reply.code(decision.status).send({ error: decision.reason });
    }
  };
}
