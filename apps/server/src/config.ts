import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";

/** Git-ignored. Holds secrets such as the Adzuna key: see .env.example. */
const ENV_FILE = fileURLToPath(new URL("../../../.env", import.meta.url));

/** An empty value (as in a freshly copied .env.example) means "not set". */
const optionalSecret = z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().min(1).optional());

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
  /** Adzuna India (ADR 0012). Both or neither. Free key: https://developer.adzuna.com */
  ADZUNA_APP_ID: optionalSecret,
  ADZUNA_APP_KEY: optionalSecret,
});

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  logLevel: z.infer<typeof EnvSchema>["LOG_LEVEL"];
  workersEnabled: boolean;
  /** Null when no Adzuna key is configured: the source is then simply off. */
  adzuna: { appId: string; appKey: string } | null;
  /** Host headers the API accepts (ADR 0007: defeats DNS rebinding). */
  allowedHosts: ReadonlySet<string>;
  /** Origins allowed to make state-changing requests (ADR 0007: defeats CSRF). */
  allowedOrigins: ReadonlySet<string>;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  // Variables already set in the environment win over the file.
  if (env === process.env && existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;
  if (!e.ADZUNA_APP_ID !== !e.ADZUNA_APP_KEY) {
    throw new Error("Invalid configuration: set both ADZUNA_APP_ID and ADZUNA_APP_KEY, or neither");
  }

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
    adzuna: e.ADZUNA_APP_ID && e.ADZUNA_APP_KEY ? { appId: e.ADZUNA_APP_ID, appKey: e.ADZUNA_APP_KEY } : null,
    allowedHosts: new Set(local(e.JOBHUNTER_PORT)),
    allowedOrigins: new Set(origins),
  };
}
