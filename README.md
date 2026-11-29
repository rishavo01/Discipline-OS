# Discipline OS

**Discipline OS** is a local-first, offline-capable, self-hosted full-stack Progressive Web App powered by **Clerk Authentication** and **PostgreSQL**, synchronizing personal growth data seamlessly between your iPhone and laptop across five pillars:

1. **Body & Fitness** — Outdoor runs, walks, equipment-free home workouts, 6-week beginner running plan, protected rest days, weight & target weight, water intake, and sleep tracking.
2. **English & IELTS** — IELTS countdown, Listening/Reading/Writing/Speaking & MeroPharma pitch drills, vocabulary bank, mock scores, and private voice recordings.
3. **Coding & Engineering** — Output-first deep work tracking with **MeroPharma** as default active project, features shipped, bugs resolved, and finish-first guardrails.
4. **Sales & Business (NPR CRM)** — 7-stage pharmacy pipeline for MeroPharma, deal values & closed revenue in **NPR**, outreach targets, demos, and follow-ups.
5. **Digital Discipline** — Manual Instagram Reels screen-time check-ins, daily limits, distraction triggers, urge-resistance counter, and Apple Screen Time setup guide.

---

## Architecture

- **Authentication**: Official `@clerk/react` (frontend) + `@clerk/express` (backend) with Google & Email sign-in, restricted/invitation-only personal access, backend allowlist enforcement (`ALLOWED_CLERK_USER_IDS` / `ALLOWED_OWNER_EMAILS`), and internal PostgreSQL `User` mapping via unique `clerkUserId`.
- **Frontend PWA**: React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI, Motion, Recharts, Dexie.js (IndexedDB v2 with persistent offline mutation queue), `vite-plugin-pwa` (Workbox `NetworkOnly` for `/api/*`).
- **Backend API (`server/`)**: Node.js 22 LTS, Express 5, TypeScript (strict), Prisma ORM, PostgreSQL 16, Zod, Pino structured logging, private audio file storage volume.
- **Offline-First Sync**: Client UUIDs, persistent local Dexie mutation queue, Clerk Bearer session tokens fetched on demand via `getToken()` (never persisted in `localStorage` or IndexedDB), idempotent batch push (`/api/v1/sync/push`), monotonic server-cursor pull (`/api/v1/sync/pull`), explicit conflict handling, non-destructive journal merge, tombstones, and safe retryable existing-data migration.

---

## Local Development

```bash
cp .env.example .env
# Fill in VITE_CLERK_PUBLISHABLE_KEY, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, ALLOWED_OWNER_EMAILS

# Optional: start isolated local PostgreSQL + Express backend via Docker
docker compose -f docker-compose.dev.yml up -d --build

# Run frontend (works local-first even without Clerk keys set)
npm install
npm run dev
```

### Verification Commands

```bash
# Frontend
npm run typecheck
npm run lint
npm test
npm run build

# Backend
cd server
npm run typecheck
npm test
npm run build
```

---

## Documentation

- **Clerk Dashboard Setup & Isolated Contabo VPS Deployment**: [docs/VPS-DEPLOYMENT.md](docs/VPS-DEPLOYMENT.md)
- **OpenAPI 3.1 Reference**: [docs/openapi.yaml](docs/openapi.yaml)
- **Docker Compose (Dev / Prod)**: [docker-compose.dev.yml](docker-compose.dev.yml), [docker-compose.prod.yml](docker-compose.prod.yml)
- **Dedicated Nginx HTTPS Config**: [deploy/nginx/discipline-os.conf](deploy/nginx/discipline-os.conf)
- **Backup & Restore Scripts**: [scripts/backup.sh](scripts/backup.sh), [scripts/restore.sh](scripts/restore.sh)
- **Environment Template**: [.env.example](.env.example)
