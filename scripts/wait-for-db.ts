/**
 * Wait until Postgres accepts a real query on DATABASE_URL (used by docker-entrypoint.sh).
 * Bundled to `scripts/dist/wait-for-db.mjs` (postgres inlined) for the production image.
 *
 *   node scripts/wait-for-db.mjs            # waits up to 60s
 *   DB_WAIT_SECONDS=120 node scripts/wait-for-db.mjs
 */
import "./load-env";
import postgres from "postgres";

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const waitSeconds = Number(process.env.DB_WAIT_SECONDS ?? 60);
  const deadline = Date.now() + waitSeconds * 1000;
  let attempt = 0;
  for (;;) {
    attempt += 1;
    const sql = postgres(url, { max: 1, connect_timeout: 5, onnotice: () => {} });
    try {
      await sql`select 1`;
      await sql.end({ timeout: 2 });
      if (attempt > 1) console.log(`Database is ready (attempt ${attempt}).`);
      return;
    } catch (err) {
      await sql.end({ timeout: 2 }).catch(() => {});
      if (Date.now() > deadline) {
        throw new Error(`Database not reachable after ${attempt} attempts: ${(err as Error).message}`);
      }
      await new Promise((r) => setTimeout(r, Math.min(5000, 500 * attempt)));
    }
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
