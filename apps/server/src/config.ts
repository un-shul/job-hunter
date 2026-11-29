import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JOBHUNTER_PORT: z.coerce.number().int().min(1024).max(65535).default(4870),
  JOBHUNTER_WEB_DEV_PORT: z.coerce.number().int().min(1024).max(65535).default(5173),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "must be a postgres:// connection string")
    .default("postgres://127.0.0.1:5432/jobhunter"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  JOBHUNTER_WORKERS: z.enum(["on", "off"]).default("on"),
});

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  logLevel: z.infer<typeof EnvSchema>["LOG_LEVEL"];
  workersEnabled: boolean;
  /** Host headers the API accepts (ADR 0007: defeats DNS rebinding). */
  allowedHosts: ReadonlySet<string>;
  /** Origins allowed to make state-changing requests (ADR 0007: defeats CSRF). */
  allowedOrigins: ReadonlySet<string>;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;

  const local = (port: number) => [`127.0.0.1:${port}`, `localhost:${port}`];
  const origins = local(e.JOBHUNTER_PORT).map((h) => `http://${h}`);
  if (e.NODE_ENV === "development") {
    // The Vite dev server proxies /api, so the browser's Origin is the dev server's.
    origins.push(...local(e.JOBHUNTER_WEB_DEV_PORT).map((h) => `http://${h}`));
  }

  return {
    env: e.NODE_ENV,
    port: e.JOBHUNTER_PORT,
    databaseUrl: e.DATABASE_URL,
    logLevel: e.LOG_LEVEL,
    workersEnabled: e.JOBHUNTER_WORKERS === "on",
    allowedHosts: new Set(local(e.JOBHUNTER_PORT)),
    allowedOrigins: new Set(origins),
  };
}
