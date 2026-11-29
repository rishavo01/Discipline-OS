# Discipline OS — Clerk Setup & Contabo Ubuntu VPS Deployment Guide

This guide configures **Clerk** (Google + Email sign-in with restricted personal access) and deploys **Discipline OS** to `/opt/discipline-os` on your Contabo Ubuntu VPS **completely isolated from MeroPharma**.

> **Zero-Touch MeroPharma Safety Guarantee**
> - Dedicated directory: `/opt/discipline-os`
> - Dedicated containers: `discipline-os-postgres`, `discipline-os-backend`, `discipline-os-frontend`
> - Dedicated bridge network: `discipline-os-net`
> - Dedicated volumes: `discipline-os-pgdata`, `discipline-os-storage`
> - Dedicated localhost ports: `127.0.0.1:4005` (backend) and `127.0.0.1:8085` (frontend)
> - PostgreSQL port `5432` is **never published** to the host or public internet.
> - **Never** modify MeroPharma containers, databases, volumes, or Nginx blocks.

---

## Part 1 — Clerk Dashboard Configuration

1. Create a new Clerk application (e.g., **Discipline OS**).
2. **Authentication Methods** (*Configure → User & Authentication*):
   - Enable **Google** social sign-in.
   - Enable **Email address** sign-in + **Email verification code / link**.
3. **Restrict Access to Your Personal Account Only**:
   - Under *Restrictions → Sign-up mode*, select **Restricted (Invitation-only)** or **Allowlist** and add ONLY your personal email address.
   - Create/invite your personal account once, then copy your **Clerk User ID** (`user_...`) from *Users* to set `ALLOWED_CLERK_USER_IDS` on the backend as a second defense-in-depth layer!
4. **Production Domain & Redirects** (required for persistent login on iPhone Safari standalone PWA):
   - Switch Clerk to a **Production** instance and configure your production domain (e.g., `discipline.yourdomain.com`).
   - Add the DNS CNAME records Clerk provides (e.g., `clerk.discipline.yourdomain.com`, `accounts.discipline.yourdomain.com`) and verify SSL issuance in Clerk.
   - Configure Google OAuth credentials in Google Cloud Console with Clerk's authorized redirect URI so Google sign-in stays on your branded domain (important for iOS standalone PWA redirect continuity).
5. Copy your keys from *API Keys*:
   - `pk_live_...` → `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_PUBLISHABLE_KEY`
   - `sk_live_...` → `CLERK_SECRET_KEY` (backend ONLY — never in frontend!)

---

## Part 2 — Prepare Deployment Directory & `.env` on VPS

```bash
sudo mkdir -p /opt/discipline-os/backups
sudo chown -R "$USER:$USER" /opt/discipline-os
cd /opt/discipline-os
# Clone or rsync this repository into /opt/discipline-os

cp .env.example .env
chmod 600 .env
openssl rand -base64 24 # Strong POSTGRES_PASSWORD
```

Edit `/opt/discipline-os/.env`:

```env
NODE_ENV=production
PORT=4000
APP_URL=https://discipline.yourdomain.com

VITE_CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLERK_AUTHORIZED_PARTIES=https://discipline.yourdomain.com

ALLOWED_CLERK_USER_IDS=user_YOUR_CLERK_ID
ALLOWED_OWNER_EMAILS=you@yourdomain.com

POSTGRES_DB=discipline_os
POSTGRES_USER=discipline_os_user
POSTGRES_PASSWORD=<generated-strong-password>
```

---

## Part 3 — Build & Start Isolated Containers

Both `apps/backend/Dockerfile` and `apps/frontend/Dockerfile` build from the monorepo root context (`.`) using the root `package-lock.json` and `@discipline-os/shared`.

```bash
cd /opt/discipline-os
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
curl -s http://127.0.0.1:4005/api/v1/health
curl -s http://127.0.0.1:8085/healthz
```

`discipline-os-backend` runs `npx prisma migrate deploy` automatically against `discipline-os-postgres` using `apps/backend/prisma/migrations`.

> **Encoding Safeguard (UTF-8 without BOM)**: Always ensure `apps/backend/prisma/schema.prisma`, `apps/backend/prisma/migrations/migration_lock.toml`, and all `migration.sql` files are saved as **UTF-8 without BOM**. Files containing a UTF-8 BOM (`0xEF 0xBB 0xBF`, commonly added by Windows PowerShell 5.1 `Set-Content -Encoding UTF8`) cause Prisma's TOML/SQL parsers to fail during `prisma migrate deploy`. Never modify already-applied migration SQL logic on production databases.

---

## Part 4 — Dedicated Nginx HTTPS Reverse Proxy

```bash
sudo cp /opt/discipline-os/deploy/nginx/discipline-os.conf /etc/nginx/sites-available/discipline-os.conf
sudo sed -i 's/discipline.example.com/discipline.yourdomain.com/g' /etc/nginx/sites-available/discipline-os.conf
sudo certbot certonly --webroot -w /var/www/certbot -d discipline.yourdomain.com
sudo ln -sf /etc/nginx/sites-available/discipline-os.conf /etc/nginx/sites-enabled/discipline-os.conf
sudo nginx -t && sudo systemctl reload nginx
```

---

## Part 5 — Backups & Isolated Restore Verification

```bash
chmod +x /opt/discipline-os/scripts/backup.sh /opt/discipline-os/scripts/restore.sh
/opt/discipline-os/scripts/backup.sh
LATEST_DUMP=$(ls -t /opt/discipline-os/backups/discipline-os-db-*.dump | head -n1)
/opt/discipline-os/scripts/restore.sh --verify-isolated "$LATEST_DUMP"
```

---

## Part 6 — iPhone Safari PWA Authentication & Existing Data Migration

1. First-time sign-in requires internet access. Open `https://discipline.yourdomain.com` in Safari on iPhone, tap **Share → Add to Home Screen**, open from Home Screen, and sign in with **Google** or **Email** via Clerk.
2. On your laptop (if existing local IndexedDB records are present), sign in → open **Profile** → **Migrate Existing Local Data** → download a JSON backup first → click **Upload & Verify Records**.
3. Subsequent offline sessions on iPhone save all changes locally to IndexedDB and synchronize automatically when connectivity returns and Clerk's session token is refreshed.
