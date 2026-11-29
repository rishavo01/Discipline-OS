<div align="center">

<img src="apps/frontend/public/icons/pwa-192x192.png" alt="Discipline OS App Icon" width="84" height="84" />

# Discipline OS

### Build Your Discipline. Change Your Life.

An offline-first, installable personal growth and accountability operating system built as a Progressive Web App with **Clerk Authentication** and self-hosted **PostgreSQL** synchronization across iPhone and laptop.

**[Live Application](https://discipline.rishavsingh.com.np)** · **[Architecture](docs/ARCHITECTURE.md)** · **[VPS Deployment](docs/VPS-DEPLOYMENT.md)** · **[Security & Env](docs/SECRETS-AND-ENV.md)**

<p>
  <img src="https://img.shields.io/badge/React-19-141414?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-141414?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-141414?style=flat-square&logo=postgresql&logoColor=4169E1" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Clerk-Auth-141414?style=flat-square&logo=clerk&logoColor=C6FF63" alt="Clerk Authentication" />
  <img src="https://img.shields.io/badge/Docker-Compose-141414?style=flat-square&logo=docker&logoColor=2496ED" alt="Docker Compose" />
  <img src="https://img.shields.io/badge/PWA-Offline--First-141414?style=flat-square&logo=pwa&logoColor=C6FF63" alt="Offline-First PWA" />
  <img src="https://img.shields.io/badge/iOS-Safari%20Standalone-141414?style=flat-square&logo=apple&logoColor=FFFFFF" alt="iOS Safari Standalone PWA" />
</p>

</div>

---

## Application Screenshots

Captured directly from **Discipline OS** running in standalone PWA mode on iPhone 16 *(personal photo and email address redacted for public documentation)*.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/home.webp" alt="Discipline OS Home Dashboard" width="210" /><br />
      <strong>Home Dashboard</strong><br />
      <sub>Daily Discipline Score, streaks, and habit bento grid</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/calendar.webp" alt="Discipline OS Calendar View" width="210" /><br />
      <strong>Calendar & History</strong><br />
      <sub>Monthly timeline, Standard vs Minimum days, journal access</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/quick-log.webp" alt="Discipline OS Quick Log Sheet" width="210" /><br />
      <strong>Quick Log & Add Habit</strong><br />
      <sub>One-tap workout, English, coding, Reels, sleep, and task capture</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/insights.webp" alt="Discipline OS Insights and Analytics" width="210" /><br />
      <strong>Insights & Analytics</strong><br />
      <sub>Streaks, consistency heatmap, and NPR closed revenue</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>View Profile & Cloud Sync screenshot</strong></summary>
<br />
<div align="center">
  <img src="docs/screenshots/profile.webp" alt="Discipline OS Profile and Cloud Sync" width="240" /><br />
  <strong>Profile, Clerk Account & Cloud Sync</strong><br />
  <sub>Session status, synced device tracking, manual sync, account management, and JSON backup/restore</sub>
</div>
</details>

---

## Overview

**Discipline OS** is a personal operating system built for measurable daily consistency rather than passive to-do lists. It unifies five core areas of personal execution—physical fitness, English speaking & IELTS readiness, software engineering output, SaaS sales in NPR, and digital discipline—into a single mobile-first interface that works offline on iPhone and synchronizes seamlessly to a self-hosted PostgreSQL backend on a Contabo VPS.

- **Local-first speed**: Every read and write hits IndexedDB (`Dexie.js`) immediately—zero loading spinners when logging a run, focus block, or sales follow-up offline.
- **Accountable scoring**: Daily progress rolls up into a real **0–100 Discipline Score** calculated directly from logged history—no fabricated metrics.
- **Private & self-hosted**: Clerk handles identity and session security with an account allowlist, while all personal logs, journal reflections, CRM records, and voice recordings live on your own PostgreSQL instance and private Docker storage volume.

---

## Features

### Five Core Growth Pillars

#### Body & Fitness
- Log outdoor runs, walks, equipment-free home bodyweight circuits, and protected rest days.
- Follow the built-in **6-week beginner running plan** and weekly workout schedule.
- Track weight against your target weight, daily water intake (ml), and nightly sleep hours.

#### English & IELTS
- Track your IELTS exam countdown and weekly English practice goal.
- Log dedicated drills across **Listening, Reading, Writing, Speaking, and SaaS pitch** practice.
- Maintain a personal vocabulary bank with mastery toggles, log IELTS mock band scores, and record private speaking voice memos backed by authenticated server storage.

#### Coding & Engineering
- Output-first engineering log with **MeroPharma** pre-configured as the default active project alongside multi-project tracking (`active`, `paused`, `completed`).
- Record session objectives, **features shipped**, **bugs resolved**, and **skills learned** to reinforce finishing over endless tinkering.

#### Sales & Business (NPR CRM)
- Personal 7-stage pharmacy SaaS pipeline (`new_lead` → `contacted` → `interested` → `demo_scheduled` → `negotiation` → `paying_customer` / `lost`).
- Track pharmacy contacts, locations, follow-up dates, completed demos, daily outreach activities, and estimated/closed revenue in **NPR**.

#### Digital Discipline
- Log manual Instagram Reels screen-time check-ins against a daily minute limit.
- Record distraction triggers, minutes lost, replacement habits used, and an **urges resisted** counter alongside an Apple Screen Time setup guide.
- Complete structured evening journal reflections (*Accomplished, Distracted, Avoided, Learned, Tomorrow's Priority*) with non-destructive field-level merge on sync conflicts.

### Core System Capabilities

- **Focus Timer**: Pomodoro (`25m`), Deep Work (`50m`), Ultra (`90m`), and Custom countdown presets with break tracking and reload persistence via IndexedDB (`activeTimer`).
- **Daily Discipline Score & Streaks**: Weighted 0–100 daily score (20 points per pillar), Standard Day & Minimum Day streak qualification, and rest-day protection.
- **Calendar & Analytics**: Interactive monthly calendar with per-day drilldowns, 7/30/90-day consistency heatmaps, and Recharts trend charts.
- **Dark & Light Themes**: High-contrast dark mode (`#101010` canvas with `#C6FF63` neon lime accent) and clean pastel light mode with `system` theme sync.
- **Offline PWA & Cloud Sync**: Persistent offline mutation queue (`syncQueue`), idempotent batch push (`/api/v1/sync/push`), monotonic cursor pull (`/api/v1/sync/pull`), soft-delete tombstones, and JSON export/import backup.

---

## Install Discipline OS on iPhone

Discipline OS installs directly onto your iPhone Home Screen as a native-feeling standalone web app—**no App Store download, Apple Developer account, or TestFlight required**.

<table>
  <tr>
    <td width="190" align="center">
      <img src="docs/screenshots/app-icon.webp" alt="Discipline OS Icon on iPhone Home Screen" width="165" /><br />
      <sub>Installed on iPhone Home Screen</sub>
    </td>
    <td>
      <ol>
        <li>Open <strong>Safari</strong> on your iPhone.</li>
        <li>Visit <a href="https://discipline.rishavsingh.com.np">https://discipline.rishavsingh.com.np</a>.</li>
        <li>Sign in with your authorized account via Clerk (Google or verified email).</li>
        <li>Tap the Safari <strong>Share</strong> button at the bottom of the screen.</li>
        <li>Scroll down and select <strong>Add to Home Screen</strong>.</li>
        <li>Enable <strong>Open as Web App</strong> if shown.</li>
        <li>Tap <strong>Add</strong> in the top-right corner.</li>
        <li>Launch <strong>Discipline OS</strong> directly from your iPhone Home Screen.</li>
      </ol>
    </td>
  </tr>
</table>

- **Standalone Mode & Safe Areas**: Runs full-screen without Safari browser chrome, respecting the iPhone Dynamic Island (`env(safe-area-inset-top)`) and Home Indicator (`env(safe-area-inset-bottom)`).
- **Offline Support & Cross-Device Sync**: First-time sign-in requires internet access. Once signed in, changes save immediately to local IndexedDB while offline and sync automatically between your iPhone and laptop whenever connectivity returns.
- **Private Access Policy**: The hosted instance at `https://discipline.rishavsingh.com.np` is restricted to authorized accounts via Clerk allowlist enforcement and backend allowlist validation—unrestricted public registration is disabled.

---

## How to Use Discipline OS Every Day

### Daily Execution Loop

1. **Open the Home dashboard** to inspect your challenge day, current streak, and today's 0–100 Discipline Score.
2. **Review daily targets** and focus priorities across all five pillars.
3. **Complete and log a workout** (outdoor run, walk, home bodyweight circuit, or scheduled rest day) plus sleep & hydration.
4. **Practice English speaking / IELTS** and record a speaking drill or vocabulary entries.
5. **Run a coding focus session** with the Focus Timer and log shipped features or resolved bugs.
6. **Contact SaaS leads** and update pharmacy pipeline stages and follow-up dates in the NPR CRM.
7. **Log Instagram Reels usage** honestly against your daily limit and record urges resisted.
8. **Complete the evening journal** to capture lessons learned and lock in tomorrow's #1 priority.
9. **Review your score & consistency** on the Calendar and Insights screens before ending the day.

### Standard Day vs Minimum Day Targets

Consistency breaks when all-or-nothing days force a zero. Discipline OS defines two configurable thresholds in Settings so tough days stay alive without sacrificing real standards:

| Pillar | Standard Day (Default) | Minimum Day Floor (Default) |
| --- | --- | --- |
| **Body & Fitness** | `30 min` activity | `5 min` movement |
| **English & IELTS** | `60 min` practice | `10 min` drill |
| **Coding & Engineering** | `60 min` deep work | `10 min` focused output |
| **Sales & Business** | `3` customer contacts | `1` customer contact |
| **Digital Discipline** | `<= 30 min` Reels | `<= 45 min` Reels |

### Navigation & Quick Log

- **Floating Bottom Bar**: Switch cleanly between **Home**, **Calendar**, **Insights**, and **Profile**, or tap any pillar bento card on Home to open its full module inside the Activity Hub.
- **Central Lime `+` Button**: Opens the **Quick Log & Add Habit** bottom sheet from any screen so you can log a workout, English drill, coding sprint, Reels check-in, sleep entry, or daily priority—or jump directly into the Focus Timer, Sales CRM, or Evening Journal—in two taps.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Devices"]
        iPhone["iPhone Safari Standalone PWA"]
        Desktop["Desktop Web Browser"]
    end

    subgraph FrontendApp["Frontend SPA (apps/frontend)"]
        ReactUI["React 19 + TypeScript + Vite PWA"]
        IDB["IndexedDB (Dexie.js DisciplineOSDB v2) - Local Tables and Sync Queue"]
        ReactUI <--> IDB
    end

    Clerk["Clerk Identity Service (Google and Email Auth, Allowlist, JWT Sessions)"]

    subgraph VPS["Contabo Ubuntu VPS — Isolated Docker Stack (discipline-os-net)"]
        HostNginx["Host Nginx Reverse Proxy (HTTPS via Let's Encrypt TLS)"]
        FrontContainer["discipline-os-frontend (Nginx 1.27 Static PWA Container)"]
        BackContainer["discipline-os-backend (Express 5, Clerk Express, Prisma ORM)"]
        PG["discipline-os-postgres (PostgreSQL 16, Internal Network Only)"]
        VolPG[("discipline-os-pgdata (PostgreSQL Volume)")]
        VolFiles[("discipline-os-storage (Private Audio Volume)")]
    end

    iPhone --> HostNginx
    Desktop --> HostNginx
    iPhone <--> ReactUI
    Desktop <--> ReactUI
    ReactUI <-->|"Publishable Key & Short-Lived Session JWT"| Clerk

    HostNginx -->|"/"| FrontContainer
    HostNginx -->|"/api/v1/*"| BackContainer
    BackContainer <-->|"Verify JWT & User Profile"| Clerk
    BackContainer <-->|"Prisma Client (User-Scoped Queries)"| PG
    PG --- VolPG
    BackContainer --- VolFiles
```

### Local-First & Cloud Sync Data Flow

1. **Instant Local Writes**: UI mutations write directly to IndexedDB (`DisciplineOSDB`). Dexie hooks automatically coalesce pending mutations into `syncQueue` with client-generated IDs and last-known `baseVersion`.
2. **Authenticated Sync**: When online and signed in, the client requests a fresh Clerk session token via `useAuth().getToken()` (tokens are never stored in `localStorage` or IndexedDB) and sends bounded idempotent batches to `POST /api/v1/sync/push`.
3. **Conflict Resolution & Incremental Pull**: The Express backend verifies the Clerk JWT, enforces the owner allowlist, applies mutations transactionally inside PostgreSQL (emitting strictly monotonic `SyncEvent.seq` entries and performing non-destructive field merges for journal conflicts), and serves incremental updates via `GET /api/v1/sync/pull?cursor=...`.
4. **Data Responsibility Boundary**:
   - **Clerk** stores authentication identity, OAuth/email verification state, and active session metadata.
   - **Self-hosted PostgreSQL + Docker volume** stores all Discipline OS domain records, sync history, and private voice recordings on your VPS.
   - Traffic is encrypted in transit via HTTPS/TLS; data is **not** end-to-end encrypted (E2EE) on the server, as the backend validates payloads, computes live analytics, and manages structured PostgreSQL tables.

---

## Technology Stack

Verified directly against repository manifests:

| Layer | Technologies & Versions |
| --- | --- |
| **Frontend** | React `19.3`, TypeScript `7.0` (strict), Vite `8.4`, Tailwind CSS `4.3`, Radix UI, Motion `14.14`, Recharts `3.11`, Lucide React `1.84` |
| **Offline & PWA** | Dexie.js `4.4` (`dexie-react-hooks` `4.4`), `vite-plugin-pwa` `2.0` (Workbox `NetworkOnly` for `/api/*`) |
| **Backend** | Node.js `22` LTS, Express `5.1`, TypeScript `5.9` (strict), Zod `4.1`, Helmet `8.1`, `express-rate-limit` `8.1`, Multer `2.0`, Pino `9.10` |
| **Authentication** | `@clerk/react` `6.1` (Core 3), `@clerk/express` `1.7` |
| **Database & ORM** | PostgreSQL `16` (`postgres:16-alpine`), Prisma ORM `6.16` |
| **Testing & Quality** | Vitest `5.1`, Testing Library (`@testing-library/react` `16.3`), `fake-indexeddb` `6.2`, Supertest `7.1`, Oxlint `1.94`, Gitleaks + custom secret scanner |
| **Deployment** | Docker Compose, multi-stage Alpine Dockerfiles, Nginx `1.27` SPA container + Host Nginx HTTPS with Let's Encrypt on Contabo Ubuntu VPS |

---

## Project Structure

```text
Discipline-OS/
├── apps/
│   ├── frontend/                # @discipline-os/frontend (React 19, Vite PWA, Dexie, Clerk React)
│   │   ├── public/              # App icons, PWA manifest assets, 3D pillar illustrations
│   │   ├── src/
│   │   │   ├── components/      # Reusable UI primitives and premium bento components
│   │   │   ├── db/              # Dexie DisciplineOSDB v1/v2 schema and offline mutation queue
│   │   │   ├── features/        # activity, auth, body, calendar, coding, discipline, english,
│   │   │   │                    # insights, journal, profile, sales, sync, today
│   │   │   ├── hooks/           # App data, cloud sync, theme sync, iOS keyboard handling
│   │   │   ├── lib/             # Scoring engine, dates, focus timer, presets, Clerk theme
│   │   │   ├── sync/            # Clerk Bearer API client, bidirectional sync, migration service
│   │   │   └── types/           # Frontend domain models
│   │   └── Dockerfile
│   └── backend/                 # @discipline-os/backend (Express 5, Prisma, PostgreSQL, Clerk Express)
│       ├── prisma/
│       │   ├── schema.prisma
│       │   └── migrations/      # Committed UTF-8 (no BOM) SQL migrations
│       ├── src/
│       │   ├── modules/         # account/, domain/, files/, sync/
│       │   ├── middleware/      # clerkAuth.ts, errorHandler.ts
│       │   ├── repositories/    # DataStore interface, PrismaDataStore, MemoryDataStore
│       │   └── lib/             # crypto.ts, logger.ts
│       └── Dockerfile
├── packages/
│   └── shared/                  # @discipline-os/shared (constants, Zod sync schemas, mergeJournalFields)
├── deploy/
│   └── nginx/                   # Host HTTPS reverse proxy & frontend SPA Nginx configs
├── docs/
│   ├── screenshots/             # Optimized WebP documentation screenshots (excluded from PWA build)
│   ├── ARCHITECTURE.md
│   ├── SECRETS-AND-ENV.md
│   ├── VPS-DEPLOYMENT.md
│   └── openapi.yaml
├── scripts/
│   ├── dev.mjs                  # Concurrent frontend + backend dev runner
│   ├── secret-scan.mjs          # Redacted cross-platform secret scanner
│   ├── backup.sh                # Dedicated PostgreSQL + storage backup script
│   └── restore.sh               # Isolated restore verification & full restore script
├── .githooks/                   # Pre-commit secret scanning hook
├── .github/workflows/           # ci.yml and secret-scan.yml
├── .gitleaks.toml
├── docker-compose.dev.yml
├── docker-compose.prod.yml
├── package.json                 # npm workspaces root
└── README.md
```

---

## Local Development

### Prerequisites

- **Node.js `22` LTS** and **npm**
- **Docker** (optional for running local PostgreSQL via `docker-compose.dev.yml`; in `NODE_ENV=development` the backend falls back to an in-memory store if PostgreSQL is not running locally)
- A **Clerk** development application

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/rishavo01/Discipline-OS.git
cd Discipline-OS
npm install
npm run hooks:install
```

### 2. Configure Environment Variables & Clerk Dev Keys

```bash
# Option A: Pull development keys via the Clerk CLI (writes git-ignored .env.local)
npx -y clerk@latest auth login
npx -y clerk@latest link --app <your-clerk-app-id>
npx -y clerk@latest env pull

# Option B: Create root .env from the sanitized template
cp .env.example .env
```

Set `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES=http://localhost:5173`, `APP_URL=http://localhost:5173`, `ALLOWED_OWNER_EMAILS`, and `DATABASE_URL` in your git-ignored `.env`. Both workspaces automatically read root `.env` / `.env.local`.

### 3. Generate Prisma Client & Start PostgreSQL (Optional Locally)

```bash
# Start isolated local PostgreSQL (127.0.0.1:5435) + backend container if desired
docker compose -f docker-compose.dev.yml up -d discipline-os-postgres-dev

# Validate schema, generate Prisma Client, and apply migrations
npm run db:validate
npm run db:generate
npm run db:migrate:dev
```

### 4. Run Development Servers

```bash
# Builds @discipline-os/shared and starts backend (:4000) + frontend (:5173) concurrently
npm run dev

# Or run individually:
npm run dev:frontend
npm run dev:backend
```

### 5. Verification Commands

```bash
npm run typecheck      # Build shared package + strict TypeScript checks across backend & frontend
npm run lint           # Oxlint across apps/frontend/src and packages/shared/src
npm test               # Frontend (Vitest + jsdom + fake-indexeddb) & backend (Vitest + Supertest)
npm run security:scan  # Redacted secret scan across repository files
npm run build          # Production build for shared, backend, and frontend PWA
```

---

## Production Deployment

Discipline OS is deployed to a **Contabo Ubuntu VPS** at `/opt/discipline-os` using an isolated Docker Compose stack behind a dedicated Nginx HTTPS reverse proxy:

- **Containers**: `discipline-os-postgres` (PostgreSQL 16, internal bridge network only), `discipline-os-backend` (`127.0.0.1:4005`), and `discipline-os-frontend` (`127.0.0.1:8085`).
- **Persistent Volumes**: Dedicated `discipline-os-pgdata` and `discipline-os-storage` volumes.
- **HTTPS & Reverse Proxy**: Host Nginx with Let's Encrypt TLS (`deploy/nginx/discipline-os.conf`) terminating HTTPS for `https://discipline.rishavsingh.com.np` and proxying `/api/v1/*` to the backend.
- **Clerk Production Instance**: Dedicated `pk_live_*` / `sk_live_*` credentials stored exclusively in `/opt/discipline-os/.env` (`chmod 600`), completely separate from development credentials.

See the full deployment and secrets guides:
- **[Contabo VPS Deployment Guide](docs/VPS-DEPLOYMENT.md)**
- **[Environment Variables & Secrets Security Guide](docs/SECRETS-AND-ENV.md)**

> **Prisma UTF-8 (No BOM) Encoding Note**: During earlier Windows-to-Linux deployment, Prisma failed to parse `migration_lock.toml` / `migration.sql` files saved with a UTF-8 Byte Order Mark (BOM, `0xEF 0xBB 0xBF`). All files under `apps/backend/prisma/` must always be saved as **UTF-8 without BOM**. Avoid Windows PowerShell 5.1 `Set-Content -Encoding UTF8` (which writes a BOM) on Prisma `.sql` or `.toml` files—use UTF-8 without BOM editors or `prisma migrate dev` instead.

---

## Security and Privacy

- **Dual-Layer Access Control**: Clerk instance allowlist enforcement (`allowlist_enabled` + `allowlist_blocklist_enforced_on_sign_in`) combined with backend allowlist validation (`ALLOWED_CLERK_USER_IDS` / `ALLOWED_OWNER_EMAILS`).
- **Protected Backend APIs**: Every `/api/v1/*` route (except `/api/v1/health`) requires a valid Clerk Bearer JWT, validates `Origin` on mutating requests, sets `Cache-Control: no-store`, and fails closed in production if Clerk or PostgreSQL credentials are missing or contain placeholders.
- **Strict Data Ownership**: Every PostgreSQL table and private audio file path is scoped by the authenticated user's internal UUID, with path-traversal protection and authenticated audio downloads.
- **Secret Isolation & Scanning**: Only public `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_API_BASE_URL` reach the frontend bundle; `.gitignore` and `.dockerignore` exclude all `.env*`, `.clerk/`, keys, and backups; pre-commit hooks (`.githooks/pre-commit`) and GitHub Actions (`.github/workflows/secret-scan.yml` + Gitleaks) block accidental leaks.
- **Backups**: Automated PostgreSQL `pg_dump` + private storage archive backups with SHA-256 checksums and isolated temporary-database restore testing via `scripts/backup.sh` and `scripts/restore.sh`.
- **Offline Storage & iOS Screen Time Boundaries**:
  - Offline data cached in browser IndexedDB relies on your device passcode/Face ID—always sign out and reset local data on shared devices.
  - Web apps and PWAs on iOS **cannot** directly block Instagram or read Apple Screen Time usage programmatically. Instagram Reels tracking in Discipline OS uses honest manual check-ins alongside native iOS **Settings → Screen Time → App Limits**.

---

## Roadmap

- Weekly automated progress digest and trend comparisons across 30-day and 90-day challenges.
- Richer voice-recording sync indicators and playback caching for offline IELTS speaking review.
- Exportable weekly accountability reports (Markdown / CSV) for MeroPharma coding and NPR sales pipelines.
- Automated off-site encrypted backup replication via `BACKUP_GPG_RECIPIENT`.

---

## Author

Built and maintained by **Rishav Singh**.

- **Live App**: [https://discipline.rishavsingh.com.np](https://discipline.rishavsingh.com.np)
- **GitHub**: [@rishavo01](https://github.com/rishavo01)

---

## License

No open-source license file is currently included in this repository. All rights reserved by the author unless a `LICENSE` file is explicitly added.
