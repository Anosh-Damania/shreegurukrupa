# Deployments — Sri Gurukripa Showcase

How to run, deploy, back up and upgrade the showcase. The whole system is **two containers**
(Next.js standalone server + Postgres 17) and one volume pair; it runs comfortably on the
smallest VPS or on a home server behind a reverse proxy.

---

## 1. Quick start (local development)

Prerequisites: Node.js ≥ 22, npm, Docker (only for the Postgres container).

```bash
# 1. Start Postgres 17 on localhost:55432 (user/password/db all "showcase")
docker run -d --name showcase-pg-dev \
  -e POSTGRES_USER=showcase -e POSTGRES_PASSWORD=showcase -e POSTGRES_DB=showcase \
  -p 127.0.0.1:55432:5432 -v showcase-pg-dev-data:/var/lib/postgresql/data \
  postgres:17-alpine

# 2. Configure and prepare
cp .env.example .env          # defaults already point at localhost:55432
npm ci
npm run db:migrate
npm run db:seed               # Sri Gurukripa saree catalogue with 14 CC-licensed photos (optional)
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='At-least-10-chars' ADMIN_NAME='Your Name' npm run admin:create

# 3. Run
npm run dev                   # http://localhost:3000  (CMS: /admin)
```

For local development and the e2e suite the convention is the account
**`admin@srigurukripa.test` / `Gurukripa!Studio2026`** (created by the `admin:create` command above,
or your own `ADMIN_*` values). The seed never creates users and the container only creates
an admin when `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. Use a real, unique password
before exposing an instance publicly (see §6).

| Script | Purpose |
|---|---|
| `npm run dev` | Development server on port 3000 (Turbopack) |
| `npm run build` | Production build (`output: "standalone"`) |
| `npm run start` | Serve the production build with `next start` |
| `npm run start:standalone` | Serve `.next/standalone/server.js` directly (what the container runs) |
| `npm run build:scripts` | Re-bundle `wait-for-db`, `migrate`, `bootstrap-admin` for the image |
| `npm run check` | Typecheck + ESLint + Vitest (114 unit tests) |
| `npm run test:e2e` | Playwright (24 e2e tests) against a running server |
| `npm run db:migrate` / `db:seed` / `db:reset` | Schema + data tasks (see table below) |
| `npm run db:demo-reset` | Drop schema, migrate, seed the demo catalogue |
| `npm run admin:create` | Create/reset an administrator from `ADMIN_*` env vars |
| `npm run db:generate` | Generate a new SQL migration from schema changes (Drizzle Kit) |

Run `npm run db:reset -- --seed` only on a dev database (it drops the `public` schema and
refuses to run when `NODE_ENV=production` unless `ALLOW_DESTRUCTIVE=1`).

---

## 2. Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | **yes** | — | `postgres://user:password@host:5432/dbname` |
| `NEXT_PUBLIC_SITE_URL` | recommended | `http://localhost:3000` | Public origin, no trailing slash. Used by `sitemap.xml`, `robots.txt`, `metadataBase`. **Inlined at build time** → pass as a Docker build arg (`docker compose` does this from `.env.production`). |
| `DATABASE_POOL_MAX` | no | `5` | Postgres connections per app process. Keep 2–10. |
| `TRUST_PROXY` | no | `false` | Set `true` only behind a reverse proxy so `X-Forwarded-For` is used for the login throttle. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | no | — | If the first two are set, the container creates that administrator on start (idempotent). |
| `RESET_PASSWORD` | no | — | Set `1` with `ADMIN_*` to reset an existing admin's password. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | compose only | `showcase` / — / `showcase` | Credentials for the `db` service; `POSTGRES_PASSWORD` is mandatory. |
| `APP_PORT` | compose only | `3000` | Host port (bound to `127.0.0.1`) that the reverse proxy forwards to. |
| `SKIP_MIGRATIONS` | no | `0` | Container-only: set `1` to skip migrations on start. |
| `DB_WAIT_SECONDS` | no | `60` | Container-only: how long the entrypoint waits for Postgres. |

`NODE_ENV=production` is set by the runtime image. `.env` is for local development; the
compose stack reads `.env.production` (template: `.env.production.example`). Never commit
either file.

---

## 3. Docker image

```bash
docker build -t sri-gurukripa-showcase:latest .
docker run -d --name sri-gurukripa-showcase -p 127.0.0.1:3000:3000 \
  -e DATABASE_URL='postgres://showcase:secret@host.docker.internal:55432/showcase' \
  -e NEXT_PUBLIC_SITE_URL='https://shreegurukrupa.co.in' \
  --add-host=host.docker.internal:host-gateway \
  sri-gurukripa-showcase:latest
```

What the image contains and does:

* **Multi-stage build**: `deps` (full `npm ci`), `tools` (source + dev deps, used only by
  the optional `seed` compose profile), `builder` (`build:scripts` + `next build`), `runner`
  (the standalone bundle + static files + `drizzle/` + three bundled scripts).
* **~300 MB image**, runs as the unprivileged `nextjs` user (uid 1001), no shell tools beyond
  the Node base, no TypeScript, no dev dependencies, read-only root filesystem friendly
  (compose sets `read_only: true`, with `/tmp` as tmpfs and `/app/.next/cache` as a volume).
* **Entrypoint** (`docker-entrypoint.sh`):
  1. `scripts/wait-for-db.mjs` — waits up to 60 s for Postgres;
  2. `scripts/migrate.mjs` — applies pending SQL migrations (advisory-locked, idempotent);
  3. `scripts/bootstrap-admin.mjs` — only if `ADMIN_EMAIL` + `ADMIN_PASSWORD` are set;
  4. `exec node server.js`.
* **Healthcheck**: `GET /api/health` every 30 s — returns 200 only when Postgres answers.
* **Cache**: `.next/cache` is a named volume (`nextcache`). Losing it is harmless (pages
  re-render on the next request) but keeping it avoids a cold cache after every deploy.
* **Build arg `NEXT_PUBLIC_SITE_URL`**: defaults to `http://localhost:3000`; set it to your
  real origin so sitemap/OG URLs are correct. Changing the domain requires a rebuild (it is
  inlined in the build).
* **Building behind a TLS-inspecting corporate proxy**: if `npm ci` fails with
  `SELF_SIGNED_CERT_IN_CHAIN`, place your combined CA bundle at `.docker-ca/extra-ca.pem`
  (the folder's `README.md` is tracked so the mount always has a source; `*.pem` files are
  gitignored). The `deps` stage mounts that folder read-only during `npm ci` and exports
  `NODE_EXTRA_CA_CERTS`; the `tools` stage deletes the folder and neither it nor the PEM
  ever reaches the runtime image, and TLS verification stays on. Not needed on normal
  networks: with only the placeholder README present the build runs a normal `npm ci` (the
  `deps` stage runs the plain `npm ci` branch and the Dockerfile builds on such networks as
  usual; the interception case was tested here).

> `next build` needs **no** database connection: every page that reads the database is
> `force-dynamic`.

---

## 4. Docker Compose (recommended small deployment)

`docker-compose.yml` describes the production-shaped stack:

```bash
cp .env.production.example .env.production
# edit .env.production: POSTGRES_PASSWORD (required), NEXT_PUBLIC_SITE_URL, ADMIN_* ...
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production ps
curl -fsS http://127.0.0.1:${APP_PORT:-3000}/api/health
```

Services:

| Service | Image | Notes |
|---|---|---|
| `db` | `postgres:17-alpine` | volume `pgdata:/var/lib/postgresql/data`, healthcheck `pg_isready`, no host port by default (uncomment `ports` to reach it with `psql`) |
| `app` | built from `Dockerfile` (`runner`) | `127.0.0.1:${APP_PORT:-3000}→3000`, depends on `db` healthy, `read_only: true`, 768 MB memory limit, migrations + admin bootstrap on start, cache in `nextcache` volume |
| `seed` | built from `Dockerfile` (`tools`), profile `seed` | one-off demo seed: `docker compose --env-file .env.production --profile seed run --rm seed` (add `-- --reset` to replace existing content). `tools` stage includes `scripts/seed-images/` (real saree photos + credits) so the seed runs with no network; `fontconfig` + DejaVu fonts stay for sharp text rendering fixtures. |

Typical operations:

```bash
docker compose --env-file .env.production logs -f app          # follow app logs
docker compose --env-file .env.production up -d --build        # deploy a new version
docker compose --env-file .env.production restart app          # restart (data is kept)
docker compose --env-file .env.production down                 # stop, keep volumes
docker compose --env-file .env.production down -v              # stop and DELETE the database volume
```

### First deployment checklist

1. `POSTGRES_PASSWORD` is a long random value (`openssl rand -hex 24`).
2. `NEXT_PUBLIC_SITE_URL` is the real public origin (`https://shreegurukrupa.co.in`, no trailing slash).
3. `ADMIN_EMAIL` / `ADMIN_PASSWORD` set for the first start. The container creates that
   administrator if it does not exist, and leaves it alone on later starts
   (`RESET_PASSWORD=1` resets it). The seed never creates users, and the local test account
   `admin@srigurukripa.test` is **not** created by the container.
4. The app port is bound to `127.0.0.1` and a TLS reverse proxy sits in front (§5).
5. A backup job runs `pg_dump` on a schedule and the restore has been tried once (§7).

---

## 5. Putting it on the internet — cheap options

The application needs a long-running Node process and Postgres; it is not a static site and
not a serverless-first app (the in-memory login throttle and local disk cache assume one
instance). Ranked by cost and simplicity:

### Option A — one small VPS (chosen route)

> **Decision:** this is the route we are taking. The full, step-by-step runbook —
> provider, DNS, hardening, Docker, TLS, backups, go-live and rollback — is in
> [`Production-Plan.md`](./Production-Plan.md). This section is the summary; follow the
> Production Plan when you actually deploy.

Any 1 vCPU / 1 GB RAM / 25 GB SSD VPS with Docker. Capacity is ample: a showcase with a few
thousand visitors a day uses a fraction of it. Recommended: **Vultr Cloud Compute, Regular
plan** — 1 vCPU / 1 GB RAM / 25 GB SSD / 1 TB transfer, Ubuntu 24.04 LTS, full root on KVM,
**$5 / month** billed hourly with a $5 monthly cap and the same renewal price, in **Mumbai**
(or Delhi NCR / Bangalore). Vultr is an established provider (since 2014, 34 regions) with
an India presence — the cheapest **trusted** option (December 2026). DigitalOcean Bangalore
($6), AWS Lightsail Mumbai ($7) or Linode Mumbai ($5) work identically — only the "create
server" clicks differ. A larger **Hetzner EU / Singapore** VM with the same CDN was evaluated
and rejected: its in-stock 2 GB plan costs more than Vultr's 1 GB, and a CDN cannot cache the
dynamic HTML, so an offshore origin only adds latency for Indian visitors
(`Production-Plan.md` §2.1).

In front sits the **free Cloudflare CDN / DNS proxy**: visitor TLS terminates at Cloudflare's
Indian PoPs; `/_next/static/*` and `/media/*` (both `public, max-age=31536000, immutable`)
are edge-cached for a year, while HTML stays dynamic (`private, no-store` from Next.js) and
is never cached at the edge.

```
visitor ──► Cloudflare (DNS + CDN, cache /_next/static/* and /media/*) ──► Caddy (80/443, TLS) ──► 127.0.0.1:3000 (app) ──► db (private)
```

1. Create a **Vultr** Cloud Compute Regular 1 GB server in Mumbai with an SSH key, create a
   free **Cloudflare** account, add **`shreegurukrupa.co.in`** and point the registrar at
   Cloudflare's nameservers; `A` records for `@` and `www` → `SERVER_IP` (grey cloud until TLS
   works).
2. Harden the host, install Docker Engine + Compose plugin, and open only 22/80/443 in `ufw`
   (exact commands in `Production-Plan.md` §5).
3. Copy the repository (`C:\Builds\shreegurukrupa`, formerly `C:\P-POC\Showcase`) to
   `/srv/sri-gurukripa/app` (`rsync`/`scp`; the GitHub remote is storage only and is not used
   for deploys), create `.env.production` from `.env.production.example` with a strong
   `POSTGRES_PASSWORD`, `NEXT_PUBLIC_SITE_URL=https://shreegurukrupa.co.in` and
   `TRUST_PROXY=true`, then `docker compose --env-file .env.production up -d --build`.
4. Optionally seed the demo catalogue once:
   `docker compose --env-file .env.production --profile seed run --rm seed`.
5. Install **Caddy 2.11+** from its official repository (Ubuntu's `caddy` 2.6.2 lacks
   `client_ip_headers`) and use the production Caddyfile in `Production-Plan.md` §6.5: it
   trusts only Cloudflare's IP ranges and reads the real visitor IP from `CF-Connecting-IP`,
   then forwards it in `X-Forwarded-For`; Let's Encrypt certs are obtained and renewed
   automatically.
6. Switch both DNS records to **Proxied (orange)**, SSL/TLS to **Full (strict)**, and add the
   two Cloudflare Cache Rules (`/_next/static/*`, `/media/*`) from `Production-Plan.md` §6.6.
   Confirm `https://shreegurukrupa.co.in/api/health` returns `{"ok":true,"database":"up"}`, a hashed
   asset and a `/media/...` image show `cf-cache-status: HIT`, HTML shows `DYNAMIC`, sign in
   at `/admin` with the production administrator, and add the daily backup timer and uptime
   monitor from `Production-Plan.md` §7.

For a fully worked example with every command, file and check in order, use
[`Production-Plan.md`](./Production-Plan.md).

### Option B — home / office server or NAS (TrueNAS, Proxmox, Raspberry Pi 4/5)

Same compose file; expose it through a Cloudflare Tunnel, Tailscale Funnel, or a port
forward with a reverse proxy. Since media is in Postgres and the app needs no inbound ports
other than HTTP, a tunnel keeps the home IP private. A Pi 4 with 4 GB and an SSD is enough
for the demo catalogue and a few thousand visits a day; a Raspberry Pi is ARM64 and the
images (`node:22-bookworm-slim`, `postgres:17-alpine`) are multi-arch.

### Option C — container PaaS (Fly.io, Railway, Render, Northflank)

Deploy the `Dockerfile` as one service and a managed Postgres as another; set
`DATABASE_URL`, `NEXT_PUBLIC_SITE_URL` as a build arg, `DATABASE_POOL_MAX=3`,
`TRUST_PROXY=true` (these platforms terminate TLS and forward client IPs). Notes:
* Run **one** app instance (no shared cache or throttle otherwise).
* Attach a small persistent volume at `/app/.next/cache` if the platform supports it;
  without it the cache is rebuilt on each deploy/restart (correct, just slower first hit).
* Run migrations via the container start (default) or set `SKIP_MIGRATIONS=1` and run
  `node scripts/migrate.mjs` as a release step.

### What *not* to reach for

* **Serverless / edge-only** (Vercel Hobby, Cloudflare Workers): the app expects a
  long-lived Node process; Postgres over the internet from serverless functions adds latency
  and connection limits.
* **Kubernetes / multi-instance**: unnecessary. If it ever becomes necessary, read
  `architechture.md` §9: share the Next cache handler and move the login throttle to Postgres.

### Cost sketch (monthly, indicative)

| Item | Option A | Option B | Option C |
|---|---|---|---|
| Compute | $5 VPS (Vultr, Mumbai) | electricity | ~$5–10 (small VM + volume) |
| Postgres | in the same VPS (container) | same | managed ~$5–10 or container on the same VM |
| Storage / media | in Postgres (no extra) | disk | volume ~$0.10/GB |
| TLS | Let's Encrypt via Caddy (behind Cloudflare) | tunnel / LE | included |
| CDN | Cloudflare free plan — edge-caches `/_next/static/*` and `/media/*` | — | optional |
| **Total** | **≈ $5 (+ 18% GST)** | **≈ $0–2** | **≈ $10–20** |

---

## 6. Security hardening before going public

* Create a real administrator account and **remove or change the demo admin**
  (`admin@srigurukripa.test` / `Gurukripa!Studio2026`):
  `docker compose … exec app node scripts/bootstrap-admin.mjs` with `ADMIN_EMAIL` and
  `ADMIN_PASSWORD` set to the new account, sign in as it, then delete the demo user from
  **Users** (or change its password).
* Use a strong unique `POSTGRES_PASSWORD`; the database is not published to the host by
  default.
* Terminate TLS at a reverse proxy; the app sets `Secure` cookies in production, so sign-in
  only works over HTTPS (use `https://localhost` or set `NODE_ENV` accordingly on plain-HTTP
  LAN tests).
* Optionally restrict `/admin` by IP at the proxy level or add HTTP basic auth in front of it.
* Keep the host patched; rebuild the image to pick up base-image and npm security updates
  (`docker compose build --pull`).
* Backups are your responsibility — see §7.
* `robots.txt` disallows `/admin`, `/api/` and `/search`; the sitemap only lists published
  content.

---

## 7. Backup and restore

Everything persistent is in Postgres: content, settings, users, sessions, **and image
bytes** (original metadata + WebP variants). The only other state, `.next/cache`, is
disposable.

**Backup (custom format, compressed, consistent):**

```bash
# Compose deployment — writes into ./backups on the host
mkdir -p backups
docker compose --env-file .env.production exec -T db \
  pg_dump -U showcase -d showcase --format=custom > "backups/showcase-$(date +%F-%H%M).dump"
```

(`--env-file` credentials: replace `-U showcase` with `${POSTGRES_USER}` and `-d` with
`${POSTGRES_DB}` if you changed them.)

A simple cron/Task Scheduler job once a day, keeping 14 daily + 8 weekly copies off-site
(`rclone`, S3/B2, or just another machine), is more than enough. A dump grows with the
image bytes stored in `media_variants`: the seeded 14 saree photos (8 WebP widths each)
take ~27 MB in Postgres, so expect the database to sit around 30–40 MB after seeding and a
compressed dump in the low tens of MB. Measure yours with `ls -lh` after the first backup.

Also keep a copy of `.env.production` somewhere safe (it is not in the database) and note the
`NEXT_PUBLIC_SITE_URL` you built with.

**Restore** (tested: row counts for nodes, media, variants, trees, settings and users all
came back intact):

```bash
# 1. Stop the app so nothing writes during the restore
docker compose --env-file .env.production stop app

# 2. Restore into the existing database. --clean --if-exists drops existing objects first.
#    --no-owner/--no-privileges avoids role errors when the dump came from another host.
docker compose --env-file .env.production exec -T db \
  pg_restore -U showcase -d showcase --clean --if-exists --no-owner --no-privileges \
  < backups/showcase-YYYY-MM-DD-HHMM.dump

# 3. Start the app again. The entrypoint sees migrations already recorded in _migrations.
docker compose --env-file .env.production start app
```

Restoring into a **fresh** volume instead:

```bash
docker compose --env-file .env.production up -d db
docker compose --env-file .env.production exec -T db createdb -U showcase showcase_restore   # optional new db
docker compose --env-file .env.production exec -T db \
  pg_restore -U showcase -d showcase_restore --no-owner --no-privileges < backups/xxx.dump
# point DATABASE_URL at the restored db and restart the app
```

After a restore, sign in and check a product page and the media URL for one image; the
rendered-page cache is rebuilt automatically on first request.

---

## 8. Upgrades and migrations

* **Schema changes** are plain SQL files in `drizzle/`, generated with
  `npm run db:generate` (Drizzle Kit) and edited by hand when triggers or partial indexes
  are involved (see `drizzle/0001_node_integrity_triggers.sql`). They are applied in
  filename order. A file is recorded in `_migrations` only after **all** of its statements
  succeed in a single transaction.
* **Running migrations**: automatically on container start (`docker-entrypoint.sh`), or
  manually with `node scripts/migrate.mjs` (bundled) / `npm run db:migrate` (from source).
  Concurrent migrators are serialised with a Postgres advisory lock.
* **Deploying a new version** (compose):

  ```bash
  # take a backup first
  docker compose --env-file .env.production exec -T db pg_dump -U showcase -d showcase --format=custom > backups/pre-deploy.dump
  docker compose --env-file .env.production up -d --build
  docker compose --env-file .env.production logs -f app   # watch entrypoint + start
  curl -fsS http://127.0.0.1:3000/api/health
  ```

  Downtime is a few seconds (the container is recreated). The `next cache` volume survives.
* **Changing the domain / `NEXT_PUBLIC_SITE_URL`** requires `--build` (it is inlined by
  `next build`), not just a restart.
* **Rolling back**: check out the previous version, rebuild with the same command. Schema
  migrations are forward-only; if a release included a destructive migration, restore the
  pre-deploy dump instead.
* **Migrations from source** need the dev dependencies and `.env` with `DATABASE_URL`
  (the container scripts have their own copies of `postgres` and `drizzle-orm` bundled).

---

## 9. Operations runbook

| Symptom | Check | Action |
|---|---|---|
| `app` container keeps restarting | `docker compose logs app` — entrypoint messages say if the DB is unreachable or a migration failed | fix `DATABASE_URL` / database health; a failed migration is printed with its filename |
| `/api/health` returns 503 | `docker compose ps` (is `db` healthy?), `docker compose logs db` | restart `db` if crashed; check disk space on the volume |
| Site shows old content after an edit | edits call `revalidatePublic()`; if that was bypassed (e.g. a manual SQL edit or the e2e crash sweep) the snapshot refreshes within an hour | restart the app or make any CMS edit to invalidate immediately |
| Images 404 | were they uploaded or deleted? Is the media row present? | media bytes live in `media_variants`; a restore brings them back together with the rows |
| Sign-in says session expired | cookie is `Secure` in production → must be on HTTPS; user was deleted or password changed (sessions revoked) | use HTTPS; sign in again |
| `Too many sign-in attempts` | 8 failures per email per 15 min; resets on success, after the window, or on restart | wait, or restart the app |
| Disk filling up | `pgdata` volume (uploads are in Postgres) | check for large uploads in Media, prune unused ones; prune old backups |
| Rate-limited by the throttle for everyone behind a proxy | `TRUST_PROXY` is `true` but the proxy does not send `X-Forwarded-For` | configure the proxy, or set `TRUST_PROXY=false` |
| Docker build: `SELF_SIGNED_CERT_IN_CHAIN` | TLS-inspecting proxy on the build network | put the CA bundle at `.docker-ca/extra-ca.pem` (§3) |

Log sources: `docker compose logs app` (entrypoint + Next.js server + `[action] unexpected
error` messages), `docker compose logs db` (Postgres). Application errors are never shown to
browsers — only the generic "Something went wrong" is returned.

---

## 10. Verification before "done" — what has been tested

The following was exercised on this machine (2026-12-22):

* `npm run check`: TypeScript strict, ESLint zero warnings, **114 Vitest tests pass**.
* `npm run build`: production build succeeds, standalone output in `.next/standalone`.
* Local dev (port 3000) e2e run against the seeded Sri Gurukripa database: **24/24 passed**
  (11 public + 13 admin), including responsive lazy listing images, the incremental
  listing API with clamping and validation, and cross-page `/#visit` navigation.
* Dev database after `db:seed -- --reset`: 2 trees (`silk`, `handloom`), 7 clusters,
  14 products, 14 media rows (real photos, 83 WebP variants total), 4 showcase cards,
  1 site settings row, 1 admin user (`admin@srigurukripa.test`). Database size ~35 MB, of
  which `media_variants` is ~27 MB (6 widths per photo — 5 for the 1024 px-wide one).
* **Production container (re-verified for the Sri Gurukripa build, 2026-12-23):**
  * `docker build -t sri-gurukripa-showcase:latest .` — builds from the repo root; the 297 MB
    image contains the standalone server, `drizzle/` and the three bundled scripts. The
    optional `.docker-ca/extra-ca.pem` is used only during `npm ci` on a TLS-inspecting
    network and never copied into the image.
  * `docker compose -p sri-gurukripa-compose-test --env-file .scratch/prod.env up -d --build`
    against fresh volumes (`APP_PORT=3099`): `db` became healthy, `app` waited for it,
    applied `0000_initial_schema.sql`, `0001_node_integrity_triggers.sql` and
    `0002_grey_deathstrike.sql`, created `admin@srigurukripa.test`, and reported
    `healthy` via `/api/health` (`{"ok":true,"database":"up"}`).
  * `docker compose … --profile seed run --rm seed` — the `tools` image seeded 2 trees,
    7 clusters, 14 products, 4 showcase cards and 14 photos (83 variants, 35 MB DB) with no
    network access; home, `/silk`, `/silk/banarasi`, `/handloom`, a product page and
    `/api/health` all returned 200 with the Sri Gurukripa brand and the `MG Road, Nagar`
    address.
  * **All 24 Playwright e2e tests pass against the production container**
    (`E2E_BASE_URL=http://localhost:3099`, 13 admin + 11 public), run against the seeded
    stack in 58 s.
  * Container restart: migrations are idempotent ("Database is up to date"), admin bootstrap
    says "already exists; nothing to do", the container returns to `healthy`, and the pages
    still render.
  * Backup/restore: `pg_dump --format=custom` produced a 30.5 MB dump of the seeded
    stack; `pg_restore` into a new database `showcase_restore` succeeded and row counts
    matched exactly — `trees` 2, `nodes` 21, `product_profiles` 14, `media` 14,
    `media_variants` 83, `showcase_cards` 4, `site_settings` 1, `users` 1, `_migrations` 3.
    (The seeded photos give ~27 MB of variants and a ~35 MB database; dumps are larger than
    the live data because the custom format stores the table data uncompressed for this
    content.)
  * Test stack removed with `docker compose -p sri-gurukripa-compose-test down -v`
    (volumes and network deleted).

Not covered here: a live public-domain TLS setup, long-running load, and operation on ARM
hardware — the image and compose file are portable but were not run on those environments.
See [`Production-Plan.md`](./Production-Plan.md) for the rollout plan that covers those.
