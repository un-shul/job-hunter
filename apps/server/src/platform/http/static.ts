import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { HttpServer } from "./server";

/** The built UI (npm run build -w @jobhunter/web). */
export const WEB_DIST = fileURLToPath(new URL("../../../../web/dist", import.meta.url));

/**
 * Strict Content Security Policy (ADR 0007), the second line of defence behind the HTML sanitizer.
 * Only our own scripts and styles: no inline code, no plugins, no framing, no foreign form targets.
 * Job descriptions can't load remote images either, which also blocks tracking pixels.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function registerSecurityHeaders(app: HttpServer): void {
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("content-security-policy", CONTENT_SECURITY_POLICY);
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header("x-frame-options", "DENY");
    reply.header("cross-origin-opener-policy", "same-origin");
    return payload;
  });
}

/** Serves the built UI at "/" when it exists. In development, Vite serves it instead. */
export async function registerStaticUi(app: HttpServer, root: string = WEB_DIST): Promise<boolean> {
  if (!existsSync(root)) return false;
  await app.register(fastifyStatic, { root, prefix: "/", index: ["index.html"] });
  return true;
}
