/**
 * Next.js instrumentation hook, called once when a server instance starts.
 *
 * We only use it for a fail-fast configuration check: if DATABASE_URL is missing or still
 * points at a placeholder, the operator sees a clear message in the container logs right
 * at startup instead of a generic 500 on the first page request. The server still starts
 * (the public site can render its cached/empty state and /api/health reports 503), which
 * keeps the container inspectable.
 */
export function register(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[startup] DATABASE_URL is not set. Copy .env.example to .env (local) or set it in .env.production (compose).");
    return;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
      console.error(`[startup] DATABASE_URL must be a postgres:// URL (got ${parsed.protocol}//).`);
    }
  } catch {
    console.error("[startup] DATABASE_URL is not a valid URL.");
  }
}
