# Discipline OS — Environment Variables & Secrets Security Guide

This document defines the strict boundary between **public frontend configuration** and **private backend/database secrets** across local development and Contabo VPS production deployment.

---

## 1. Secret Isolation Model

| Surface | Allowed Variables | Strictly Forbidden |
| --- | --- | --- |
| **Frontend (`apps/frontend`, Vite browser bundle)** | `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_BASE_URL` | `CLERK_SECRET_KEY`, `DATABASE_URL`, `POSTGRES_PASSWORD`, any server secret |
| **Backend (`apps/backend`, Node.js/Express)** | `NODE_ENV`, `PORT`, `LOG_LEVEL`, `APP_URL`, `DEFAULT_TIMEZONE`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES`, `ALLOWED_CLERK_USER_IDS`, `ALLOWED_OWNER_EMAILS`, `DATABASE_URL`, `STORAGE_DIR`, `MAX_UPLOAD_MB` | Never echo env vars in API responses or debug logs |
| **PostgreSQL (`discipline-os-postgres`)** | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `CLERK_SECRET_KEY` or other application credentials |
| **Nginx (`discipline-os-frontend` & host proxy)** | None | All application secrets |

---

## 2. Local Development Setup

1. Pull development Clerk keys using the Clerk CLI (writes `.env.local`, git-ignored):
   ```bash
   npx -y clerk@latest auth login
   npx -y clerk@latest link --app app_3Mn1wHsrxefQd1sXzDFiyPHhaWN
   npx -y clerk@latest env pull
   ```
2. Copy `.env.example` to `.env` (git-ignored) and configure local non-secret settings (`APP_URL=http://localhost:5173`, `CLERK_AUTHORIZED_PARTIES=http://localhost:5173`, `ALLOWED_OWNER_EMAILS`, `DATABASE_URL`) plus `VITE_CLERK_PUBLISHABLE_KEY` (same public `pk_test_*` value as `CLERK_PUBLISHABLE_KEY`).
3. Enable local pre-commit secret scanning:
   ```bash
   npm run hooks:install
   npm run security:scan
   ```

---

## 3. Contabo VPS Production Secrets (`/opt/discipline-os/.env`)

- Store production credentials **only** on the VPS at `/opt/discipline-os/.env` with owner-only permissions:
  ```bash
  sudo mkdir -p /opt/discipline-os
  sudo chown -R "$USER:$USER" /opt/discipline-os
  cp /opt/discipline-os/.env.example /opt/discipline-os/.env
  chmod 600 /opt/discipline-os/.env
  ```
- Use **production** Clerk keys (`pk_live_*`, `sk_live_*`) completely separate from development keys (`pk_test_*`, `sk_test_*`).
- Generate a unique strong `POSTGRES_PASSWORD` (`openssl rand -base64 24`) for `discipline-os-postgres` (never reuse MeroPharma credentials).
- `docker-compose.prod.yml` injects only the minimum required variables per container and never copies `.env` into any Docker image (`.dockerignore` excludes all `.env*` files except `.env.example`).
- PostgreSQL port `5432` is never published on the host or public internet.

---

## 4. Secret Scanning & Incident Response

- **Pre-commit**: `.githooks/pre-commit` runs `node scripts/secret-scan.mjs --staged` (and `gitleaks protect --staged --redact` if Gitleaks is installed) before every commit.
- **CI**: `.github/workflows/secret-scan.yml` runs both `npm run security:scan` and `gitleaks/gitleaks-action@v2` on every push and PR.
- **If a secret is ever exposed**:
  1. Immediately rotate/revoke the credential in Clerk Dashboard or PostgreSQL.
  2. Remove the secret from tracked files.
  3. Only if committed to Git history, scrub history cleanly with `git filter-repo` after coordinating with repository owners.
