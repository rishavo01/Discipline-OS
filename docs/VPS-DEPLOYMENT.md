# Discipline OS — Isolated Contabo Ubuntu VPS Deployment Guide

This guide deploys **Discipline OS** to `/opt/discipline-os` on an Ubuntu VPS that already hosts **MeroPharma**, keeping both stacks **100% isolated**.

> **Zero-Touch MeroPharma Safety Guarantee**
> - Dedicated directory: `/opt/discipline-os`
> - Dedicated containers: `discipline-os-postgres`, `discipline-os-backend`, `discipline-os-frontend`
> - Dedicated bridge network: `discipline-os-net`
> - Dedicated volumes: `discipline-os-pgdata`, `discipline-os-storage`
> - Dedicated localhost ports: `127.0.0.1:4005` (backend) and `127.0.0.1:8085` (frontend)
> - PostgreSQL port `5432` is **never published** to the host or internet.
> - **Never** run `docker system prune -a`, `docker volume prune`, or edit MeroPharma's Nginx files.

---

## Step 1 — Prepare Deployment Directory on VPS

```bash
sudo mkdir -p /opt/discipline-os/backups
sudo chown -R "$USER:$USER" /opt/discipline-os
cd /opt/discipline-os
```

Clone or rsync this repository into `/opt/discipline-os`.

---

## Step 2 — Configure Production Secrets (`.env`)

```bash
cd /opt/discipline-os
cp .env.example .env
chmod 600 .env
```

Generate strong unique secrets:

```bash
openssl rand -hex 32   # Paste into SESSION_SECRET
openssl rand -base64 24 # Paste into POSTGRES_PASSWORD
```

Edit `/opt/discipline-os/.env` and set:
- `NODE_ENV=production`
- `APP_URL=https://discipline.yourdomain.com`
- `POSTGRES_DB=discipline_os`
- `POSTGRES_USER=discipline_os_user`
- `POSTGRES_PASSWORD=<generated-strong-password>`
- `SESSION_SECRET=<generated-64-char-hex>`
- `COOKIE_SECURE=true`
- `COOKIE_SAMESITE=lax`
- `ALLOW_PUBLIC_REGISTRATION=false`
- `OWNER_EMAIL=you@yourdomain.com`

---

## Step 3 — Build and Start Isolated Containers

```bash
cd /opt/discipline-os
docker compose -f docker-compose.prod.yml up -d --build
```

Verify all three containers are healthy (without touching MeroPharma):

```bash
docker compose -f docker-compose.prod.yml ps
curl -s http://127.0.0.1:4005/api/v1/health
curl -s http://127.0.0.1:8085/healthz
```

`discipline-os-backend` automatically runs `npx prisma migrate deploy` on startup against ONLY `discipline-os-postgres`.

---

## Step 4 — Create Your Initial Owner Account (Admin CLI)

Public registration is disabled by default. Create your personal account via the container CLI:

```bash
docker exec -it discipline-os-backend npm run admin:create-owner
```

If you ever need an administrative password reset (also revokes all active sessions):

```bash
docker exec -it discipline-os-backend npm run admin:reset-password
```

---

## Step 5 — Configure Dedicated Nginx Server Block & Let's Encrypt HTTPS

1. Point DNS `A` record for `discipline.yourdomain.com` to your VPS IP.
2. Copy the dedicated Nginx template without touching any existing site configs:

```bash
sudo cp /opt/discipline-os/deploy/nginx/discipline-os.conf /etc/nginx/sites-available/discipline-os.conf
sudo sed -i 's/discipline.example.com/discipline.yourdomain.com/g' /etc/nginx/sites-available/discipline-os.conf
```

3. Obtain TLS certificate with Certbot (before enabling the 443 block, or using `--nginx`):

```bash
sudo certbot certonly --webroot -w /var/www/certbot -d discipline.yourdomain.com
```

4. Enable the dedicated site, **validate with `nginx -t`**, and reload cleanly:

```bash
sudo ln -sf /etc/nginx/sites-available/discipline-os.conf /etc/nginx/sites-enabled/discipline-os.conf
sudo nginx -t
sudo systemctl reload nginx
```

---

## Step 6 — Schedule Automated Backups & Verify Restore Drill

```bash
chmod +x /opt/discipline-os/scripts/backup.sh /opt/discipline-os/scripts/restore.sh

# Run first manual backup
/opt/discipline-os/scripts/backup.sh

# Verify backup integrity by restoring into a temporary isolated database
LATEST_DUMP=$(ls -t /opt/discipline-os/backups/discipline-os-db-*.dump | head -n1)
/opt/discipline-os/scripts/restore.sh --verify-isolated "$LATEST_DUMP"
```

Add daily 03:15 UTC cron job (`crontab -e`):

```cron
15 3 * * * /opt/discipline-os/scripts/backup.sh >> /opt/discipline-os/backups/backup.log 2>&1
```

---

## Step 7 — Migrate Existing Browser Data & Connect iPhone

1. Open `https://discipline.yourdomain.com` on your laptop → **Profile** → **Sign in to Sync**.
2. If local IndexedDB records exist, the **Migrate Existing Local Data** card appears:
   - Click **1. Download JSON Backup** first.
   - Click **2. Upload & Verify Records** (safe & idempotent to retry).
3. On iPhone Safari, open `https://discipline.yourdomain.com`, tap **Share → Add to Home Screen**, sign in under **Profile**, and tap **Sync Now**. Your iPhone and laptop now synchronize offline-first through your own Contabo VPS.
