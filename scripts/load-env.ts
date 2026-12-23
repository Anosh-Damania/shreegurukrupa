/**
 * Minimal `.env` loader for CLI scripts (no dependency). Existing process environment
 * variables always win, so `DATABASE_URL=... npm run db:seed` overrides the file.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function loadEnv(file = ".env"): void {
  const full = path.resolve(process.cwd(), file);
  if (!existsSync(full)) return;
  const content = readFileSync(full, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv();
