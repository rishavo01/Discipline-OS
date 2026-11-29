# Discipline OS — Monorepo Architecture

Discipline OS is structured as a lightweight **npm workspaces** monorepo separating the offline-first PWA frontend, the Node.js/Express/Prisma backend, and genuinely shared domain contracts.

---

## Workspace Layout

| Workspace / Directory | Package Name | Responsibility |
| --- | --- | --- |
| `apps/frontend` | `@discipline-os/frontend` | React 19 + TypeScript (strict) + Vite + Tailwind CSS v4 + Dexie.js IndexedDB v2 + PWA + Clerk React |
| `apps/backend` | `@discipline-os/backend` | Node.js 22 LTS + Express 5 + TypeScript (strict) + Prisma ORM + PostgreSQL 16 + Clerk Express + private audio storage |
| `packages/shared` | `@discipline-os/shared` | Shared TypeScript types, constants (`DEFAULT_TIMEZONE`, `GrowthCategory`, `SalesStage`, sync entity lists), Zod sync schemas, and `mergeJournalFields` |
| `deploy/` | — | Dedicated Nginx HTTPS reverse proxy and SPA container config |
| `scripts/` | — | Concurrent dev runner (`dev.mjs`) and VPS backup/restore scripts (`backup.sh`, `restore.sh`) |
| `docs/` | — | Architecture guide, OpenAPI 3.1 contract, and VPS deployment guide |
| `.github/workflows/` | — | Continuous integration pipeline (`ci.yml`) |

---

## Business Feature Organization

### Frontend (`apps/frontend/src/`)

- `features/today/` — Daily dashboard, discipline score hero, habits, routines, quick log
- `features/body/` — Workouts, 6-week running plan, weight, hydration, sleep
- `features/english/` — IELTS countdown, skill drills, vocabulary, mocks, voice recorder
- `features/coding/` — MeroPharma engineering logs, projects, finish-first guardrails
- `features/sales/` — 7-stage NPR pharmacy CRM pipeline & outreach activities
- `features/discipline/` — Instagram Reels screen-time check-ins, distraction triggers, urges resisted
- `features/journal/` — Evening reflection prompts (non-destructive merge on sync conflict)
- `features/calendar/` — Monthly consistency calendar and daily breakdown
- `features/insights/` — Recharts analytics, streaks, and trend visualizations
- `features/activity/` — Unified activity hub across pillars
- `features/auth/` — Branded Clerk authentication screen (`#C6FF63` / `#101010`)
- `features/sync/` — Cloud sync status panel and existing IndexedDB migration wizard
- `features/profile/` — Profile, settings, Clerk account/device management, backup/restore
- `db/` — Dexie.js `DisciplineOSDB` (v1 & v2 schemas, offline mutation queue hooks)
- `sync/` — Clerk Bearer API client, bidirectional sync engine, migration service
- `components/` — Reusable UI primitives and premium lifestyle components
- `lib/` — Pure scoring, date, timer, and preset logic

### Backend (`apps/backend/src/`)

- `modules/account/` — Authenticated Clerk profile and synced devices endpoints (`/api/v1/account/*`)
- `modules/sync/` — Idempotent batch push, monotonic cursor pull, and status (`/api/v1/sync/*`)
- `modules/domain/` — REST CRUD for all 15 domain entities, backup export, live analytics (`/api/v1/*`)
- `modules/files/` — Private authenticated audio upload/download/delete (`/api/v1/files/*`)
- `middleware/` — Official `@clerk/express` JWT verification, personal allowlist guard, centralized error handler
- `repositories/` — `DataStore` abstraction, `PrismaDataStore` (PostgreSQL), and `MemoryDataStore` (unit/integration tests)
- `prisma/` — Normalized PostgreSQL schema and preserved migration history (`migrations/20261129000000_init`)

---

## Shared Package Boundary (`packages/shared`)

`packages/shared` intentionally contains **only** code that must stay identical between client and server:
- Timezone/currency/category/sales-stage constants & types
- Canonical syncable table & entity type lists (`SYNCABLE_CLIENT_TABLES`, `SYNC_ENTITY_TYPES`)
- Zod sync payload validation schemas (`syncEntityTypeSchema`, `syncMutationSchema`, `syncPushRequestSchema`)
- Sync wire types (`SyncMutationInput`, `SyncMutationResult`, `SyncEventRecord`)
- Pure `mergeJournalFields` conflict-resolution utility

No React, DOM, Express, Prisma, or Node-only APIs belong in `packages/shared`.

---

## Authentication, Sync & Isolation Model

1. **Local-First Persistence**: All UI reads/writes hit IndexedDB (`DisciplineOSDB`) immediately. Dexie hooks queue local edits into `syncQueue`.
2. **Clerk Authentication**: Frontend retrieves short-lived JWTs on demand via `useAuth().getToken()` (never persisted in `localStorage` or IndexedDB). Backend verifies JWTs with `@clerk/express`, enforces `ALLOWED_CLERK_USER_IDS` / `ALLOWED_OWNER_EMAILS`, and maps `clerkUserId` to an internal PostgreSQL `User` UUID.
3. **Bidirectional Sync**: Outbound mutations push in bounded idempotent batches (`clientMutationId`) with optimistic concurrency (`baseVersion`). Inbound changes pull using a strictly monotonic server sequence cursor (`SyncEvent.seq`).
4. **Infrastructure Isolation**: Docker Compose (`docker-compose.prod.yml`) defines dedicated containers (`discipline-os-postgres`, `discipline-os-backend`, `discipline-os-frontend`), bridge network (`discipline-os-net`), volumes (`discipline-os-pgdata`, `discipline-os-storage`), and localhost-only bindings (`127.0.0.1:4005`, `127.0.0.1:8085`), fully isolated from MeroPharma.
