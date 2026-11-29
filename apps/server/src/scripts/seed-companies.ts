/**
 * Import apps/server/seed/companies.json into the registry: `npm run seed`.
 * Every board is verified against its live public API first. Wrong keys are reported, never saved.
 * Safe to re-run: companies and boards are upserted.
 */
import { normalizeCompanyName, SeedFileSchema } from "@jobhunter/core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { loadConfig } from "../config";
import { createRegistryRepository } from "../modules/registry/registry.repository";
import { createRegistryService } from "../modules/registry/registry.service";
import { createDb, createPool } from "../platform/db/database";
import { loadMigrations, runMigrations } from "../platform/db/migrator";
import { createPoliteHttpClient } from "../platform/http-client/client";
import { createLogger } from "../platform/logger";

const SEED_FILE = fileURLToPath(new URL("../../seed/companies.json", import.meta.url));

const config = loadConfig();
const log = createLogger({ level: "warn", pretty: config.env === "development" });
const pool = createPool(config.databaseUrl, log);

try {
  const parsed = SeedFileSchema.safeParse(JSON.parse(await readFile(SEED_FILE, "utf8")));
  if (!parsed.success) throw new Error(`Invalid seed file:\n${z.prettifyError(parsed.error)}`);

  const duplicates = parsed.data.companies
    .map((c) => normalizeCompanyName(c.name))
    .filter((n, i, all) => all.indexOf(n) !== i);
  if (duplicates.length)
    throw new Error(`Duplicate companies in the seed file: ${[...new Set(duplicates)].join(", ")}`);

  await runMigrations(pool, await loadMigrations(), log);
  const db = createDb(pool);
  const registry = createRegistryService({
    repository: createRegistryRepository(db),
    http: createPoliteHttpClient({ log }),
    now: () => new Date(),
  });

  console.log(`Importing ${parsed.data.companies.length} companies (each board verified live)…\n`);
  const results = await registry.importSeed(parsed.data.companies);

  const counts = new Map<string, number>();
  for (const r of results) {
    const outcomes = r.boards.length ? r.boards.map((b) => b.outcome) : ["no_board_found"];
    for (const o of outcomes) counts.set(o, (counts.get(o) ?? 0) + 1);
    const boards = r.boards.map(
      (b) => `${b.provider}:${b.boardKey} ${b.outcome}${b.jobCount !== null ? ` (${b.jobCount} jobs)` : ""}`,
    );
    console.log(`${r.name.padEnd(28)} ${boards.join(", ") || "-"}${r.note ? `  [${r.note}]` : ""}`);
  }
  console.log(`\nSummary: ${[...counts].map(([k, v]) => `${k}=${v}`).join("  ")}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
