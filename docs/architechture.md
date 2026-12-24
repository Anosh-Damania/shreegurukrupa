# Architecture — Sri Gurukripa Showcase

> A saree shop **showcase** (no cart, no checkout, no prices to transact) with a
> tree-structured catalogue and a small self-hosted CMS. Built to be cheap to run, simple to
> deploy, and to stay flexible as the store's taxonomy grows.

---

## 1. Goals and non-goals

| Goal | How it is met |
|---|---|
| Owner configures **multiple catalogue trees** | `trees` table + a CMS `Collections` screen. Any number of trees, each with its own slug and publish switch. |
| Non-leaf nodes are **clusters**; leaf nodes are **products**; arbitrary depth | `nodes.kind` enum (`cluster` / `product`), self-referencing `parent_id`, database triggers enforcing the leaf rule and acyclicity. No fixed depth in code. |
| Clicking a node opens **its children on another page** | URLs mirror the path: `/{tree}/{cluster}/{sub-cluster}/{product}`. A cluster page lists its child clusters and products as cards. |
| Home page has **other content** | Hero, value ribbon, showcase cards, featured products, collection overview, brand story, visit/contact — all editable in `Site settings` / `Showcase cards`. |
| Mobile-first and **responsive** | Tailwind CSS v4, mobile drawer navigation, fluid grids, `srcset` with stored image widths. Tested at 390 px and 1440 px. |
| **Specifications** are a flexible key/value map | `product_profiles.specifications` is JSON (not jsonb) preserving authored order; the form is an add/remove row editor, keys are free text. |
| **No ION technology**, public technologies only | Next.js, React, TypeScript, Tailwind, Drizzle, postgres.js, Zod, sharp, Playwright, Vitest. No internal packages; the app depends on no external CDN at runtime (the production Cloudflare proxy in front is infrastructure, not an app dependency). |
| **Cheap** to deploy | One small Node container + one Postgres 17 container, or a single VPS. Media lives in Postgres, no object storage, no Redis, no managed queue. In production the free Cloudflare CDN edge-caches the immutable static/media URLs in front of the VPS (`Production-Plan.md` §2.1, §6.6). |
| Sound and easy to operate | Migrations on start, tagged cache invalidated on edits, health endpoint, `.env` files, docs, automated tests. |

Non-goals (deliberately absent): shopping cart, checkout, payments, customer accounts,
promotions, multi-language URLs, multi-tenant isolation, real-time collaboration.

---

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16.5.3** (App Router, Turbopack, `output: "standalone"`), React 19.3.1, TypeScript 5.9.3 | Server components + server actions cover the whole site and CMS with one deployable. |
| Styling | **Tailwind CSS v4.3.5** (`@tailwindcss/postcss`), `@fontsource-variable` fonts (self-hosted, no Google Fonts request) | No build config, tiny CSS, no third-party font calls. |
| Database | **Postgres 17**, Drizzle ORM 0.45.4, postgres.js 4.3.0 | Relational integrity for a tree; Drizzle is typed and has no runtime overhead. |
| Validation | **Zod 4.6.7** | Every server action parses `FormData` through a schema before touching the database. |
| Images | **sharp 0.35.6**, processed on upload into WebP variants stored as `bytea` | No `next/image` optimizer, no S3, no external image host. Everything is in the DB backup. |
| Icons | lucide-react (tree-shaken) | Inline SVG, no icon font. |
| Tests | **Vitest 5.1.2** (unit, 114 tests), **Playwright 1.66.1** (e2e, 24 tests) | Pure logic is unit-tested; browser flows and the CMS lifecycle are end-to-end tested against real Chrome. |
| Tooling | tsx (scripts), esbuild (bundles runtime CLI scripts for the image), Drizzle Kit (schema migration generation) | Dev dependencies never reach production. |

Everything is public open-source software. There is no ION dependency and no runtime
call to any third-party service (fonts are bundled, no analytics, no external images).

---

## 3. System context

```
              ┌────────────────────────────── browser ──────────────────────────────┐
              │  visitors  →  public pages        staff  →  /admin (cookie session)  │
              └──────────────────────────────────┬──────────────────────────────────┘
                                                 │ HTTPS (reverse proxy, optional)
                                     ┌───────────▼────────────┐
                                     │  Next.js standalone     │
                                     │  ┌──────────────────┐   │
                                     │  │ (site) routes    │   │  reads cached snapshot
                                     │  │ /admin screens   │   │  mutations via server actions
                                     │  │ /media route     │   │  streams stored WebP variants
│  │ /api/listing     │   │  pages of cards for infinite scroll
                                     │  │ /api/health      │   │
                                     │  │ proxy.ts         │   │  stamps x-admin-path header
                                     │  └────────┬─────────┘   │
                                     └───────────┼─────────────┘
                                                 │ postgres.js, pool ≤ 5
                                     ┌───────────▼─────────────┐
                                     │  Postgres 17             │
                                     │  content + media bytes   │
                                     └──────────────────────────┘
```

One process serves both the public site and the CMS. There is no separate API tier: the
CMS mutates the database through **server actions** in `src/app/admin/actions.ts`, and
the public pages read the database through the service layer. That is enough for a store
with a handful of editors and low visitor traffic, and it cuts the moving parts (and the
bill) to two containers.

---

## 4. Repository layout

```
src/
  proxy.ts                    Next.js 16 "proxy" (ex- middleware): stamps x-admin-path for admin deep links
  app/
    layout.tsx                root metadata (brand, SEO), fonts, globals
    (site)/                   public site (header/footer layout)
      page.tsx                home: hero, showcase cards, featured products, collections, story, visit
      [treeSlug]/page.tsx     a collection tree's landing page
      [treeSlug]/[...path]/   a cluster page (children listing) or a product page
      search/page.tsx         client-side-query search over the cached snapshot
    api/listing/route.ts      GET pages of cards for incremental listing (same snapshot)
    admin/
      layout.tsx              bare admin layout (no site header)
      login/                  sign-in page + form (uses AdminForm)
      (protected)/            everything behind auth; layout redirects to /admin/login?next=…
        page.tsx              dashboard (counts, quick links)
        collections/…         trees list, tree page (node tree), node new/edit
        cards/…               showcase cards list, new, edit
        media/                media library (upload, alt text, usage, delete)
        settings/             site settings form
        users/                users list, create, role change, password change
      actions.ts              ALL server actions ("use server"), each guarded + Zod-validated
    media/[id]/w/[width]/route.ts   serves a stored WebP variant (immutable, 1-year cache)
    api/health/route.ts       DB liveness probe for Docker / uptime monitors
    robots.ts, sitemap.ts, not-found.tsx
  components/
    public/                   site header (mobile drawer), footer, sections, cards, gallery, reveal,
                              PagedListing (incremental card grid), HashLink (in-page anchors)
    admin/                    AdminForm + form controls, node tree, media picker/library, forms
    ui/media-image.tsx        <img srcset> built from stored variant widths
  lib/
    db/                       Drizzle schema + lazy pool singleton
    domain/                   pure rules: tree, slug, image, text, listing, errors (no I/O)
    repositories/             thin Drizzle query functions per table
    services/                 business operations + cache invalidation + auth
    validation/schemas.ts     Zod input schemas shared by actions and tests
    auth/                     password (scrypt), session tokens, guard (cookies → user)
    cache.ts                  cache tags + revalidatePublic()
    actions.ts                ActionResult helpers, parseOrThrow, requireActionUser/Admin
drizzle/                      SQL migrations (source of truth for the schema)
scripts/                      seed, seed-images (real photos + credits), reset, migrate, bootstrap-admin, wait-for-db
e2e/                          Playwright specs, helpers, global teardown
tests/unit/                   Vitest specs for pure domain logic
Dockerfile, docker-compose.yml, docker-entrypoint.sh, .dockerignore
docs/                         this file, Implementation.md, Deployments.md
```

---

## 5. Data model

```
users ──< sessions

trees ──< nodes (self-referencing parent_id) ──< product_profiles (1:1, products)
  │           │
  │           ├──< node_media >── media ──< media_variants
  │           └──< node_redirects
  └──< showcase_cards (optional link tree/node)
site_settings (singleton id = 1) ── media (hero, story)
```

| Table | Purpose | Notable columns / constraints |
|---|---|---|
| `users` | CMS accounts | unique lowercased email, `role` enum (`admin`, `editor`), scrypt `password_hash` |
| `sessions` | Signed-in sessions | PK is the **SHA-256 hex** of the cookie token; `expires_at`; cascade on user delete |
| `trees` | Independent catalogue hierarchies | unique `slug`, `is_published`, `position` |
| `nodes` | Clusters and products | `tree_id`, nullable `parent_id` (cascade), `kind` enum, `slug`, `position`, `is_published`, `is_featured`, `cover_media_id` (set null) |
| `product_profiles` | Product-only extras | `sku`, `price_display` (label only), `specifications` JSON **ordered map** |
| `node_media` | Ordered product/cluster gallery | unique `(node_id, media_id)`, media delete is **restricted** while referenced |
| `node_redirects` | Old public path → node | unique `(tree_id, old_path)`, written on rename/move |
| `media` | Uploaded image metadata | original filename, display width/height, alt text |
| `media_variants` | Resized WebP bytes | PK `(media_id, width, format)`, `bytes bytea`, cascade on media delete |
| `showcase_cards` | Home page showcase cards | title/subtitle/description, `media_id`, link type `none/url/tree/node` with target columns, `position`, `is_published` |
| `site_settings` | Brand, hero, story, contact, SEO | singleton `id = 1` |

### 5.1 Tree integrity (enforced twice)

**Application layer** (`src/lib/domain/tree.ts`, `src/lib/services/node-service.ts`):
builds forests from flat rows, resolves slug paths, prevents moving a node under itself or a
descendant, keeps sibling slugs unique by auto-suffixing `-2`, `-3`, …

**Database layer** (`drizzle/0001_node_integrity_triggers.sql`), so even a manual `psql`
edit cannot corrupt the catalogue:

1. A node's parent must belong to the **same tree**.
2. A `product` is a leaf: it can never be the parent of another node.
3. A node can never become its own ancestor (walk up from the new parent; a cycle raises).
4. Sibling slug uniqueness uses two **partial unique indexes** because root-level nodes have
   `parent_id IS NULL` and NULLs are distinct in a plain unique index:
   `nodes_parent_slug_uq (parent_id, slug) WHERE parent_id IS NOT NULL` and
   `nodes_root_slug_uq (tree_id, slug) WHERE parent_id IS NULL`.
5. A `cluster` is allowed to be empty or to mix clusters and products; arbitrary depth is
   intentional.

Publication is hierarchical on the public site: an unpublished tree hides everything
under it; an unpublished cluster hides its whole subtree (`pruneUnpublished`).

### 5.2 Public URL scheme

| URL | Renders |
|---|---|
| `/` | Home page |
| `/{tree}` | Tree landing: first-level children as cards (first page server-rendered, more loads on scroll) |
| `/{tree}/{cluster}` | Cluster page: its children (clusters and/or products) as cards, breadcrumbs; same paging |
| `/{tree}/…/{cluster}/{product}` | Product page: gallery, description, **specifications table**, price label (optional), sibling links |
| `/search?q=…` | Search published clusters/products by name/description across all trees |
| `/media/{id}/w/{width}` | A stored WebP variant; width is a hint, closest stored ≥ requested is returned |
| `/api/listing?tree=&path=&kind=&offset=&limit=` | Next page of cards for a published tree/cluster: `{ items, total, nextOffset }` |

Old URLs keep working after a rename or a move: `recordRedirectsForSubtree` writes
`node_redirects` rows for the node and every descendant, and the `[...path]` page calls
`permanentRedirect()` (308) when the path no longer resolves. A path that is live again is
never redirected (stale rows are removed).

Reserved top-level slugs (`admin`, `api`, `media`, `assets`, `_next`, `favicon.ico`,
`robots.txt`, `sitemap.xml`, `manifest.webmanifest`, `search`) are renamed by `ensureSlug`;
everything else, including `about` and `contact`, is valid content.

---

## 6. Request lifecycle and caching

### 6.1 Public pages

All public pages are `dynamic = "force-dynamic"` and read **one cached snapshot**:

```
getPublicSnapshot()  = unstable_cache(fetch settings, trees, nodes, profiles, media, gallery, cards)
                       tags: public:settings, public:cards, public:trees, public:catalog
                       revalidate: 3600 s
```

* The first request after invalidation runs 7 small queries in parallel and caches the JSON
  result (Next.js data cache, on disk under `.next/cache`).
* Every later request — including dynamic renders — reads the snapshot from cache; Postgres
  is not touched for content until the next edit or the hourly refresh.
* `dynamic = "force-dynamic"` is used so a request never receives a build-time or stale
  full-route render: every request re-runs the cheap pure functions (tree build, path
  resolution, filtering) over the cached snapshot. This avoids a subtle failure where a
  statically prerendered home page is only refreshed on the next visit after an edit.
* Every CMS mutation calls `revalidatePublic()` (`revalidatePath("/", "layout")` + each
  tag), so edits are visible on the very next request.
* Redirect lookups (`resolveRedirect`) query `node_redirects` directly — only on 404 paths,
  so the cost is paid only for old links.

### 6.1.1 Incremental listings

A collection page can hold hundreds of sarees; rendering every card (and its image markup)
in one response would slow the first paint and load images nobody scrolled to. Listings are
therefore paged:

* `src/lib/domain/listing.ts` holds the pure rules: `LISTING_PAGE_SIZE = 6`, bounded
  `offset`/`limit` (`clampInt`, 1–24 per page, capped offset) and `paginateListing(items,
  offset, limit)` returning `{ items, total, nextOffset }`.
* `listingPageFromSnapshot` (pure, unit-tested) and `getListingPage` (reads the snapshot)
  resolve the tree/cluster exactly like the page does — unpublished trees and hidden
  subtrees return `null`, and so does a product path (a product has no children to page).
  The optional `kind` filter lets a page that mixes clusters and products page each section
  independently.
* `GET /api/listing` is a thin HTTP wrapper: validates `tree`, `path`, `kind` (`cluster` |
  `product` | absent), clamps `offset`/`limit`, answers `400` for malformed input, `404`
  for unknown/hidden paths, `503` if the snapshot cannot be read, and sets
  `Cache-Control: public, max-age=0, must-revalidate` so CMS edits show up on the next
  load.
* The server component renders the **first page** of each section directly in the HTML.
  `PagedListing` (client component) takes over after hydration: an `IntersectionObserver`
  with a 600 px root margin fetches the next page before the sentinel scrolls into view,
  merges items by id (guarding against duplicates), and stops when `nextOffset` is `null`.
  A visible "Load more" button is always provided for keyboard users, for browsers without
  `IntersectionObserver`, and as "Try again" after a failed request. Without JavaScript the
  first page is still a complete, crawlable listing.

### 6.2 Media

Uploads are processed **synchronously once** into widths `96, 320, 640, 960, 1280, 1920`
(capped at the image's own width; never upscaled) as WebP q80, inside one transaction.
The `media/[id]/w/[width]` route never resizes on demand: it picks the best stored width,
so a hostile URL cannot trigger CPU work. Responses are
`Cache-Control: public, max-age=31536000, immutable` because a media id's bytes never
change. Responses also carry `Content-Security-Policy: default-src 'none'; sandbox` and
`X-Content-Type-Options: nosniff` as defence in depth for user-uploaded content.
`<MediaImage>` builds `srcset`/`sizes` and picks a fallback from the stored widths
(`fallbackWidthFor`), so the browser downloads the smallest adequate file. Listing cards
(`CollectionCard`, `ProductMiniCard`) and home page cards all go through `MediaImage` with
a card-sized `sizes` hint and lazy loading (only the first row of a listing is eager), so
a phone fetches the 320/640 px variant rather than the full-size photo. The product page
gallery is the only place that requests the large variants (its `sizes` hint describes the
large column; thumbnails use the 320 px variant).

### 6.3 Rendering and Progressive Enhancement

Public pages are server components. Interactivity is limited to:
* the mobile navigation drawer (`site-header.tsx`),
* a light scroll-reveal wrapper (CSS + IntersectionObserver, respects reduced motion),
* the incremental listing grid (`paged-listing.tsx`),
* the media gallery thumbnails (`product-gallery.tsx`),
* `HashLink` (`hash-link.tsx`) — plain `<a>` for links to a section of another page
  (`/#visit`, `/#story`). Next's `<Link>` would start an RSC fetch and only scroll once it
  resolves, which made "Visit" feel frozen for a second or more; a real document
  navigation lands on the anchor as soon as the browser paints it. On the same page a click
  is intercepted and smooth-scrolled locally (respecting `prefers-reduced-motion`), and
  modifier-clicks are never intercepted.

The CMS is server-rendered forms posting to server actions. Every form is wrapped in
`AdminForm` (see Implementation §4).

---

## 7. Authentication and authorization

* **Password hashing**: Node's built-in `scrypt` (N=16384, r=8, p=1, 64-byte key, random
  16-byte salt). The stored string is self-describing (`scrypt$N$r$p$salt$hash`), so
  parameters can be raised later without breaking existing hashes. No native dependency.
* **Policy**: ≥ 10 characters and at least 3 of lowercase / uppercase / digits / symbols.
* **Sessions**: random 32-byte token in an `httpOnly`, `SameSite=Lax` cookie
  (`showcase_session`), `Secure` in production, 7-day expiry. Only the SHA-256 of the token
  is stored in `sessions`, so a leaked database dump cannot be replayed as cookies.
* **Route protection**: `admin/login` is public; `admin/(protected)/layout.tsx` redirects
  anonymous visitors to `/admin/login?next=<path>`. The path comes from `proxy.ts`
  (`x-admin-path`), not from a client-supplied header. `next` is accepted only if it starts
  with `/admin` and not `//` (open-redirect guard). The `login` action validates it again.
* **Authorization**: every server action calls `requireActionUser()` (or
  `requireActionAdmin()` for user management); editors can manage content, only admins
  manage users. The last administrator cannot be deleted or demoted, and nobody can change
  their own role or delete themselves.
* **Brute-force protection**: in-memory throttle per `(email, clientKey)` — 8 failed
  attempts per 15 minutes. `getClientKey()` uses `X-Forwarded-For` only when
  `TRUST_PROXY=true`; otherwise a constant key keeps the per-account limit active.
  A missing account still runs a hash comparison so timing does not reveal registered emails.
* **Session invalidation**: password change deletes every session for that user; role
  change and removal do the same. `logoutAction` deletes the session row and the cookie.

---

## 8. Security posture

| Concern | Control |
|---|---|
| Untrusted form input | Zod schema per action (`src/lib/validation/schemas.ts`), `parseOrThrow` returns field errors |
| XSS through links | `http(s)://`, `/…`, `#`, `mailto:`, `tel:` only; `javascript:` rejected on card URLs and settings |
| Open redirect after login | `next` must start with `/admin` and not `//` or `/\` |
| Uploaded files | real format detected by sharp decoding, size ≤ 12 MB, sides ≤ 12000 px, pixels capped at 80 M, re-encoded to WebP (no SVG, no HTML passthrough); media responses carry `nosniff` and `Content-Security-Policy: default-src 'none'; sandbox` |
| Path traversal | media route accepts only a UUID and an integer width; filenames are stored as metadata only |
| Secret leakage | error handling logs unexpected errors server-side and returns a generic message; `poweredByHeader` off |
| Clickjacking / sniffing | `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` on all routes |
| SQL injection | Drizzle parameterised queries throughout |
| CSRF | server actions are POST-only and Next.js verifies the `Origin`/`Host` pair against the action id |
| Cookies | `httpOnly`, `SameSite=Lax`, `Secure` in production |

Not included (out of scope for a showcase of this size): 2FA, WebAuthn, per-IP firewall,
CSP with nonces. A reverse proxy is recommended for TLS and rate limiting; see
`docs/Deployments.md`.

---

## 9. Why these choices (trade-offs)

* **Media in Postgres rather than S3/volume.** The seeded saree catalogue is 14 real
  CC-licensed photos, stored as WebP variants across the stored widths; a dump is small
  enough to keep in a single `pg_dump`. Backups are one file; deploys need one volume, not
  two. At hundreds of high-resolution uploads, moving `media_variants.bytes` to disk/S3
  would be a contained change behind the existing media route (see
  [`Production-Plan.md`](./Production-Plan.md) §10 for the threshold).
* **Server actions instead of a REST API.** The only client is the same Next.js app. It
  removes auth token handling, CORS and API versioning, and lets forms work with
  JavaScript disabled (progressive enhancement).
* **`unstable_cache` snapshot instead of per-page caching.** One tag invalidation refreshes
  every public page. Pure tree logic is cheap to run per request.
* **Single instance.** The login throttle is in memory and the Next.js cache lives on local
  disk by design. A boutique CMS does not need horizontal scaling; if it ever does, the
  cache handler and throttle are the two things to lift into Postgres or Redis.
* **Tree stored as an adjacency list.** With tens to thousands of nodes, loading all nodes
  for a tree and building the forest in memory is simpler than recursive CTEs and is fast.

---

## 10. Related documents

* [`docs/Implementation.md`](./Implementation.md) — how the code is organised, the patterns
  used, and the gotchas found while building it.
* [`docs/Deployments.md`](./Deployments.md) — local setup, Docker Compose, a cheap VPS
  deployment, backups, upgrades, and operational runbooks.
* [`docs/Production-Plan.md`](./Production-Plan.md) — the step-by-step playbook for putting
  Sri Gurukripa on **`shreegurukrupa.co.in`** (Vultr Mumbai + Cloudflare): accounts, server, DNS,
  TLS, cache rules, backups, monitoring, costs, go-live and rollback.
* [`README.md`](../README.md) — quick start and command reference.
