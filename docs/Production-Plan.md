# Production Public Deployment Plan — Sri Gurukripa Showcase

This is the plan for taking Sri Gurukripa from `localhost:3000` to a **real public domain**
(HTTPS, indexed by search engines, reachable on any device) with a small operating budget and
no ION infrastructure.

It follows **Option A — one small VPS** from [`Deployments.md`](./Deployments.md) §5, which is
the route we have chosen. `Deployments.md` is the reference for how the compose stack,
migrations, backups and the runbook work; this document is the **service choice** and the
**exact order of commands** from an empty hosting account to a live site.

> **Service chosen: [Hetzner Cloud](https://www.hetzner.com/cloud) CX22** (2 vCPU / 4 GB RAM /
> 40 GB SSD, Ubuntu 24.04 LTS, ~€4–5 / month, billed hourly, cancel any time). It is the
> cheapest reliable option that gives a full Linux VM with Docker. DigitalOcean, Hostinger or
> a Mumbai-region host (AWS Lightsail / E2E) work identically — only the "create server"
> clicks differ. A 1–2 GB RAM VM is enough; the stack's `app` container is limited to 768 MB.
>
> Throughout, replace **`YOUR_DOMAIN`** with the domain you buy (for example
> `srigurukripa.in`) and **`SERVER_IP`** with the IPv4 address Hetzner assigns.

---

## 1. What you end up with

```
                       ┌──────────────────────────────────────────────┐
  visitor / staff ──►  │  DNS: YOUR_DOMAIN (A → SERVER_IP)             │
  (HTTPS 443)          └──────────────────────┬───────────────────────┘
                                              │
                       ┌──────────────────────▼───────────────────────┐
                       │  Hetzner CX22 (Ubuntu 24.04, 2 vCPU / 4 GB)  │
                       │  ufw: 22, 80, 443 only                       │
                       │                                              │
                       │  Caddy 2 (systemd) :80/:443                  │
                       │    Let's Encrypt cert, HTTP→HTTPS redirect   │
                       │              │ reverse_proxy 127.0.0.1:3000 │
                       │  ┌───────────▼──────────────┐                │
                       │  │ app  sri-gurukripa-      │  nextcache vol │
                       │  │      showcase:latest     │                │
                       │  │ 127.0.0.1:3000 only      │                │
                       │  └───────────┬──────────────┘                │
                       │              │ docker network (private)     │
                       │  ┌───────────▼──────────────┐                │
                       │  │ db  postgres:17-alpine   │  pgdata vol    │
                       │  │ no host port             │                │
                       │  └──────────────────────────┘                │
                       │                                              │
                       │  systemd timer → pg_dump → rclone → B2/R2    │
                       │  UptimeRobot → https://YOUR_DOMAIN/api/health│
                       └──────────────────────────────────────────────┘
```

Not in the picture, deliberately: no Redis, no object storage, no CDN at launch (media is
served from Postgres with one-year immutable caching), no managed database, no Kubernetes,
no serverless functions.

---

## 2. Accounts and services to set up

Do these in order; each takes a few minutes.

| # | Service | What to get | Cost |
|---|---|---|---|
| 1 | **Domain registrar** | `YOUR_DOMAIN` from any ICANN registrar — Namecheap, Cloudflare Registrar, BigRock, GoDaddy. Pick **one** canonical host: use the apex (`YOUR_DOMAIN`) and redirect the other (`www.YOUR_DOMAIN → YOUR_DOMAIN`, already configured in the Caddyfile below). | ~₹800–1,500 / year |
| 2 | **Hetzner Cloud account** | Sign up at <https://accounts.hetzner.com/signUp>, add a payment method, verify your identity if prompted. | — |
| 3 | **DNS** | Use the registrar's nameservers, or **Cloudflare DNS** (free plan — add the domain, copy the two nameservers into the registrar). Keep the Cloudflare proxy **off** (grey cloud) at launch so Caddy's certificate challenge works. | ₹0 |
| 4 | **Off-site backup bucket** | **Backblaze B2** (first 10 GB free) or **Cloudflare R2** (10 GB free). Create a private bucket named e.g. `sri-gurukripa-backups`. | ₹0–100 / month |
| 5 | **Uptime monitor** | Free account at [UptimeRobot](https://uptimerobot.com) (or Better Stack). | ₹0 |
| 6 | **Search Console** | Free [Google Search Console](https://search.google.com/search-console) property (DNS verification). | ₹0 |

Optional, only if you later want them: transactional e-mail (Resend / Amazon SES — the app
sends none today), error tracking (Sentry), privacy-friendly analytics (Plausible / Umami).
None are required at launch.

**Indicative total: ~₹600–900 / month** (one VPS + domain amortised; everything else free).

---

## 3. Pre-flight on your machine

Before creating the server, make sure the release you are about to deploy is green.

1. **Decide the canonical origin**: `https://YOUR_DOMAIN`, no trailing slash. It is inlined
   into `NEXT_PUBLIC_SITE_URL` **at build time**.
2. **Run all checks from the project root**:
   ```powershell
   npm run check          # typecheck + lint + 114 unit tests
   npm run build          # production build (needs no database)
   ```
   Both must succeed. The production image was already verified locally (see
   [`Deployments.md`](./Deployments.md) §10) — 24/24 Playwright tests pass against the
   standalone container.
3. **Prepare the production administrator**: a unique e-mail and a strong password
   (at least 10 characters with 3 of: lowercase, uppercase, digits, symbols). Store it in a
   password manager. Never carry the local `admin@srigurukripa.test` /
   `Gurukripa!Studio2026` account to production.
4. **Content pass (local CMS at `http://localhost:3000/admin`)**: review the home page,
   contact details, address (`MG Road, Nagar`), phone, e-mail and the 14 seeded sarees. Edit
   what is placeholder. Whatever is in your local database now is **not** copied to the
   server unless you seed it there or import a dump (step 6).
5. **Image rights decision**: the 14 seeded photos are Wikimedia Commons files under CC BY /
   CC BY-SA / CC0 / public domain — credits are in `scripts/seed-images/credits.json`. If
   those photos stay on the public site, CC BY and CC BY-SA require visible attribution
   (creator, licence, source link) — add an "Image credits" page/section, or replace them
   with your own photography before launch.
6. **Note the git state**: the repository has no remote by policy. You will copy the working
   tree to the server in §6; it includes the current `Dockerfile`, `docker-compose.yml`,
   `scripts/seed-images/` and `drizzle/`.

---

## 4. Create the server and point DNS

### 4.1 Create the Hetzner server

1. Log in to <https://console.hetzner.cloud>, create a **project** (e.g. `sri-gurukripa`).
2. **Add Server**:
   * **Location**: any (e.g. Nuremberg or Falkenstein; a closer region gives lower latency).
   * **Image**: **Ubuntu 24.04 LTS**.
   * **Type**: **Shared vCPU → CX22** (2 vCPU, 4 GB RAM, 40 GB SSD).
   * **SSH keys**: add your public key **before** creating the server (create one below if
     you do not have one).
   * **Volumes / Firewall / Backups**: skip for now.
   * **Name**: `sri-gurukripa-prod`.
3. Click **Create & Buy now**. Note the server's **IPv4 address** (`SERVER_IP`).

If you do not have an SSH key yet, create one on your machine (PowerShell):

```powershell
ssh-keygen -t ed25519 -C sri-gurukripa-deploy -f "$env:USERPROFILE\.ssh\sri-gurukripa"
Get-Content "$env:USERPROFILE\.ssh\sri-gurukripa.pub"
```

Paste the printed `ssh-ed25519 …` line into Hetzner's **SSH keys** step (or add it under
**Security → SSH keys** and attach it when creating the server).

### 4.2 Optionally add Hetzner's firewall

In Hetzner console → **Firewalls → Create Firewall**, add inbound rules for **TCP 22, 80,
443** from `0.0.0.0/0` and `::/0`, then attach the firewall to the server. You will also run
`ufw` inside the server (step 5.2) — both layers are cheap and harmless.

### 4.3 Point DNS at the server

In your registrar or Cloudflare DNS, create these records (TTL 300 while setting up):

| Type | Name | Value |
|---|---|---|
| `A` | `@` (apex `YOUR_DOMAIN`) | `SERVER_IP` |
| `A` | `www` | `SERVER_IP` |

If you use Cloudflare DNS, keep both records **DNS only** (grey cloud) until TLS is working.
Verify propagation from your machine:

```powershell
Resolve-DnsName YOUR_DOMAIN -Type A
# should show SERVER_IP
```

Also set up **SPF/DMARC** records so nobody can spoof your domain even though the app sends no
e-mail:

| Type | Name | Value |
|---|---|---|
| `TXT` | `@` | `v=spf1 -all` (if you never send e-mail from this domain) |
| `TXT` | `_dmarc` | `v=DMARC1; p=reject; rua=mailto:you@example.com` |

---

## 5. Harden and prepare the server

Connect as root (Hetzner's default) and then work through the steps below.

```powershell
ssh -i "$env:USERPROFILE\.ssh\sri-gurukripa" root@SERVER_IP
```

### 5.1 Create a deploy user and lock down SSH

On the server:

```bash
adduser --disabled-password --gecos "" deploy
usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys

# Only key-based login from now on
cat > /etc/ssh/sshd_config.d/99-hardening.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
EOF
systemctl reload ssh
```

Test from your machine in a **new** terminal before closing the current session:

```powershell
ssh -i "$env:USERPROFILE\.ssh\sri-gurukripa" deploy@SERVER_IP "sudo -n true && echo OK"
```

> `sudo` will ask for the `deploy` password (the one you set with `adduser`). You can grant
> passwordless sudo later if you prefer, but typing it for admin commands is fine.

### 5.2 Firewall and automatic updates

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose

sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y unattended-upgrades fail2ban ca-certificates curl gnupg
sudo dpkg-reconfigure -plow unattended-upgrades   # choose "Yes"
```

### 5.3 Install Docker Engine + Compose plugin

Use Docker's official repository (not the distro `docker.io` package):

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker deploy
docker compose version
```

Log out and back in (or `newgrp docker`) so the `docker` group applies, then verify:
`docker ps` works **without** `sudo`.

### 5.4 Create the application directories

```bash
sudo mkdir -p /srv/sri-gurukripa/{app,backups}
sudo chown -R deploy:deploy /srv/sri-gurukripa
```

### 5.5 Install Caddy (reverse proxy + automatic TLS)

Caddy is packaged in Ubuntu 24.04:

```bash
sudo apt-get install -y caddy
caddy version
```

It starts immediately with a placeholder config; you will replace the config in §6.4.

---

## 6. Deploy the application

All remaining commands run as `deploy` on the server, except where noted.

### 6.1 Copy the project to the server

From your **local** machine's project root (`C:\P-POC\Showcase`), use `rsync` (Git Bash or
WSL) or a tar over SSH. `rsync` is simplest if available:

```bash
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .scratch \
  --exclude .git --exclude test-results --exclude playwright-report \
  --exclude .env --exclude '.env.*' --exclude '.docker-ca' \
  -e "ssh -i ~/.ssh/sri-gurukripa" \
  ./ deploy@SERVER_IP:/srv/sri-gurukripa/app/
```

On Windows without `rsync`, create an archive and copy it:

```powershell
tar --exclude=node_modules --exclude=.next --exclude=.scratch --exclude=.git `
    --exclude=test-results --exclude=playwright-report --exclude=.docker-ca `
    --exclude=.env --exclude=".env.*" -czf ..\sri-gurukripa-app.tar.gz .
scp -i "$env:USERPROFILE\.ssh\sri-gurukripa" ..\sri-gurukripa-app.tar.gz deploy@SERVER_IP:/tmp/
```

and on the server:

```bash
tar -xzf /tmp/sri-gurukripa-app.tar.gz -C /srv/sri-gurukripa/app
rm /tmp/sri-gurukripa-app.tar.gz
ls /srv/sri-gurukripa/app   # Dockerfile, docker-compose.yml, drizzle/, scripts/seed-images/, src/ ...
```

> Do **not** copy `.docker-ca/` or `.env` files. The `.docker-ca` PEM is only for npm
> installs behind a TLS-inspecting proxy; the VPS has a normal network and `npm ci` inside
> `docker build` will use the standard CA bundle.

### 6.2 Create `.env.production` on the server

```bash
cd /srv/sri-gurukripa/app
umask 077
cat > .env.production <<'EOF'
POSTGRES_USER=showcase
POSTGRES_PASSWORD=REPLACE_WITH_OPENSSL_RAND_HEX_24
POSTGRES_DB=showcase
APP_PORT=3000
NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN
DATABASE_POOL_MAX=5
TRUST_PROXY=true
ADMIN_EMAIL=owner@YOUR_DOMAIN
ADMIN_PASSWORD=REPLACE_WITH_A_UNIQUE_STRONG_PASSWORD
ADMIN_NAME=Sri Gurukripa
EOF
chmod 600 .env.production
```

Generate the database password with `openssl rand -hex 24` and edit the placeholder in the
file (`nano .env.production`). Keep a copy of the file in your password manager.

What each value means:

* `POSTGRES_PASSWORD` — long random database password; only the two containers see it.
* `NEXT_PUBLIC_SITE_URL` — the real public origin, no trailing slash; also passed as the
  Docker build arg so sitemap/robots/OG URLs are correct.
* `TRUST_PROXY=true` — Caddy is the only path in, so the login throttle trusts
  `X-Forwarded-For`.
* `ADMIN_EMAIL` / `ADMIN_PASSWORD` — created once on first start; later starts leave it alone
  (set `RESET_PASSWORD=1` to reset). This is the production administrator; the local test
  account is never created.

### 6.3 Build and start the stack

```bash
cd /srv/sri-gurukripa/app
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production ps
```

On the first start the `app` entrypoint:

1. waits for `db` to accept connections,
2. applies `0000_initial_schema.sql`, `0001_node_integrity_triggers.sql`,
   `0002_grey_deathstrike.sql`,
3. creates `ADMIN_EMAIL` (if `ADMIN_EMAIL`/`ADMIN_PASSWORD` are set),
4. starts `node server.js`.

Watch it happen and wait for both containers to report `healthy`:

```bash
docker compose --env-file .env.production logs -f app
# Ctrl+C once you see "Ready"
docker compose --env-file .env.production ps
curl -fsS http://127.0.0.1:3000/api/health
# {"ok":true,"database":"up"}
```

The app is bound to `127.0.0.1:3000` only — not reachable from the internet yet.

### 6.4 Seed the demo catalogue (optional)

If you want the 14-photo Sri Gurukripa saree catalogue on the live site:

```bash
cd /srv/sri-gurukripa/app
docker compose --env-file .env.production --profile seed run --rm seed
```

This builds the `tools` image locally on the server and loads 2 trees, 7 clusters, 14
products, 4 showcase cards and 14 photos (83 WebP variants). It needs no network (the photos
are baked into the `tools` stage) and is idempotent. Re-run with `-- --reset` only when you
intend to replace all content (users are kept).

Skip this step if you will enter your own catalogue in the CMS. If you instead want to bring
the content of your local database to production, take a dump locally
(`npm run db:…` / `pg_dump`) and restore it into the server's `db` container with
`pg_restore` (see `Deployments.md` §7).

### 6.5 Configure Caddy (HTTPS in front of the app)

Replace `/etc/caddy/Caddyfile` with:

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
# Redirect www to the apex canonical host
www.YOUR_DOMAIN {
    redir https://YOUR_DOMAIN{uri} permanent
}

YOUR_DOMAIN {
    encode zstd gzip

    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
        -Server
    }

    # The app already sets X-Frame-Options, X-Content-Type-Options,
    # Referrer-Policy and Permissions-Policy for its own responses.
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-For {remote_host}
        header_up X-Forwarded-Proto {scheme}
    }

    # Long-lived caching at the edge for immutable media variants
    @media path /media/*
    header @media Cache-Control "public, max-age=31536000, immutable"
}
EOF

sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
sudo journalctl -u caddy -n 30 --no-pager
```

Caddy obtains the Let's Encrypt certificate on the first request (make sure ports 80 and 443
are open and DNS already points at `SERVER_IP`). From your machine:

```powershell
curl -I https://YOUR_DOMAIN
# HTTP/2 200, strict-transport-security present
curl -I http://YOUR_DOMAIN
# 308 redirect to https://
curl -I https://www.YOUR_DOMAIN
# 308 redirect to https://YOUR_DOMAIN/
```

If the certificate is not issued within a minute, check `journalctl -u caddy -n 100` and
confirm DNS: `Resolve-DnsName YOUR_DOMAIN -Type A`.

> The **first** Caddy request may arrive before DNS propagates fully; if so, wait for
> propagation and run `sudo systemctl restart caddy`.

---

## 7. Make it operational (do this on day one)

### 7.1 Nightly backup to off-site storage

Create a backup script on the server:

```bash
sudo tee /usr/local/bin/sri-gurukripa-backup > /dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
APP=/srv/sri-gurukripa/app
OUT=/srv/sri-gurukripa/backups
STAMP=$(date -u +%F-%H%M)
mkdir -p "$OUT"
cd "$APP"
docker compose --env-file .env.production exec -T db \
  pg_dump -U showcase -d showcase --format=custom > "$OUT/showcase-$STAMP.dump"
# Keep local copies for 14 days
find "$OUT" -name 'showcase-*.dump' -mtime +14 -delete
# Off-site copy (requires rclone, step below)
if command -v rclone >/dev/null 2>&1; then
  rclone copy "$OUT/showcase-$STAMP.dump" "backup-remote:sri-gurukripa-backups/" --quiet
fi
EOF
sudo chmod +x /usr/local/bin/sri-gurukripa-backup
sudo mkdir -p /srv/sri-gurukripa/backups && sudo chown deploy:deploy /srv/sri-gurukripa/backups
```

Install `rclone` and connect the bucket (interactive — create an **Application Key** in
Backblaze B2 with read/write access to the bucket, or an R2 API token):

```bash
sudo apt-get install -y rclone
rclone config
# n → name: backup-remote → storage: s3 → provider: Backblaze (or Cloudflare) →
#     enter the keyID / applicationKey and endpoint → bucket: sri-gurukripa-backups
rclone lsd backup-remote:      # should list the bucket
```

Test the script once:

```bash
sudo /usr/local/bin/sri-gurukripa-backup
ls -lh /srv/sri-gurukripa/backups
rclone ls backup-remote:sri-gurukripa-backups
```

Schedule it daily at 02:30 UTC with a systemd timer:

```bash
sudo tee /etc/systemd/system/sri-gurukripa-backup.service > /dev/null <<'EOF'
[Unit]
Description=Sri Gurukripa Postgres backup
[Service]
Type=oneshot
User=deploy
ExecStart=/usr/local/bin/sri-gurukripa-backup
EOF

sudo tee /etc/systemd/system/sri-gurukripa-backup.timer > /dev/null <<'EOF'
[Unit]
Description=Daily Sri Gurukripa backup at 02:30 UTC
[Timer]
OnCalendar=*-*-* 02:30:00 UTC
Persistent=true
[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now sri-gurukripa-backup.timer
systemctl list-timers | grep sri-gurukripa
```

**Restore drill (do it once now and once a month).** A backup that has never been restored
is only a hope:

```bash
cd /srv/sri-gurukripa/app
docker compose --env-file .env.production exec -T db createdb -U showcase showcase_restore
docker compose --env-file .env.production exec -T db \
  pg_restore -U showcase -d showcase_restore --no-owner --no-privileges < /srv/sri-gurukripa/backups/showcase-YYYY-MM-DD-HHMM.dump
docker compose --env-file .env.production exec -T db \
  psql -U showcase -d showcase_restore -c "select count(*) from nodes"   # expect 21 after the seed
docker compose --env-file .env.production exec -T db dropdb -U showcase showcase_restore
```

### 7.2 Uptime monitoring

In UptimeRobot (free):

1. **Add New Monitor** → type **HTTPS**, friendly name `Sri Gurukripa health`,
   URL `https://YOUR_DOMAIN/api/health`, interval 1 minute (or 5 on the free plan),
   advanced setting: **keyword** `"ok":true` must exist.
2. Add a second monitor for `https://YOUR_DOMAIN` (keyword `Sri Gurukripa`).
3. Set the alert contact to your e-mail (and phone/Telegram if offered).
4. Confirm both show **Up**.

`/api/health` returns `503` when Postgres is unreachable, so the monitor catches a real
application outage, not just a port ping.

### 7.3 Log rotation and disk guard

Cap Docker's logs so they cannot fill the 40 GB disk — create
`/etc/docker/daemon.json`:

```bash
sudo tee /etc/docker/daemon.json > /dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
sudo systemctl restart docker
```

(Existing containers pick the new log driver up on their next recreate.) Check disk usage
weekly with `df -h`; the seeded stack uses ~35 MB of database data.

### 7.4 Search engines

1. Add `https://YOUR_DOMAIN` as a property in **Google Search Console**, verify via a DNS
   `TXT` record at your DNS provider.
2. Submit `https://YOUR_DOMAIN/sitemap.xml` under **Sitemaps**.
3. Open `https://YOUR_DOMAIN/robots.txt` and confirm the `Sitemap:` line uses the real
   domain (it does when `NEXT_PUBLIC_SITE_URL` was set before the build).

---

## 8. Go-live checklist (in order)

Work down this list and tick each box; do not skip the restore drill.

- [ ] Hetzner CX22 created with the SSH key; note `SERVER_IP`.
- [ ] DNS: `A` for apex and `www` → `SERVER_IP`; TTL 300; Cloudflare proxy off; `Resolve-DnsName` confirms.
- [ ] `deploy` user created, root password login disabled, `ufw` allows only 22/80/443,
  unattended upgrades on.
- [ ] Docker Engine + Compose plugin installed; `docker ps` works without `sudo`.
- [ ] Project copied to `/srv/sri-gurukripa/app` (no `.env`, no `.git`, no `node_modules`).
- [ ] `/srv/sri-gurukripa/app/.env.production` exists, mode `600`, with a random
  `POSTGRES_PASSWORD`, the real `NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN`, a unique
  `ADMIN_PASSWORD`, `TRUST_PROXY=true`.
- [ ] `docker compose --env-file .env.production up -d --build` → both containers `healthy`,
  entrypoint log shows 3 migrations applied and the admin created,
  `curl http://127.0.0.1:3000/api/health` → `{"ok":true,"database":"up"}`.
- [ ] `--profile seed run --rm seed` done (or your own catalogue entered).
- [ ] Caddyfile installed; `caddy validate` passes; `journalctl -u caddy` shows the
  certificate issued; `https://YOUR_DOMAIN` returns 200; HTTP → HTTPS redirect works;
  `www` → apex redirect works; HSTS header present.
- [ ] `https://YOUR_DOMAIN/admin/login` loads over HTTPS and the production admin signs in;
  the local demo admin does not exist on the server.
- [ ] Public smoke test on the live domain: home, `/silk`, `/silk/banarasi`, a product page,
  the "Visit" link from a sub-page (`/#visit`), search, listing "Load more", mobile width
  (390 px).
- [ ] `https://YOUR_DOMAIN/robots.txt` and `/sitemap.xml` show the real domain; sitemap
  submitted to Search Console.
- [ ] Backup script ran once; dump exists locally **and** in the off-site bucket; restore
  into `showcase_restore` succeeded; `showcase_restore` was dropped.
- [ ] `systemctl list-timers` shows `sri-gurukripa-backup.timer` next run at 02:30 UTC.
- [ ] UptimeRobot shows both monitors green; one test alert received.
- [ ] Image-credits decision recorded (CC BY / BY-SA attribution shown, or photos replaced).
- [ ] Contact details, address (`MG Road, Nagar`), phone, e-mail and prices reviewed in CMS.
- [ ] `.env.production` copied to the password manager.

---

## 9. Updating the live site later

```bash
# 0. On your machine: make sure checks pass and copy the new release up (step 6.1).

# 1. On the server: take a pre-deploy backup and tag the current image
cd /srv/sri-gurukripa/app
sudo /usr/local/bin/sri-gurukripa-backup
docker tag sri-gurukripa-showcase:latest sri-gurukripa-showcase:$(date -u +%F)

# 2. Rebuild and recreate (a few seconds of downtime)
docker compose --env-file .env.production up -d --build

# 3. Verify
docker compose --env-file .env.production ps
docker compose --env-file .env.production logs --tail 40 app
curl -fsS http://127.0.0.1:3000/api/health
curl -I https://YOUR_DOMAIN
```

* Schema changes in `drizzle/` are applied automatically on container start; a failed
  migration is printed with its filename and aborts the start.
* Changing `YOUR_DOMAIN` / `NEXT_PUBLIC_SITE_URL` requires the `--build` (it is inlined at
  build time).
* Keep the last three release tags.

### Rollback

```bash
# Restore the previous image and restart (no schema change):
cd /srv/sri-gurukripa/app
docker tag sri-gurukripa-showcase:2026-12-22 sri-gurukripa-showcase:latest
docker compose --env-file .env.production up -d --no-build

# If the release changed the schema, restore the pre-deploy dump first (Deployments.md §7)
docker compose --env-file .env.production stop app
docker compose --env-file .env.production exec -T db \
  pg_restore -U showcase -d showcase --clean --if-exists --no-owner --no-privileges \
  < /srv/sri-gurukripa/backups/showcase-2026-12-22-HHMM.dump
docker compose --env-file .env.production start app
```

### Incident quick reference

| Symptom | First check | Action |
|---|---|---|
| Site down / 502 from Caddy | `docker compose ps`, `curl http://127.0.0.1:3000/api/health` | `docker compose logs app`; restart with `docker compose up -d` |
| `/api/health` 503 | `docker compose logs db` | restart `db`; check disk (`df -h`) |
| Certificate error | `journalctl -u caddy -n 100`; DNS still points at `SERVER_IP`; port 80 open | `systemctl restart caddy` |
| Everyone throttled on sign-in | `TRUST_PROXY` / Caddy forwarded headers | confirm `header_up X-Forwarded-For {remote_host}` is in the Caddyfile |
| Disk full | `docker system df`, `/srv/sri-gurukripa/backups` | prune old images/dumps, `docker system prune` |
| Lost server | backups in B2/R2 + `.env.production` in the password manager | new CX22, redo §5–§6, restore the latest dump, re-point DNS |

---

## 10. Cost summary

| Item | One-time | Monthly (indicative) |
|---|---|---|
| Domain (`.in` / `.com`) | — | ~₹70–130 |
| Hetzner CX22 (2 vCPU / 4 GB / 40 GB) | — | ~₹400–500 (€4–5) |
| TLS (Let's Encrypt via Caddy) | ₹0 | ₹0 |
| DNS (registrar or Cloudflare free) | ₹0 | ₹0 |
| Off-site backups (Backblaze B2 / R2 free tier) | ₹0 | ₹0–100 |
| UptimeRobot (free plan) | ₹0 | ₹0 |
| Transactional e-mail (only if added later) | ₹0 | ₹0–700 |
| **Total** | — | **~₹500–1,400 / month** |

No CDN, object storage, managed database or paid platform is required at launch. When the
media table passes ~1–2 GB (roughly 200–300 photos), revisit object storage / CDN as
described in `Deployments.md` §6.4.

---

## 11. What is already true in the code for this plan

- `output: "standalone"`, multi-stage `Dockerfile`, `read_only` app container with a
  persistent `nextcache` volume, `127.0.0.1` port binding, healthcheck on `/api/health`.
- Migrations + admin bootstrap run automatically and idempotently on container start; a
  failed migration aborts the start with its filename in the logs.
- `NEXT_PUBLIC_SITE_URL` is the single place that decides the public origin (build arg).
- All public media URLs are immutable and cacheable for a year; listing cards and home
  cards request small variants, the product gallery is the only large-image request.
- Listing is incremental (`PagedListing` + `/api/listing`), so a large collection does not
  block first paint; the first page is server-rendered for SEO and no-JS.
- `HashLink` makes "Visit" a normal document navigation across pages; no RSC round trip.
- Security headers, login throttle (with `TRUST_PROXY`), scrypt passwords, hashed session
  tokens and `Secure` cookies are already in place; no code change is needed for the VPS
  setup above.
- `scripts/seed.ts` is idempotent and feeds real photos through the real media pipeline; the
  compose `seed` profile bundles `scripts/seed-images/` so no network is needed on the
  server.
- The production container build, compose stack, seed, restart idempotency, backup/restore
  and all 24 Playwright tests were verified on 2026-12-23 — see `Deployments.md` §10.

**Known gaps to close before or shortly after launch:** image attribution (if CC BY / BY-SA
photos stay), a final content/contact review in the CMS, optional error tracking and
analytics, and the first restore drill on the live server. These are operational steps, not
app changes.
