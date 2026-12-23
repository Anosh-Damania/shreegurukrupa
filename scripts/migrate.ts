/**
 * Apply pending SQL migrations from `drizzle/` in filename order.
 *
 * Uses a tiny `_migrations` bookkeeping table instead of drizzle-kit's runtime migrator so
 * that plain `.sql` files (including hand-written triggers) are applied identically by
 * `npm run db:migrate` locally, in Docker, and in CI. Each migration runs in its own
 * transaction and is recorded only after it succeeds.
 *
 * This file is bundled to plain JavaScript (`scripts/dist/migrate.mjs`) for the production
 * Docker image, which does not ship tsx or the dev dependencies. The bundle is copied to
 * `/app/scripts/migrate.mjs` next to `/app/drizzle`, so `DATABASE_URL=... node
 * scripts/migrate.mjs` works with zero tooling in the image. Run `npm run build:scripts`
 * after editing the source.
 */
import "./load-env";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

/** `scripts/` during `tsx scripts/migrate.ts`, `scripts/dist/` (or the standalone root) in the image. */
async function resolveMigrationsDir(): Promise<string> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), "drizzle"),
    path.resolve(here, "..", "..", "drizzle"),
    path.resolve(here, "..", "drizzle"),
    path.resolve(here, "drizzle"),
  ];
  for (const dir of candidates) {
    try {
      const entries = await readdir(dir);
      if (entries.some((f) => f.endsWith(".sql"))) return dir;
    } catch {
      // try the next candidate
    }
  }
  throw new Error("Could not find the drizzle/ migrations directory. Run from the project root or set MIGRATIONS_DIR.");
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const migrationsDir = process.env.MIGRATIONS_DIR ?? (await resolveMigrationsDir());
  const sql = postgres(url, { max: 1, onnotice: () => {} });

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS _migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `;
    // Serialize concurrent migrators (e.g. two containers starting at once).
    await sql`SELECT pg_advisory_lock(hashtext('showcase_migrations'))`;
    try {
      const applied = new Set((await sql<{ name: string }[]>`SELECT name FROM _migrations`).map((r) => r.name));
      const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();

      let count = 0;
      for (const file of files) {
        if (applied.has(file)) continue;
        const content = await readFile(path.join(migrationsDir, file), "utf8");
        const statements = content
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean);
        await sql.begin(async (tx) => {
          for (const statement of statements) {
            await tx.unsafe(statement);
          }
          await tx`INSERT INTO _migrations (name) VALUES (${file})`;
        });
        console.log(`  applied ${file}`);
        count++;
      }
      if (count === 0) console.log("Database is up to date.");
      else console.log(`Applied ${count} migration(s).`);
    } finally {
      await sql`SELECT pg_advisory_unlock(hashtext('showcase_migrations'))`;
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err: unknown) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
