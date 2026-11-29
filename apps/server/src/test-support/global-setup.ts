import pg from "pg";
import { TEST_DATABASE_URL } from "./env";

/** Runs once before the server test suite. Fails fast with instructions if Postgres isn't ready. */
export default async function setup(): Promise<void> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(
      `Cannot reach the test database at ${TEST_DATABASE_URL}.\n` +
        "Start Postgres with `brew services start postgresql@17` and create it with " +
        "`/opt/homebrew/opt/postgresql@17/bin/createdb -h 127.0.0.1 jobhunter_test`.",
      { cause: err },
    );
  }
  try {
    // Extensions are per database. Installing them once here stops parallel test files from racing to create them.
    await client.query("CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public");
  } finally {
    await client.end();
  }
}
