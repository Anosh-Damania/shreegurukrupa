import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Playwright's config and global hooks do not read `.env` themselves (Next does that for
 * the app). Load the handful of variables the tests/teardown need without a dependency.
 */
export function loadEnv(): void {
  const file = resolve(process.cwd(), ".env");
  if (!existsSync(file)) return;
  try {
    process.loadEnvFile(file);
  } catch {
    // Older runtimes or malformed lines: fall back to the defaults already in the config.
  }
}
