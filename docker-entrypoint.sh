#!/bin/sh
# ---------------------------------------------------------------------------
# Container entrypoint for the Sri Gurukripa Showcase image.
#
#   1. Wait (briefly) for Postgres to accept connections.
#   2. Apply pending SQL migrations from /app/drizzle (idempotent, advisory-locked).
#   3. Optionally create the first administrator when ADMIN_EMAIL + ADMIN_PASSWORD are set.
#   4. Hand over to the CMD (`node server.js` by default).
#
# Set SKIP_MIGRATIONS=1 to skip step 2 (e.g. when migrations run as a separate job).
# The helper scripts are pre-bundled into /app/scripts by scripts/build-scripts.mjs and
# carry their own copy of the `postgres` driver, so nothing here depends on node_modules.
# ---------------------------------------------------------------------------
set -eu

log() { printf '%s [entrypoint] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

if [ -z "${DATABASE_URL:-}" ]; then
  log "ERROR: DATABASE_URL is not set."
  exit 1
fi

# 1. Wait for the database (up to DB_WAIT_SECONDS, default 60s). Postgres can take a few
#    seconds to accept connections on a fresh volume, and compose may start both
#    containers at the same time.
log "Waiting for the database..."
node /app/scripts/wait-for-db.mjs

# 2. Migrations.
if [ "${SKIP_MIGRATIONS:-0}" != "1" ]; then
  log "Applying database migrations..."
  node /app/scripts/migrate.mjs
else
  log "SKIP_MIGRATIONS=1: not running migrations."
fi

# 3. First administrator (only when credentials are supplied; never overwrites unless RESET_PASSWORD=1).
if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ]; then
  log "Ensuring administrator ${ADMIN_EMAIL} exists..."
  node /app/scripts/bootstrap-admin.mjs || log "WARNING: administrator bootstrap failed (continuing startup)."
fi

# 4. Start the app.
log "Starting: $*"
exec "$@"
