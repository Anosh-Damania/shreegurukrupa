# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------------------
# Sri Gurukripa Showcase — production image
#
# Single self-contained Node.js image (Next.js standalone output). No TypeScript,
# build tools or dev dependencies are shipped to production:
#
#   docker build -t sri-gurukripa-showcase .
#   docker run --env-file .env.production -p 3000:3000 sri-gurukripa-showcase
#
# docker-compose.yml builds this file and also uses the `tools` stage for the
# optional one-off demo seed. See docs/Deployments.md.
# ---------------------------------------------------------------------------

ARG NODE_VERSION=22-bookworm-slim

# ---- 1. Dependencies (full, cached until the lockfile changes) -------------
FROM node:${NODE_VERSION} AS deps
WORKDIR /app

# Optional extra CA for hosts behind a TLS-inspecting corporate proxy. Put the PEM at
# `.docker-ca/extra-ca.pem` (gitignored, not part of the image) and the dependency
# install trusts it without disabling TLS verification. On normal networks the folder is
# absent, the mount is empty, and npm uses its bundled CAs.
COPY package.json package-lock.json ./
RUN --mount=type=bind,source=.docker-ca,target=/mnt/ca,ro \
  if [ -f /mnt/ca/extra-ca.pem ]; then export NODE_EXTRA_CA_CERTS=/mnt/ca/extra-ca.pem; fi \
  && npm ci --no-audit --no-fund

# ---- 2. Tools: source + dev dependencies, for one-off CLI tasks ------------
# Used by `docker compose --profile seed run --rm seed` (demo seed) and any other
# `tsx scripts/...` maintenance command. Never part of the runtime image.
# Seeds real CC-licensed saree photographs from scripts/seed-images/. (fontconfig +
# fonts are kept for SVG fixture rendering tools; the runtime image never needs them.)
FROM deps AS tools
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# Never ship the optional build-time CA bundle in the tools image either.
RUN rm -rf .docker-ca

# ---- 3. Build --------------------------------------------------------------
FROM tools AS builder
WORKDIR /app

# Public origin is inlined into server metadata at build time; override with
# --build-arg NEXT_PUBLIC_SITE_URL=https://your-domain if it differs per env.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}

# Bundle the CLI scripts the runtime needs (wait-for-db, migrations, admin bootstrap).
RUN node scripts/build-scripts.mjs
# Build the standalone server bundle. Pages that touch the database are
# `force-dynamic`, so no database connection is needed at build time.
RUN npm run build

# ---- 4. Runtime ------------------------------------------------------------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Run as the unprivileged user that ships with the official Node image.
RUN groupadd --system --gid 1001 nodejs 2>/dev/null || true \
  && useradd --system --uid 1001 --gid nodejs nextjs 2>/dev/null || true

# Next.js standalone server bundle (server.js + traced node_modules).
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Static assets are not part of the standalone trace and must be copied next to it.
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# SQL migrations and the pre-bundled entrypoint helpers (no tsx in the image).
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/scripts/dist/wait-for-db.mjs ./scripts/wait-for-db.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/dist/migrate.mjs ./scripts/migrate.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/dist/bootstrap-admin.mjs ./scripts/bootstrap-admin.mjs
COPY --from=builder --chown=nextjs:nodejs /app/docker-entrypoint.sh ./docker-entrypoint.sh

# Writable cache directory for the Next.js ISR/incremental cache. Mount a volume here so
# a container restart does not lose the rendered-page cache.
RUN mkdir -p /app/.next/cache && chown -R nextjs:nodejs /app/.next /app/scripts \
  && chmod +x /app/docker-entrypoint.sh

USER nextjs
EXPOSE 3000

# Uses the built-in Node fetch; the /api/health route checks Postgres as well.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]
