import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { loadMigrations, planMigrations, runMigrations, type MigrationFile } from "./migrator";

const file = (version: number, checksum = `c${version}`): MigrationFile => ({
  version,
  name: `m${version}`,
  filename: `${String(version).padStart(4, "0")}_m${version}.sql`,
  sql: "",
  checksum,
});
const applied = (version: number, checksum = `c${version}`) => ({ version, name: `m${version}`, checksum });

describe("planMigrations (pure)", () => {
  it("returns every file, in version order, for an empty database", () => {
    expect(planMigrations([file(2), file(1)], []).map((f) => f.version)).toEqual([1, 2]);
  });

  it("returns only files that haven't been applied", () => {
    expect(planMigrations([file(1), file(2), file(3)], [applied(1), applied(2)]).map((f) => f.version)).toEqual([3]);
  });

  it("returns nothing when up to date", () => {
    expect(planMigrations([file(1)], [applied(1)])).toEqual([]);
  });

  it("refuses when an applied migration was edited", () => {
    expect(() => planMigrations([file(1, "edited")], [applied(1)])).toThrow(/modified after it was applied/);
  });

  it("refuses when an applied migration's file is missing", () => {
    expect(() => planMigrations([file(2)], [applied(1), applied(2)])).toThrow(/file is missing/);
  });

  it("refuses a new file numbered below the latest applied version", () => {
    expect(() => planMigrations([file(1), file(3), file(2)], [applied(1), applied(3)])).toThrow(/renumber it/);
  });

  it("refuses duplicate versions", () => {
    expect(() => planMigrations([file(1), { ...file(1), filename: "0001_other.sql" }], [])).toThrow(/share version 1/);
  });
});

describe("loadMigrations", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "jobhunter-migrations-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("loads the real migrations directory in order", async () => {
    const files = await loadMigrations();
    expect(files[0]?.filename).toBe("0001_init.sql");
    expect(files.map((f) => f.version)).toEqual([...files.map((f) => f.version)].sort((a, b) => a - b));
  });

  it("rejects badly named files", async () => {
    await writeFile(path.join(dir, "init.sql"), "SELECT 1;");
    await expect(loadMigrations(dir)).rejects.toThrow(/Invalid migration filename/);
  });
});

describe("runMigrations (against the test database)", () => {
  let schema: TestSchema;
  let dir: string;

  beforeEach(async () => {
    schema = await createTestSchema();
    dir = await mkdtemp(path.join(tmpdir(), "jobhunter-migrations-"));
  });
  afterEach(async () => {
    await schema.drop();
    await rm(dir, { recursive: true, force: true });
  });

  const tableExists = async (table: string) => {
    const { rows } = await schema.pool.query<{ exists: boolean }>("SELECT to_regclass($1) IS NOT NULL AS exists", [
      `${schema.name}.${table}`,
    ]);
    return rows[0]?.exists ?? false;
  };

  it("applies pending migrations once and is a no-op afterwards", async () => {
    await writeFile(path.join(dir, "0001_a.sql"), "CREATE TABLE a (id int);");
    await writeFile(path.join(dir, "0002_b.sql"), "CREATE TABLE b (id int);");

    expect(await runMigrations(schema.pool, await loadMigrations(dir), silentLogger)).toEqual([
      "0001_a.sql",
      "0002_b.sql",
    ]);
    expect(await tableExists("a")).toBe(true);
    expect(await tableExists("b")).toBe(true);
    expect(await runMigrations(schema.pool, await loadMigrations(dir), silentLogger)).toEqual([]);
  });

  it("rolls back a failing migration entirely and does not record it", async () => {
    await writeFile(path.join(dir, "0001_a.sql"), "CREATE TABLE a (id int);");
    await writeFile(path.join(dir, "0002_broken.sql"), "CREATE TABLE c (id int); SELECT no_such_function();");

    await expect(runMigrations(schema.pool, await loadMigrations(dir), silentLogger)).rejects.toThrow(
      /0002_broken\.sql failed and was rolled back/,
    );
    expect(await tableExists("a")).toBe(true);
    expect(await tableExists("c")).toBe(false);
    const { rows } = await schema.pool.query<{ version: number }>("SELECT version FROM schema_migrations");
    expect(rows.map((r) => r.version)).toEqual([1]);
  });

  it("applies the project's real migrations cleanly", async () => {
    const appliedFiles = await runMigrations(schema.pool, await loadMigrations(), silentLogger);
    expect(appliedFiles).toContain("0001_init.sql");
    expect(await tableExists("system_status")).toBe(true);
  });
});
