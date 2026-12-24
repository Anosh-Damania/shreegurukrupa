# Sri Gurukripa Showcase

An end-to-end **saree shop showcase**: a public, mobile-first website with a
tree-structured catalogue and a small self-hosted CMS. Visitors browse collections →
clusters → products; staff curate trees, pages, products, specifications, showcase cards,
site settings and images from `/admin`.

Showcase only — **no cart, no checkout, no buy button**. A product may carry an optional
price *label* for information, nothing more.

| | |
|---|---|
| Public site | Next.js 16 (App Router, standalone), React 19, TypeScript, Tailwind CSS v4 |
| Data | Postgres 17, Drizzle ORM, postgres.js, Zod |
| Media | sharp: uploads re-encoded once into WebP variants stored in Postgres |
| Auth | custom scrypt passwords + hashed session tokens in an httpOnly cookie |
| Tests | Vitest (114 unit tests) + Playwright (24 e2e tests) |
| Deploy | one Docker image + Postgres 17 (compose file included) |

Documentation: **[Architecture](docs/architechture.md)** ·
**[Implementation](docs/Implementation.md)** · **[Deployments](docs/Deployments.md)** ·
**[Public production plan](docs/Production-Plan.md)**

---

## What it does

* **Multiple catalogue trees.** The CMS can create any number of collections (`Silk`,
  `Handloom`, `Bridal`, …), each with its own slug, order and publish switch. The seeded
  store ships with **Silk** (Banarasi, Kanchipuram, Chanderi) and **Handloom** (Jamdani,
  Bandhani, Cotton checks).
* **Clusters and products, any depth.** Every node is either a *cluster* (non-leaf) or a
  *product* (leaf). Clusters can contain clusters and products in any mix, to any depth.
  Clicking a node opens a page listing **its children**; products open a detail page with
  gallery, description, optional price label and a flexible **specification table**
  (Fabric, Weave, Colour, Zari, Border, Pallu, Length, Occasion, Care, Origin, …).
* **Incremental listings.** A collection or cluster page server-renders the first page of
  cards (6 per section) and lazily fetches further pages from `/api/listing` as the visitor
  scrolls, with a visible "Load more" button as a keyboard/no-JS fallback.
* **Tree integrity in the database.** Triggers and partial unique indexes guarantee a
  product never has children, a node never moves into another tree or under its own
  descendant, and sibling slugs are unique. Renames and moves leave **308 redirects** so old
  links keep working.
* **Home page content.** Hero, value ribbon, showcase cards (linked to a page, a collection,
  a custom URL, or no link), featured products, collections overview, brand story and
  visit/contact block — all editable, with SEO title/description.
* **Fast in-page navigation.** Links to home-page sections (`Visit`, `#story`) are plain
  anchors across routes — the browser navigates to the document and lands on the section
  immediately, instead of waiting for a client-side RSC fetch. On the home page itself they
  scroll smoothly in place.
* **Search** across published content, a generated **sitemap** and **robots.txt**.
* **CMS**: dashboard, collections & node tree, node editor (with media picker, gallery,
  specs, publish/feature toggles, move, reorder, delete with confirmation), showcase cards,
  media library (upload, alt text, usage check, safe delete), site settings, users
  (admin/editor roles, password change).
* **Media without external services.** Uploads are validated by decoding, resized into
  `96/320/640/960/1280/1920` WebP variants and served from `/media/{id}/w/{width}` with
  immutable caching. Listing cards advertise the stored widths via `srcset`/`sizes` and
  lazy-load; the full-width variant is only requested on the product page gallery. No S3
  and no `next/image` optimizer; in production the free Cloudflare CDN edge-caches these
  immutable URLs (see `docs/Production-Plan.md` §6.6).
* **Real seed catalogue.** 14 CC-licensed saree photographs (`scripts/seed-images/`, with
  attribution in `credits.json`) go through the same upload pipeline as CMS uploads, so
  every stored variant and byte size is real.
* **Cheap to run.** One app container + one Postgres container, everything (including
  images) in the database so a backup is a single `pg_dump`.

---

## Quick start

Prerequisites: Node.js ≥ 22, Docker.

```bash
docker run -d --name showcase-pg-dev \
  -e POSTGRES_USER=showcase -e POSTGRES_PASSWORD=showcase -e POSTGRES_DB=showcase \
  -p 127.0.0.1:55432:5432 -v showcase-pg-dev-data:/var/lib/postgresql/data \
  postgres:17-alpine

cp .env.example .env
npm ci
npm run db:migrate
npm run db:seed
ADMIN_EMAIL=admin@srigurukripa.test ADMIN_PASSWORD='Gurukripa!Studio2026' ADMIN_NAME='Anosh Damania' npm run admin:create
npm run dev
```

* Public site: <http://localhost:3000>
* CMS: <http://localhost:3000/admin> — `admin@srigurukripa.test` / `Gurukripa!Studio2026`

> `admin@srigurukripa.test` / `Gurukripa!Studio2026` is the local development and test account (it is
> also the default the Playwright suite signs in with, see `e2e/helpers.ts`). It is not
> created by the seed or by the container. Create your own administrator and remove the
> demo one before exposing an instance publicly (see
> [Deployments §6](docs/Deployments.md#6-security-hardening-before-going-public)).

### Production with Docker Compose

```bash
cp .env.production.example .env.production     # set POSTGRES_PASSWORD, NEXT_PUBLIC_SITE_URL, ADMIN_*
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production --profile seed run --rm seed   # optional demo content
```

Migrations and the first-admin bootstrap run automatically on container start. See
[Deployments](docs/Deployments.md) for reverse proxies, a cheap VPS setup, backups, restore
and upgrades, and [Production-Plan](docs/Production-Plan.md) for the full checklist to put
the site on a real public domain.

---

## Commands

| Command | Description |
|---|---|
| `npm run dev` | Development server (`http://localhost:3000`) |
| `npm run build` | Production build (`output: "standalone"`) |
| `npm run start` | Serve the production build (`next start`) |
| `npm run build:scripts` | Bundle CLI scripts for the Docker image (done by the Dockerfile) |
| `npm run check` | Typecheck + ESLint + unit tests |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright e2e (needs a running server, see below) |
| `npm run test:e2e:public` / `npm run test:e2e:admin` | Public-only / admin-only e2e |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:migrate` | Apply pending SQL migrations |
| `npm run db:seed` | Load the Sri Gurukripa saree catalogue (idempotent; `-- --reset` replaces content) |
| `npm run db:reset` | Drop schema, migrate (`-- --seed` to seed); refuses in production |
| `npm run db:demo-reset` | `db:reset --seed` |
| `npm run db:generate` | Generate a migration from schema changes (Drizzle Kit) |
| `npm run admin:create` | Create/reset an administrator from `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` (`RESET_PASSWORD=1` resets) |

### End-to-end tests

The Playwright suite runs against a live server and cleans up after itself with uniquely
named fixtures.

```bash
npm run dev &                                   # or the Docker container on another port
npm run test:e2e                                # 24 tests, system Chrome, workers: 1

# against the production container
E2E_BASE_URL=http://localhost:3099 npm run test:e2e

# let Playwright start the dev server itself
E2E_FRESH=1 npm run test:e2e
```

Environment: `E2E_BASE_URL` (default `http://localhost:3000`), `CHROME_PATH` (defaults to
system Chrome/Edge, then Playwright's browser), `ADMIN_EMAIL` / `ADMIN_PASSWORD` (default
to the local admin `admin@srigurukripa.test` / `Gurukripa!Studio2026`). `e2e/global-teardown.ts`
sweeps leftover `Atelier <stamp>` / `Slug Guard` / `Move Guard` trees, `E2E` cards and
`e2e-<stamp>.png` uploads directly from Postgres in case a test crashed before its UI
cleanup.

---

## Project layout

```
src/app/(site)/          public pages: home, /{tree}, /{tree}/…/{path}, /search
src/app/admin/           login + protected CMS screens + all server actions
src/app/api/listing/     incremental listing endpoint (GET ?tree=&path=&kind=&offset=&limit=)
src/app/api/health/      liveness + DB probe
src/app/media/[id]/w/    image variant route
src/proxy.ts             Next 16 proxy (ex-middleware): stamps the admin path for ?next= deep links
src/components/          public components (incl. PagedListing, HashLink), admin components, MediaImage
src/lib/domain/          pure rules: tree, slug, image, text, listing, errors (unit-tested)
src/lib/services/        business operations, transactions, cache invalidation
src/lib/repositories/    Drizzle queries
src/lib/db/              schema + pool
src/lib/validation/      Zod schemas
drizzle/                 SQL migrations (schema source of truth)
scripts/                 seed, seed-images (real CC photos + credits.json), reset, migrate, bootstrap-admin, wait-for-db
tests/unit/              Vitest
e2e/                     Playwright specs and helpers
docs/                    architechture.md, Implementation.md, Deployments.md, Production-Plan.md
Dockerfile, docker-compose.yml, docker-entrypoint.sh, .env*.example
```

---

## Data model in one glance

```
trees ──< nodes (kind: cluster | product, self-referencing parent_id)
             ├── product_profiles   (sku, price_display, specifications JSON map — ordered)
             ├──< node_media >── media ──< media_variants (WebP bytes, PK media_id+width+format)
             └──< node_redirects    (old path → node, 308)
showcase_cards   (title, subtitle, description, image, link: none | url | tree | node)
site_settings    (singleton: brand, hero, story, contact, social, SEO)
users ──< sessions
```

* Sibling slugs unique via partial unique indexes (`parent_id IS NULL` handled separately
  from non-null parents). Root paths are `/{tree}/{slug path…}`.
* Unpublished trees are hidden; an unpublished cluster hides its whole subtree.
* Specifications are an open key/value map: add any keys from the product form, they render
  in authored order.

More detail: [Architecture §5](docs/architechture.md#5-data-model).

---

## Environment variables

See [`.env.example`](.env.example) (local) and
[`.env.production.example`](.env.production.example) (compose). Summary:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string (required) |
| `NEXT_PUBLIC_SITE_URL` | Public origin for sitemap/robots/metadata; **inlined at build time** |
| `DATABASE_POOL_MAX` | Pool size per process (default 5) |
| `TRUST_PROXY` | `true` behind a reverse proxy so `X-Forwarded-For` feeds the login throttle |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Optional first-admin bootstrap (container start or `npm run admin:create`) |

---

## Quality gates

* `npm run check` — strict TypeScript, ESLint (Next core-web-vitals + TypeScript, zero
  warnings), 114 Vitest unit tests.
* `npm run test:e2e` — 24 Playwright tests: public traversal, specs, gallery `srcset`,
  responsive lazy listing images, incremental listing API + clamping, hash-link navigation,
  no-commerce-affordances check, 404s, sitemap/robots, search, mobile drawer + no horizontal
  overflow at 390 px; auth guards, deep-link return, open-redirect rejection, every admin
  screen, full catalogue lifecycle with redirects, duplicate slugs, move guard, cards with
  URL sanitisation, settings round trip, media upload/alt/delete rules with a real WebP
  width assertion, user password policy.
* Verified against the **production Docker container** as well as the dev server; backup and
  restore of the database verified. Details in
  [Deployments §10](docs/Deployments.md#10-verification-before-done--what-has-been-tested).

---

## License / status

Private project (`"private": true`). Repository: `https://github.com/Anosh-Damania/shreegurukrupa`
(working copy `C:\Builds\shreegurukrupa`). See `LICENSE` (proprietary; all rights reserved).
