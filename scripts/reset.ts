/**
 * Drop and recreate the `public` schema, then run all migrations. Wipes all data.
 *
 *   npm run db:reset            # drop schema, migrate, done
 *   npm run db:reset -- --seed  # drop schema, migrate, then load demo content
 *
 * Refuses to run when NODE_ENV=production unless ALLOW_DESTRUCTIVE=1 is set.
 */
import "./load-env";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import postgres from "postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsxBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DESTRUCTIVE !== "1") {
    console.error("Refusing to reset the database in production. Set ALLOW_DESTRUCTIVE=1 to override.");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    console.log("Dropping schemas public and drizzle…");
    await sql.unsafe("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
    await sql.unsafe("DROP SCHEMA IF EXISTS drizzle CASCADE;");
  } finally {
    await sql.end({ timeout: 5 });
  }

  const run = (script: string) => {
    console.log(`\n> tsx ${script}`);
    const res = spawnSync(tsxBin, [script], { cwd: root, stdio: "inherit", env: process.env, shell: process.platform === "win32" });
    if (res.status !== 0) process.exit(res.status ?? 1);
  };

  run("scripts/migrate.ts");
  if (process.argv.includes("--seed")) run("scripts/seed.ts");
  console.log("\nDatabase reset complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
