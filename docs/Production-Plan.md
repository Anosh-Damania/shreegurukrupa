# Production Public Deployment Plan — Sri Gurukripa Showcase

This is the plan for taking Sri Gurukripa from `localhost:3000` to a **real public domain**
(HTTPS, indexed by search engines, reachable on any device) with a small operating budget and
no ION infrastructure.

It follows **Option A — one small VPS** from [`Deployments.md`](./Deployments.md) §5, which is
the route we have chosen. `Deployments.md` is the reference for how the compose stack,
migrations, backups and the runbook work; this document is the **service choice** and the
**exact order of commands** from an empty hosting account to a live site.

> **Decision (December 2026): origin [Vultr Cloud Compute](https://www.vultr.com/products/cloud-compute/) —
> Regular 1 vCPU / 1 GB RAM / 25 GB SSD / 1 TB transfer in Mumbai (or Delhi NCR / Bangalore),
> $5 / month — behind the free [Cloudflare](https://www.cloudflare.com/application-services/products/cdn/)
> CDN / DNS proxy.** Vultr is an established independent cloud provider (founded 2014, 34
> data-centre regions, KVM virtualisation, full root, Ubuntu 24.04 LTS), billed hourly with a
> $5 monthly cap, the same price on renewal and no term. Cloudflare terminates visitor TLS
> at its Indian edge locations, serves cached `/_next/static/*` files and `/media/*` images
> from there, and forwards everything else over HTTPS (Full strict) to Caddy on the Vultr
> server. The Cloudflare setup and cache rules are step-by-step in §6.6.
>
> **Hetzner EU / Singapore with the same CDN was evaluated and rejected** (§2.1). The
> "cheaper RAM abroad" premise does not hold in December 2026: Hetzner's cheap 4 GB plan
> (CX23, €5.99) is marked *not available* most days, and its in-stock 2 GB plan costs
> €9.99–€15.99 (Helsinki / Singapore) — more than Vultr's 1 GB plan, not less. More
> importantly, a CDN **will not edge-cache the HTML of this app by default**: every public
> page is `force-dynamic` and Next.js sends `private, no-cache, no-store, max-age=0,
> must-revalidate`. So an origin in Europe or Singapore would add 50–170 ms to every page
> view, search and CMS save for Indian visitors, to save RAM this stack does not need (app
> container capped at 768 MB, Postgres ~60–100 MB, plus a 2 GB swapfile in §5.2). A
> **local origin + edge cache for static and media** is both faster and no more expensive.
>
> If RAM ever becomes tight, the Vultr **2 GB plan is $10 / month** in the same region —
> about the same money as Hetzner's 2 GB in Helsinki (€9.99), with a fraction of the
> latency. Any comparable India-region VPS works identically — only the "create server"
> clicks differ.
>
> **Domain: `shreegurukrupa.co.in`** (already registered). The apex `https://shreegurukrupa.co.in`
> is the canonical host and `https://www.shreegurukrupa.co.in` permanently redirects to it in the
> Caddyfile (§6.5). Throughout this plan replace **`SERVER_IP`** with the IPv4 address Vultr
> assigns.

---

## 1. What you end up with

```
  visitor / staff
   (HTTPS 443)
        │
┌───────▼─────────────────────────────────────────────┐
│  Cloudflare CDN + DNS (free plan, proxied/orange)   │
│   TLS to visitor • Indian PoPs                      │
│   cache HIT: /_next/static/*, /media/*  (1 year)    │
│   cache MISS: everything else -> origin over HTTPS  │
└───────┬─────────────────────────────────────────────┘
        │ HTTPS (Full strict), Cloudflare IPs only
┌───────▼─────────────────────────────────────────────┐
│  Vultr Mumbai (Ubuntu 24.04, 1 vCPU / 1 GB)         │
│  ufw: 22, 80, 443 only                              │
│                                                      │
│  Caddy 2 (systemd) :80/:443                         │
│    Let's Encrypt cert, HTTP→HTTPS, real client IP   │
│              │ reverse_proxy 127.0.0.1:3000         │
│  ┌───────────▼──────────────┐                        │
│  │ app  sri-gurukripa-      │  nextcache vol         │
│  │      showcase:latest     │                        │
│  │ 127.0.0.1:3000 only      │                        │
│  └───────────┬──────────────┘                        │
│              │ docker network (private)             │
│  ┌───────────▼──────────────┐                        │
│  │ db  postgres:17-alpine   │  pgdata vol            │
│  │ no host port             │                        │
│  └──────────────────────────┘                        │
│                                                      │
│  systemd timer → pg_dump → rclone → B2/R2            │
│  UptimeRobot → /api/health (shreegurukrupa.co.in)    │
└──────────────────────────────────────────────────────┘
```

Not in the picture, deliberately: no Redis, no object storage (media lives in Postgres and
is cached at Cloudflare's edge), no managed database, no Kubernetes, no serverless
functions. Cloudflare's free plan is the only CDN.

---

## 2. Accounts and services to set up

Do these in order; each takes a few minutes.

| # | Service | What to get | Cost |
|---|---|---|---|
| 1 | **Domain registrar** | **`shreegurukrupa.co.in` — already registered.** Keep the registrar login safe and make sure you can change its nameservers. Pick **one** canonical host: the apex (`shreegurukrupa.co.in`), with `www.shreegurukrupa.co.in → shreegurukrupa.co.in` redirected in the Caddyfile below. | already owned (renewal only, ~₹500–900 / year) |
| 2 | **Vultr account** | Sign up at <https://www.vultr.com/> (email + card/PayPal; add billing credit). You will deploy a **Cloud Compute → Regular → 1 vCPU / 1 GB** instance in **Mumbai** with Ubuntu 24.04 LTS and your SSH key in §4.1. | $5 / month (~₹465 + 18% GST) |
| 3 | **Cloudflare account** | Free plan at <https://dash.cloudflare.com/sign-up>. Add `shreegurukrupa.co.in` as a site, copy the two Cloudflare nameservers into the registrar (replacing the registrar's), and create the `A` records in §4.3. They start **DNS only (grey cloud)** so Caddy can obtain its certificate, then in §6.6 you switch them to **Proxied (orange)** — the CDN and edge cache. | ₹0 |
| 4 | **Off-site backup bucket** | **Backblaze B2** (first 10 GB free) or **Cloudflare R2** (10 GB free). Create a private bucket named e.g. `sri-gurukripa-backups`. | ₹0–100 / month |
| 5 | **Uptime monitor** | Free account at [UptimeRobot](https://uptimerobot.com) (or Better Stack). | ₹0 |
| 6 | **Search Console** | Free [Google Search Console](https://search.google.com/search-console) property (DNS verification). | ₹0 |

Optional, only if you later want them: transactional e-mail (Resend / Amazon SES — the app
sends none today), error tracking (Sentry), privacy-friendly analytics (Plausible / Umami).
None are required at launch.

**Indicative total: ~₹550–700 / month** (≈₹550 Vultr incl. 18% GST + the domain's renewal cost
amortised; the domain itself is already owned. Cloudflare, TLS, backups within the free tier
and monitoring are free).

### 2.1 Origin + CDN: Vultr Mumbai (chosen) vs Hetzner EU / Singapore

Checked 24 December 2026. Two requirements shape the choice:

1. **Trusted provider, India data centre, full Linux VM (root + Docker), hourly/monthly
   billing, no long-term lock-in.** Small unknown hosts offering ₹299 VPS (PingRack,
   VyomCloud, Host IT Smart, etc.) are excluded — no track record.
2. **A CDN in front for static assets and images** — free Cloudflare in every case.

#### India-origin VPS (chosen family)

| Provider (established) | India location | Entry plan | Price / month (USD before 18% GST) | Notes |
|---|---|---|---|---|
| **Vultr** (chosen) | Mumbai, Delhi NCR, Bangalore | Regular — 1 vCPU / 1 GB / 25 GB SSD / 1 TB | **$5.00** | Hourly billing, $5/month cap, same renewal price, no term, KVM, full root; 2 GB is $10 |
| DigitalOcean | Bangalore (BLR1) | Basic — 1 vCPU / 1 GiB / 25 GiB SSD / 1 TB | $6.00 | Per-second billing, $6 monthly cap; mature platform |
| Linode (Akamai) | Mumbai, Chennai | Nanode 1 GB — 1 vCPU / 1 GB / 25 GB SSD / 1 TB | $5.00 | Comparable to Vultr |
| AWS Lightsail | Mumbai | General purpose — 2 vCPU / 1 GB / 40 GB SSD / 1 TB | $7.00 | Amazon-operated; simplest AWS product for a single VM |
| OVHcloud | Mumbai | VPS-1 — 2 vCPU / 4 GB / 40 GB NVMe | $5.50 | Great specs, but often **sold out** in Mumbai |

#### Hetzner EU / Singapore (evaluated for "cheaper RAM" + CDN)

Hetzner's regular line only (the cheap **Cost-Optimized CX23** at €5.99 for 4 GB is excluded
because Hetzner marked the whole line **"not available"** on 5 and 22 December 2026, with
short restocks that sell out within the hour; it is EU-only and cannot be planned around).
Prices include IPv4, exclude 19% EU VAT, and are per month (hourly capped).

| Hetzner plan | Spec | Helsinki EU | Germany EU | Singapore | Traffic included | Traffic overage |
|---|---|---|---|---|---|---|
| CPX02 | 1 vCPU / 1 GB / 20 GB NVMe | €5.49 | €6.49 | €7.99 | 20 TB EU · 0.5 TB SG | €1 / TB EU · **€7.40 / TB SG** |
| **CPX12** | **1 vCPU / 2 GB / 40 GB NVMe** | **€9.99** | €11.99 | €15.99 | 20 TB EU · 0.5 TB SG | €1 / TB EU · €7.40 / TB SG |
| CPX22 | 2 vCPU / 4 GB / 80 GB NVMe | €16.99 | €19.99 | €26.99 | 20 TB EU · 1 TB SG | €1 / TB EU · €7.40 / TB SG |

#### Why the local origin + CDN wins

| Factor | **Vultr Mumbai $5 + Cloudflare (chosen)** | Hetzner CPX12 €9.99 (Helsinki) / €15.99 (Singapore) + Cloudflare |
|---|---|---|
| Price | $5 (~₹465) | €9.99 (~₹990) Helsinki · €15.99 (~₹1,585) Singapore — **2–3.4× more** |
| RAM | 1 GB + 2 GB swap — app capped at 768 MB, Postgres ~60–100 MB, idle < 400 MB | 2 GB — more headroom than needed for this stack |
| India round-trip latency | ~16–35 ms (probes in country; Mumbai is where the VPS and DB live) | ~150–170 ms Finland · ~150 ms Singapore; an Indian visitor's first byte waits for it |
| HTML on a CDN | Not edge-cached: public pages are `force-dynamic` → `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` (Next.js `getCacheControlHeader`). A Cloudflare Cache Rule *could* override it, but this plan deliberately does not — HTML stays fresh after every CMS save | Same — the CDN cannot hide the origin for HTML unless you override the headers and accept stale pages until the CMS edit purges the cache |
| Static + media on a CDN | `/_next/static/*` (content-hashed) and `/media/<id>/w/<width>` (`Cache-Control: public, max-age=31536000, immutable`) are cached at Cloudflare's Indian PoPs, so repeat visitors are served without touching the VPS | Same benefit, but every HTML page view still pays the Europe/Singapore round trip |
| Traffic allowance | 1 TB included | 20 TB EU (0.5 TB Singapore — an image-heavy launch with 100k views can exceed it at €7.40/TB) |
| Billing in INR | Card/PayPal in USD + 18% GST | EUR/USD + 19% EU VAT / GST — only sensible if you need the extra RAM |

**Conclusion:** Hetzner's premise — cheaper RAM offshore plus a CDN — does not pay off on
this app. Its in-stock 2 GB plan is already more expensive than Vultr Mumbai's 1 GB, which
is sufficient (see the sizing note just below); and because the CDN cannot cache dynamic
HTML, the offshore origin slows down every page view, search and CMS save for the actual
audience. If you ever need more RAM, the Vultr 2 GB plan is $10 in Mumbai; if you need a
bigger traffic allowance, Cloudflare's edge already absorbs it.

> **About the 1 GB RAM plan.** The compose file caps the `app` container at 768 MB and defaults
> `DATABASE_POOL_MAX` to 5; Postgres on a showcase this size uses ~60–100 MB. 1 GB is
> sufficient for launch. If memory pressure shows in `docker stats` (or you add many large
> photos), resize to the 2 GB plan ($10) from the Vultr console in a couple of clicks — no
> rebuild needed. A 2 GB swapfile is added in §5.2 regardless, so a `docker build` or a
> `pg_dump` never hits the OOM killer on the 1 GB plan.

> **Alternatives that work identically:** DigitalOcean Bangalore ($6), Linode Mumbai ($5) and
> Lightsail Mumbai ($7). Only §4.1 changes; everything from §5 onwards is the same. GST at 18%
> is added on top of USD prices for an Indian billing address.

---

## 3. Pre-flight on your machine

Before creating the server, make sure the release you are about to deploy is green.

1. **Decide the canonical origin**: `https://shreegurukrupa.co.in`, no trailing slash. It is inlined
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
6. **Note the git state**: the repository of record is now
   [`C:\Builds\shreegurukrupa`](https://github.com/Anosh-Damania/shreegurukrupa) (the GitHub
   remote is for storage only — nothing in this plan pushes or pulls from it). You copy the
   working tree to the server in §6.1; it includes the current `Dockerfile`,
   `docker-compose.yml`, `scripts/seed-images/` and `drizzle/`.

---

## 4. Create the server and point DNS

### 4.1 Create the Vultr server

First create an SSH key on your machine (PowerShell) if you do not already have one — Vultr
asks for it **before** deployment:

```powershell
ssh-keygen -t ed25519 -C sri-gurukripa-deploy -f "$env:USERPROFILE\.ssh\sri-gurukripa"
Get-Content "$env:USERPROFILE\.ssh\sri-gurukripa.pub"
```

1. Sign in at <https://my.vultr.com>.
2. **Account → SSH Keys → Add SSH Key**: paste the printed `ssh-ed25519 …` line, name it
   `sri-gurukripa-deploy`, click **Add SSH Key**.
3. **Products → Deploy → Cloud Compute → Regular**:
   * **CPU & Storage Technology**: **Regular Performance** (Intel, regular SSD — the $5 tier).
     *Do not* pick High Frequency or High Performance unless you want the $6 NVMe tier.
   * **Server Location**: **Mumbai** (also listed: Delhi NCR, Bangalore — pick the one closest
     to your visitors; all have the same price).
   * **Server Image**: **Ubuntu 24.04 LTS x64** (plain OS, not an app image).
   * **Server Size**: **1 vCPU / 1 GB RAM / 25 GB SSD / 1 TB transfer — $5 / month**.
   * **SSH Keys**: tick `sri-gurukripa-deploy`.
   * **Auto Backups / IPv6 / DDOS / Additional Features**: leave off for now.
   * **Server Hostname & Label**: `sri-gurukripa-prod`.
   * **Billing Type**: **Hourly** (capped at $5/month; cancel any time).
4. Click **Deploy Now**. It becomes **Running** within ~60 seconds. The server's **IPv4
   address** (`SERVER_IP`) is shown at the top of the instance page and in the welcome e-mail.

Because the SSH key was added at deploy time, `root` login is **key-only from the start** —
there is no password to hand out. Test from your machine:

```powershell
ssh -i "$env:USERPROFILE\.ssh\sri-gurukripa" root@SERVER_IP "hostname && echo OK"
```

> Some Vultr accounts created without a key may receive a root password by e-mail; in that
> case SSH in with the password, add the public key to `/root/.ssh/authorized_keys`
> (step 5.0 below), and continue with the key login.

### 4.2 Vultr firewall

Vultr provides a free **Cloud Firewall** — optional because you also run `ufw` in step 5.2.
Either attach **Products → Network → Firewalls → Add Firewall** with inbound rules allowing
**TCP 22, 80, 443** from `0.0.0.0/0` (and `::/0`) to the instance, or rely on `ufw` alone.
Ports **80 and 443 must stay open to Cloudflare** — they are how the CDN reaches Caddy. Do
not restrict them to your own IP. (Optional hardening: after go-live, restrict 80/443 to
Cloudflare's published ranges from <https://www.cloudflare.com/ips-v4> and `/ips-v6`, which
rarely change; keep port 22 open for your own IP only.) Vultr's platform-level DDoS
protection is automatic and needs no configuration.

### 4.3 Point DNS at the server (Cloudflare)

You created the free Cloudflare account in §2. In the Cloudflare dashboard for `shreegurukrupa.co.in`
(the registrar's nameservers must point to the two Cloudflare nameservers), create these
records under **DNS → Records** (TTL Auto):

| Type | Name | Content | Proxy status |
|---|---|---|---|
| `A` | `@` (apex `shreegurukrupa.co.in`) | `SERVER_IP` | **DNS only (grey cloud)** for now |
| `A` | `www` | `SERVER_IP` | **DNS only (grey cloud)** for now |

Keep both **grey cloud** until the certificate exists — Caddy has to complete its
Let's Encrypt challenge before Cloudflare can proxy HTTPS (step 6.5). In §6.6 you switch both
to **Proxied (orange cloud)** and set SSL/TLS to **Full (strict)**.

Verify propagation from your machine (it will show Cloudflare's IPs once you switch to
proxied, `SERVER_IP` while grey):

```powershell
Resolve-DnsName shreegurukrupa.co.in -Type A
```

Also set up **SPF/DMARC** records so nobody can spoof your domain even though the app sends no
e-mail (in Cloudflare DNS, leave them DNS only):

| Type | Name | Value |
|---|---|---|
| `TXT` | `@` | `v=spf1 -all` (if you never send e-mail from this domain) |
| `TXT` | `_dmarc` | `v=DMARC1; p=reject; rua=mailto:you@example.com` |

---

## 5. Harden and prepare the server

### 5.0 First login

The SSH key added at deploy time lets you log in as `root` directly:

```powershell
ssh -i "$env:USERPROFILE\.ssh\sri-gurukripa" root@SERVER_IP
```

If your account was created without a key, SSH in with the root password from the Vultr
e-mail and install the key first:

```bash
mkdir -p /root/.ssh && chmod 700 /root/.ssh
echo 'ssh-ed25519 AAAA...PASTE_THE_PUBLIC_KEY_LINE_HERE... sri-gurukripa-deploy' >> /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
```

Then close the session and reconnect with the `ssh -i …` command above before continuing.

All of §5.1 onwards is run on the server as `root` unless a command says `sudo` or `deploy`.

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

# 2 GB swapfile — headroom on the 1 GB RAM plan during image builds and backups
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
swapon --show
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

Install Caddy from its **official repository**, not Ubuntu's `universe` package: Ubuntu 24.04
ships Caddy **2.6.2** (2022), which lacks `trusted_proxies` and `client_ip_headers` — both are
needed behind Cloudflare in §6.5. The official repo installs Caddy 2.11.x.

```bash
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update
sudo apt-get install -y caddy
caddy version      # expect v2.11.x or newer
```

It starts immediately with a placeholder config; you will replace the config in §6.5.

---

## 6. Deploy the application

All remaining commands run as `deploy` on the server, except where noted.

### 6.1 Copy the project to the server

From your **local** machine's project root (the `shreegurukrupa` repo — `C:\Builds\shreegurukrupa`,
formerly `C:\P-POC\Showcase`), use `rsync` (Git Bash or WSL) or a tar over SSH. `rsync` is
simplest if available:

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
NEXT_PUBLIC_SITE_URL=https://shreegurukrupa.co.in
DATABASE_POOL_MAX=5
TRUST_PROXY=true
ADMIN_EMAIL=owner@shreegurukrupa.co.in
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

While DNS is still **grey cloud** (step 4.3), Caddy obtains a Let's Encrypt certificate directly.
Then from §6.6 Cloudflare proxies in front of it and terminates visitor TLS at its edge; Caddy
still validates with Let's Encrypt (HTTP-01 passes through the proxy) and serves valid HTTPS
to Cloudflare under **Full (strict)**.

Cloudflare appends to any `X-Forwarded-For` a visitor sends, so the left-most entry can be
forged. Do **not** trust it directly. Caddy ≥ 2.7 verifies the connecting peer is inside
Cloudflare's published ranges and then reads **`CF-Connecting-IP`**, which only Cloudflare sets.
Replace `/etc/caddy/Caddyfile` with:

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
# Trust Cloudflare's edge as the proxy: verify the TCP peer is in a Cloudflare range,
# then read the real visitor IP from CF-Connecting-IP (not the spoofable X-Forwarded-For).
# Ranges: https://www.cloudflare.com/ips-v4 and /ips-v6 (15 IPv4 + 7 IPv6, last changed 2023).
# NOTE: Caddyfile has no line continuation — the trusted_proxies directive must be ONE line.
{
    servers {
        trusted_proxies static 173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22 2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32
        client_ip_headers CF-Connecting-IP
        trusted_proxies_strict
    }
}

# Redirect www to the apex canonical host
www.shreegurukrupa.co.in {
    redir https://shreegurukrupa.co.in{uri} permanent
}

shreegurukrupa.co.in {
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
        header_up X-Forwarded-For {client_ip}
        header_up X-Forwarded-Proto {scheme}
    }
}
EOF

sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
sudo journalctl -u caddy -n 30 --no-pager
```

Notes on this Caddyfile:

* `trusted_proxies` + `client_ip_headers CF-Connecting-IP` make `{client_ip}` the real
  visitor IP whenever the request came through Cloudflare. A direct request from anywhere else
  falls back to its TCP address, so a forged `CF-Connecting-IP: 1.2.3.4` header is ignored.
  The login throttle (`TRUST_PROXY=true` + `getClientKey()` reads the first
  `X-Forwarded-For` hop) therefore throttles the real attacker, not Cloudflare's edge IP.
* `header_up X-Forwarded-For {client_ip}` overwrites the upstream header with the verified
  IP, so the app never sees a forged value.
* No `Cache-Control` override is needed here for media: the app already sends
  `public, max-age=31536000, immutable` on `/media/*` and Next.js serves `/_next/static/*`
  with one-year immutable caching. Cloudflare's rules in §6.6 cache both at the edge.
  HTML is intentionally **not** cached (it is `private, no-store` from Next.js — see §2.1).
* `caddy validate` must pass before reload. With Caddy 2.6.2 from Ubuntu's repo,
  `trusted_proxies`/`client_ip_headers` would fail validation — that is why §5.5 installs from
  the official repo.

Caddy obtains the Let's Encrypt certificate on the first request (make sure ports 80 and 443
are open, **DNS is still grey cloud**, and the A records already point at `SERVER_IP`).
From your machine:

```powershell
curl -I https://shreegurukrupa.co.in
# HTTP/2 200, strict-transport-security present
curl -I http://shreegurukrupa.co.in
# 308 redirect to https://
curl -I https://www.shreegurukrupa.co.in
# 308 redirect to https://shreegurukrupa.co.in/
```

If the certificate is not issued within a minute, check `journalctl -u caddy -n 100` and
confirm DNS: `Resolve-DnsName shreegurukrupa.co.in -Type A` should return `SERVER_IP`.

> The **first** Caddy request may arrive before DNS propagates fully; if so, wait for
> propagation and run `sudo systemctl restart caddy`.

### 6.6 Put Cloudflare in front (CDN + edge cache)

This is the CDN layer. Do it **after** §6.5 has a valid certificate.

**a) Turn on the proxy.** In the Cloudflare dashboard → **DNS → Records**, edit both `A`
records (`@` and `www`) and flip **Proxy status** to **Proxied** (orange cloud). Then
**SSL/TLS → Overview**: choose **Full (strict)**. On **SSL/TLS → Edge Certificates**, turn on
**Automatic HTTPS Rewrites** and **HSTS** (max-age 6 months, include subdomains, no preload),
but leave **Always Use HTTPS OFF** — Cloudflare's Always Use HTTPS also redirects
`/.well-known/acme-challenge/*`, which can break Caddy's automatic renewal. Caddy already
redirects every plain-HTTP request to HTTPS itself and exempts the ACME challenge path, so
visitors are still forced to HTTPS. Confirm:

```powershell
Resolve-DnsName shreegurukrupa.co.in -Type A   # now returns Cloudflare IPs, not SERVER_IP
curl.exe -sI https://shreegurukrupa.co.in | Select-String "server|cf-cache-status|cf-ray|strict-transport"
# server: cloudflare, cf-cache-status: DYNAMIC (HTML is not cached), cf-ray present
curl.exe -sI http://shreegurukrupa.co.in | Select-String "HTTP/|location"
# 308 -> https://shreegurukrupa.co.in/ (redirect inserted by Caddy, passed through Cloudflare)
```

With Full (strict), Cloudflare validates Caddy's Let's Encrypt certificate on every origin
request. Caddy renews over HTTP-01 through Cloudflare port 80 — Caddy tries TLS-ALPN first,
sees it fail behind the proxy, and learns to prefer HTTP-01; no Cloudflare origin certificate
is needed. If a renewal ever fails, check `journalctl -u caddy -n 100` and confirm
`http://shreegurukrupa.co.in/.well-known/acme-challenge/test` reaches Caddy (404 from Caddy, not a
Cloudflare redirect).

**b) Cache static assets at the edge.** Create a cache rule for Next.js's content-hashed
build files and one for the immutable media variants. In **Caching → Cache Rules → Create
rule**:

| Rule name | When incoming requests match (custom filter expression) | Then |
|---|---|---|
| `next-static-immutable` | `(starts_with(http.request.uri.path, "/_next/static/"))` | Cache eligibility: **Eligible for cache** · Edge TTL: **Use cache-control header if present, use default Cloudflare caching behavior if not** · Browser TTL: Respect origin |
| `media-immutable` | `(starts_with(http.request.uri.path, "/media/"))` | Cache eligibility: **Eligible for cache** · Edge TTL: **Use cache-control header if present, use default Cloudflare caching behavior if not** · Browser TTL: Respect origin |

Why this matters: `/_next/static/*` filenames include a content hash (a deploy that changes
code produces new filenames, so the old cache entries are harmless) and `/media/<uuid>/w/<n>`
paths have no file extension — Cloudflare's default cache rules would *not* cache them, so
the explicit rule is required. The app already sends `Cache-Control: public,
max-age=31536000, immutable` for media; for `/_next/static/*`, Next.js sends `public,
max-age=31536000, immutable` in production. Because Edge TTL respects the origin header,
these are served `cf-cache-status: HIT` from the nearest Cloudflare PoP (Mumbai, Delhi,
Chennai, Bangalore, Hyderabad, …) for a year and never touch the Vultr origin on a cache hit.

Do **not** add a rule that caches HTML. Public pages send `Cache-Control: private, no-cache,
no-store, max-age=0, must-revalidate` because Next.js renders them `force-dynamic` (cached
database snapshot via `unstable_cache`, revalidated on every CMS save); `/admin/*` and
`/api/*` must never be cached either. Cloudflare automatically bypasses the cookie-bearing
admin paths and non-GET requests; the two rules above are the only cache rules you need.

**c) Verify the cache is actually working.**

```powershell
# Grab a real hashed asset URL from the home page HTML, then request it twice
$html  = (Invoke-WebRequest https://shreegurukrupa.co.in -UseBasicParsing).Content
$asset = [regex]::Match($html, '/_next/static/[^"]+\.(css|js)').Value
curl.exe -sI "https://shreegurukrupa.co.in$asset" | Select-String "cache-control|cf-cache-status|age"
# first request: MISS; run it again: HIT, cf-cache-status: HIT, age present
curl.exe -sI "https://shreegurukrupa.co.in/media/<uuid>/w/640" | Select-String "cache-control|cf-cache-status|age"
# public, max-age=31536000, immutable and cf-cache-status: HIT after the first request
curl.exe -sI https://shreegurukrupa.co.in/silk | Select-String "cache-control|cf-cache-status"
# cf-cache-status: DYNAMIC — HTML deliberately bypasses the CDN
```

**d) Optional Cloudflare settings worth switching on (all free):** **Network → WebSockets** on
(default), **Speed → Optimization → Brotli** on, **Caching → Tiered Cache** on (topology
smart), **Security → Bot Fight Mode** off unless you see abuse (it can challenge Googlebot),
**Security → WAF → Custom rules** later if needed. **Scrape Shield → Email Address
Obfuscation** is harmless for this site. Do not enable **Rocket Loader** or auto-minify —
Next.js ships its own hashed, optimised CSS/JS.

**e) Maintain the trusted IP list.** Cloudflare's ranges (in the Caddyfile from §6.5) last
changed in 2023 and change rarely. Once a quarter, compare `https://www.cloudflare.com/ips-v4`
and `/ips-v6` with the Caddyfile; if a range was added or removed, edit the list, run
`sudo caddy validate --config /etc/caddy/Caddyfile` and `sudo systemctl reload caddy`.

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
   URL `https://shreegurukrupa.co.in/api/health`, interval 1 minute (or 5 on the free plan),
   advanced setting: **keyword** `"ok":true` must exist.
2. Add a second monitor for `https://shreegurukrupa.co.in` (keyword `Sri Gurukripa`).
3. Set the alert contact to your e-mail (and phone/Telegram if offered).
4. Confirm both show **Up**.

`/api/health` returns `503` when Postgres is unreachable, so the monitor catches a real
application outage, not just a port ping.

### 7.3 Log rotation and disk guard

Cap Docker's logs so they cannot fill the 25 GB disk — create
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

1. Add `https://shreegurukrupa.co.in` as a property in **Google Search Console**, verify via a DNS
   `TXT` record at your DNS provider.
2. Submit `https://shreegurukrupa.co.in/sitemap.xml` under **Sitemaps**.
3. Open `https://shreegurukrupa.co.in/robots.txt` and confirm the `Sitemap:` line uses the real
   domain (it does when `NEXT_PUBLIC_SITE_URL` was set before the build).

---

## 8. Go-live checklist (in order)

Work down this list and tick each box; do not skip the restore drill.

- [ ] Vultr Cloud Compute Regular 1 GB created in Mumbai (Ubuntu 24.04 LTS, hourly billing, SSH key `sri-gurukripa-deploy` attached); `SERVER_IP` noted; `ssh -i … root@SERVER_IP` prints `OK`.
- [ ] Cloudflare account created; domain active on Cloudflare nameservers; DNS `A` for apex and `www` → `SERVER_IP` (grey cloud at first); `Resolve-DnsName` confirms.
- [ ] `deploy` user created, root password login disabled, `ufw` allows only 22/80/443,
  unattended upgrades on.
- [ ] Docker Engine + Compose plugin installed; `docker ps` works without `sudo`.
- [ ] Project copied to `/srv/sri-gurukripa/app` (no `.env`, no `.git`, no `node_modules`).
- [ ] `/srv/sri-gurukripa/app/.env.production` exists, mode `600`, with a random
  `POSTGRES_PASSWORD`, the real `NEXT_PUBLIC_SITE_URL=https://shreegurukrupa.co.in`, a unique
  `ADMIN_PASSWORD`, `TRUST_PROXY=true`.
- [ ] `docker compose --env-file .env.production up -d --build` → both containers `healthy`,
  entrypoint log shows 3 migrations applied and the admin created,
  `curl http://127.0.0.1:3000/api/health` → `{"ok":true,"database":"up"}`.
- [ ] `--profile seed run --rm seed` done (or your own catalogue entered).
- [ ] Caddy **2.11+** installed from the official repo (§5.5); the hardened Caddyfile
  (`trusted_proxies` + `client_ip_headers CF-Connecting-IP`) installed; `caddy validate`
  passes; `journalctl -u caddy` shows the certificate issued while DNS is still grey cloud;
  `https://shreegurukrupa.co.in` returns 200; HTTP → HTTPS and `www` → apex redirects work; HSTS
  present.
- [ ] Cloudflare: both `A` records **Proxied** (orange), SSL/TLS **Full (strict)**, Automatic
  HTTPS Rewrites + HSTS on, **Always Use HTTPS off** (Caddy does the HTTP→HTTPS redirect and
  exempts ACME challenges); the two Cache Rules (`/_next/static/*`, `/media/*`) active; a
  hashed asset and a `/media/.../w/640` image return `cf-cache-status: HIT` on the second
  request while `/` and `/silk` return `DYNAMIC`; `https://shreegurukrupa.co.in/admin/login` signs in
  through Cloudflare; wrong-password attempts throttle on the real visitor IP (Caddy logs
  show the true IP, not a Cloudflare edge IP).
- [ ] `https://shreegurukrupa.co.in/admin/login` loads over HTTPS and the production admin signs in;
  the local demo admin does not exist on the server.
- [ ] Public smoke test on the live domain: home, `/silk`, `/silk/banarasi`, a product page,
  the "Visit" link from a sub-page (`/#visit`), search, listing "Load more", mobile width
  (390 px).
- [ ] `https://shreegurukrupa.co.in/robots.txt` and `/sitemap.xml` show the real domain; sitemap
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
curl -I https://shreegurukrupa.co.in
```

* Schema changes in `drizzle/` are applied automatically on container start; a failed
  migration is printed with its filename and aborts the start.
* Changing `shreegurukrupa.co.in` / `NEXT_PUBLIC_SITE_URL` requires the `--build` (it is inlined at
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
| Cloudflare 52x / 526 "invalid SSL" | Cloudflare SSL mode and `journalctl -u caddy -n 100` | SSL/TLS → **Full (strict)** (not Flexible). Confirm from the server that Caddy has a valid cert: `sudo journalctl -u caddy -n 100` shows "certificate obtained"; `curl -sI --resolve shreegurukrupa.co.in:443:SERVER_IP https://shreegurukrupa.co.in` returns 200 with a valid cert |
| Redirect loop (`ERR_TOO_MANY_REDIRECTS`) | Cloudflare SSL mode is **Flexible** while Caddy redirects HTTP→HTTPS | set SSL/TLS to **Full (strict)** |
| Everyone throttled on sign-in | `TRUST_PROXY` / Caddy forwarded headers | confirm Caddy ≥ 2.7, `trusted_proxies` + `client_ip_headers CF-Connecting-IP` and `header_up X-Forwarded-For {client_ip}` are in the Caddyfile; confirm `TRUST_PROXY=true` |
| `cf-cache-status: DYNAMIC` on images / JS | Cache Rule missing or expression wrong | check the two rules in §6.6b; verify the origin sends `public, max-age=31536000, immutable` via grey-cloud `curl -I` |
| Stale image after replace | Media ids change on upload, so a replaced image is a new URL; only a CDN cache of the old URL is reachable by old links | harmless (immutable URL); **Caching → Configuration → Purge Everything** only if you must |
| Disk full | `docker system df`, `/srv/sri-gurukripa/backups` | prune old images/dumps, `docker system prune` |
| Lost server | backups in B2/R2 + `.env.production` in the password manager | new Vultr Cloud Compute Regular 1 GB (or any equivalent VPS), redo §5–§6, restore the latest dump, re-point DNS |

---

## 10. Cost summary

| Item | One-time | Monthly (indicative) |
|---|---|---|
| Domain `shreegurukrupa.co.in` (already owned; renewal only, amortised) | — | ~₹40–80 |
| **Vultr Cloud Compute Regular** (Mumbai, 1 vCPU / 1 GB / 25 GB SSD / 1 TB, Ubuntu 24.04) | — | **$5** (~₹465 + 18% GST ≈ ₹550; hourly billing, $5 monthly cap) |
| **Cloudflare** (Free plan: CDN, DNS, TLS edge, cache rules) | ₹0 | ₹0 |
| TLS (Let's Encrypt via Caddy) | ₹0 | ₹0 |
| Off-site backups (Backblaze B2 / R2 free tier) | ₹0 | ₹0–100 |
| UptimeRobot (free plan) | ₹0 | ₹0 |
| Transactional e-mail (only if added later) | ₹0 | ₹0–700 |
| **Total** | — | **~₹600–1,400 / month** (≈₹600–700 before any optional e-mail) |

Cloudflare's free plan covers the CDN, DNS and TLS edge at no cost; no object storage, managed
database or paid platform is required at launch. When the media table passes ~1–2 GB (roughly
200–300 photos), move `media_variants` bytes to object storage (B2/R2) or a paid CDN — the
Cloudflare Cache Rules from §6.6 already shield the VPS from repeat image traffic; see
`Deployments.md` §7 for backup sizing as the database grows.

---

## 11. What is already true in the code for this plan

- `output: "standalone"`, multi-stage `Dockerfile`, `read_only` app container with a
  persistent `nextcache` volume, `127.0.0.1` port binding, healthcheck on `/api/health`.
- Migrations + admin bootstrap run automatically and idempotently on container start; a
  failed migration aborts the start with its filename in the logs.
- `NEXT_PUBLIC_SITE_URL` is the single place that decides the public origin (build arg).
- All public media URLs are immutable and cacheable for a year (`Cache-Control: public,
  max-age=31536000, immutable`); `/_next/static/*` is content-hashed and also sent with
  one-year immutable caching; listing cards and home cards request small variants, the
  product gallery is the only large-image request. These two URL families are what the
  Cloudflare Cache Rules in §6.6 edge-cache.
- Dynamic HTML is deliberately `private, no-cache, no-store` (`force-dynamic` + tagged
  `unstable_cache`, revalidated on every CMS edit) and is **not** cached at the CDN.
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
