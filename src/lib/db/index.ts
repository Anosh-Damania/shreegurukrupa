import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

declare global {
  var __showcaseSql: ReturnType<typeof postgres> | undefined;
  var __showcaseDb: Database | undefined;
}

function createClient(): { sql: ReturnType<typeof postgres>; db: Database } {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and configure your Postgres connection.");
  }
  // Small pool: the store has little traffic and every hosting tier caps connections.
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
  const db = drizzle(sql, { schema });
  return { sql, db };
}

/**
 * Lazily created singleton. Reused across hot reloads in development so we never exhaust
 * Postgres connections while iterating.
 */
export function getDb(): Database {
  if (!globalThis.__showcaseDb) {
    const { sql, db } = createClient();
    globalThis.__showcaseSql = sql;
    globalThis.__showcaseDb = db;
  }
  return globalThis.__showcaseDb;
}

/** Close the pool (used by scripts and tests). */
export async function closeDb(): Promise<void> {
  const sql = globalThis.__showcaseSql;
  globalThis.__showcaseDb = undefined;
  globalThis.__showcaseSql = undefined;
  if (sql) await sql.end({ timeout: 5 });
}
