# Discipline OS

**Discipline OS** is a local-first, offline-capable, self-hosted full-stack Progressive Web App powered by **Clerk Authentication** and **PostgreSQL**, organized as a clean **npm workspaces** monorepo. It synchronizes personal growth data seamlessly between your iPhone and laptop across five pillars:

1. **Body & Fitness** — Outdoor runs, walks, equipment-free home workouts, 6-week beginner running plan, protected rest days, weight & target weight, water intake, and sleep tracking.
2. **English & IELTS** — IELTS countdown, Listening/Reading/Writing/Speaking & MeroPharma pitch drills, vocabulary bank, mock scores, and private voice recordings.
3. **Coding & Engineering** — Output-first deep work tracking with **MeroPharma** as default active project, features shipped, bugs resolved, and finish-first guardrails.
4. **Sales & Business (NPR CRM)** — 7-stage pharmacy pipeline for MeroPharma, deal values & closed revenue in **NPR**, outreach targets, demos, and follow-ups.
5. **Digital Discipline** — Manual Instagram Reels screen-time check-ins, daily limits, distraction triggers, urge-resistance counter, and Apple Screen Time setup guide.

---

## Repository Structure

```text
.
├── apps/
│   ├── frontend/        # React 19, TypeScript, Vite, Tailwind v4, Dexie.js PWA, Clerk React
│   └── backend/         # Node.js 22, Express 5, TypeScript, Prisma ORM, PostgreSQL, Clerk Express
├── packages/
│   └── shared/          # Shared domain constants, Zod sync schemas, wire types, journal merge
├── deploy/              # Dedicated Nginx HTTPS & frontend SPA configs
├── scripts/             # Dev runner (dev.mjs), VPS backup & restore scripts
├── docs/                # Architecture, OpenAPI 3.1 spec, VPS deployment guide
├── .github/workflows/   # CI pipeline (ci.yml)
├── docker-compose.dev.yml
├── docker-compose.prod.yml
└── package.json         # npm workspaces root
```

---

## Local Development

```bash
# 1. Configure environment variables (root .env works for both frontend & backend)
cp .env.example .env
# Fill in VITE_CLERK_PUBLISHABLE_KEY, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, ALLOWED_OWNER_EMAILS

# 2. Install all workspace dependencies (single root lockfile)
npm install

# 3. Generate Prisma Client for backend
npm run db:generate

# 4. Optional: start isolated local PostgreSQL + backend container via Docker
docker compose -f docker-compose.dev.yml up -d --build

# 5. Run frontend + backend concurrently (or individually)
npm run dev
# npm run dev:frontend
# npm run dev:backend
```

> Both apps read the root `.env` automatically (or you can place per-app overrides in `apps/frontend/.env` and `apps/backend/.env`; see `apps/frontend/.env.example` and `apps/backend/.env.example`).

---

## Workspace Commands

### Core Development & Verification

| Command | Description |
| --- | --- |
| `npm run dev` | Build `@discipline-os/shared` and start frontend + backend dev servers concurrently |
| `npm run dev:frontend` | Start Vite frontend dev server (`http://localhost:5173`) |
| `npm run dev:backend` | Start Express backend dev server (`http://localhost:4000`) |
| `npm run typecheck` | Build shared types and typecheck backend + frontend |
| `npm run lint` | Run `oxlint` across `apps/frontend/src` and `packages/shared/src` |
| `npm test` | Build shared package and run frontend + backend Vitest test suites |
| `npm run build` | Production build for `packages/shared`, `apps/backend`, and `apps/frontend` (PWA) |

### Prisma / PostgreSQL Commands

| Command | Description |
| --- | --- |
| `npm run db:validate` | Validate `apps/backend/prisma/schema.prisma` |
| `npm run db:generate` | Generate Prisma Client for `@discipline-os/backend` |
| `npm run db:migrate:dev` | Run interactive Prisma development migration |
| `npm run db:migrate:deploy` | Apply committed SQL migrations in production |

---

## Documentation

- **Monorepo Architecture**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Clerk Setup & Isolated Contabo VPS Deployment**: [docs/VPS-DEPLOYMENT.md](docs/VPS-DEPLOYMENT.md)
- **OpenAPI 3.1 Reference**: [docs/openapi.yaml](docs/openapi.yaml)
- **Docker Compose (Dev / Prod)**: [docker-compose.dev.yml](docker-compose.dev.yml), [docker-compose.prod.yml](docker-compose.prod.yml)
- **Dedicated Nginx HTTPS Config**: [deploy/nginx/discipline-os.conf](deploy/nginx/discipline-os.conf)
- **Backup & Restore Scripts**: [scripts/backup.sh](scripts/backup.sh), [scripts/restore.sh](scripts/restore.sh)
- **Environment Templates**: [.env.example](.env.example), [apps/frontend/.env.example](apps/frontend/.env.example), [apps/backend/.env.example](apps/backend/.env.example)
