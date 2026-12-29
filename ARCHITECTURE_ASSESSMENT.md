# Architecture Assessment Report — `developer_timesheet` (TimeTrack)

**Assessment Date:** 2026-12-28 (Baseline: `e35b149`, Merge PR #1 · Updated for **PR #4**: `0e9a930` — commits `28ceb9f`, `5f71cc4`)  
**Role:** Senior Software Architect & Technical Reviewer  
**Scope:** Strictly read-only, evidence-based review of the `developer_timesheet` repository. Sections 1–15 preserve the baseline snapshot at `e35b149`; remediation tracking below reflects **PR #4 (`0e9a930`) only**.

> [!IMPORTANT]
> **PR #4 Update Summary (`0e9a930`)**
>
> - **18 findings resolved** (including both Critical items `F-01` and `F-02`, plus `F-03`, `F-04`, `F-05`_, `F-06`, `F-07`, `F-08`, `F-10`, `F-11`, `F-12`, `F-13`, `F-14`, `F-15`_, `F-16`, `F-18`, `F-23`, and partial `F-21` / `F-25`). Items marked `*` are resolved with minor follow-up caveats documented in Section 16.
> - **Verification after PR #4:** `pnpm typecheck` (`tsc --noEmit`) and `pnpm lint` (`eslint`) both exited `0` with zero errors.
> - **Additional PR #4 hardening not in original findings:** `db/connection-string.ts` SSL mode normalization, auth guard on `GET /api/openapi`, deleted unused `components/ui/sonner.tsx` and stock `public/*.svg`, hardened `lib/api-client.ts`, deduplicated `components/tracking/api-client.ts`, unified `DD-MM-YYYY` date formatting, `ConfirmDialog` in `timer-client.tsx`, and explicit `allowBuilds: false` entries in [pnpm-workspace.yaml](./pnpm-workspace.yaml).
> - **Scope note:** This update tracks **PR #4 changes only** and does not re-audit features added in other PRs.

> [!IMPORTANT]
> **Coverage & Inspection Notes**
>
> - **Fully inspected (100% of executable code):** All **75 source/config files** across `app/`, `components/`, `db/` (including both SQL migrations and `_journal.json`), `lib/`, `server/`, `tests/`, plus root config files ([package.json](./package.json), [next.config.ts](./next.config.ts), [tsconfig.json](./tsconfig.json), [drizzle.config.ts](./drizzle.config.ts), [eslint.config.mjs](./eslint.config.mjs), [components.json](./components.json), [proxy.ts](./proxy.ts), [.env.example](./.env.example), [.gitignore](./.gitignore), [pnpm-workspace.yaml](./pnpm-workspace.yaml), [README.md](./README.md), [TEAM_PLAN.md](./TEAM_PLAN.md)).
> - **Partially inspected / excluded:** [Requirements.md](./Requirements.md) (read lines 1–120 of 1,390 — planning baseline, not runtime code); generated Drizzle snapshots (`db/migrations/meta/*.json`); `pnpm-lock.yaml` (header + diff stat); stock SVG assets in `public/`; generated/ignored directories (`node_modules/`, `.next/`, `.git/`).
> - **Runtime checks executed:** `tsc --noEmit --incremental false` (exit `0`, 0 errors across 74 TS/TSX files), `pnpm lint` (exit `0`, 0 errors), custom static import/cycle/dependency audit scripts.
> - **Not executed:** Live PostgreSQL queries, production build (`next build`), runtime penetration testing, and load testing (no DB connection string or `.env` was present in the workspace, and no files were modified).

---

## 1. Executive Summary

`developer_timesheet` (**TimeTrack**) is an early-stage **modular monolith** built on **Next.js 16.5.3 (App Router)**, **React 19.3.1**, **PostgreSQL + Drizzle ORM 0.45.4**, **Auth.js v5 beta (`next-auth@5.0.0-beta.32`)**, **Tailwind CSS v4.3.3**, and **shadcn/ui (Base UI variant)**.

The application is **~40% built**: authentication, session/RBAC infrastructure, database schema (11 tables across 2 migrations), seed data, app shell, **Projects & Tasks**, and **Members & Holidays** are implemented. Four core business pages (**Live Timer**, **My Week**, **Approvals**, **Reports**) plus CSV export and DB health checks are currently placeholders.

### Overall Health Snapshot _(Updated for PR #4 `0e9a930`)_

| Dimension                      | Baseline (`e35b149`) | After PR #4 (`0e9a930`) | Summary                                                                                                                                                                                                                                                                                                                                                                                 |
| :----------------------------- | :------------------: | :---------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Database & Domain Modeling** |      **Strong**      |       **Strong**        | Composite multi-tenant FKs, check constraints, partial unique indexes, soft deletes, integer seconds, append-only `approval_events`, plus `login_attempts` table (`0002_panoramic_drax.sql`) and SSL URL normalization (`db/connection-string.ts`).                                                                                                                                     |
| **Layering & Modularity**      |       **Good**       |       **Strong**        | Zero circular dependencies and zero runtime layer violations. PR #4 removed dead `projects/actions.ts`, extracted `lib/types/*` (decoupling client UI from `server/`/`db/`) and `server/shared/db-errors.ts`.                                                                                                                                                                           |
| **Security Posture**           |     **Moderate**     |        **Good**         | PR #4 resolved async `scrypt`, `getDayOverrides()` scan, `setDayOverrides()` membership check, transactional last-admin lock, `GET /members` admin guard, URL `membershipId` on password reset, `GET /api/openapi` auth, and DB-backed login rate limiting _(caveat: email-only keying)_.                                                                                               |
| **Consistency & DX**           |  **Needs Cleanup**   |        **Good**         | PR #4 added `error.tsx`/`not-found.tsx` boundaries, RSC `initialMembers`/`initialProjects` pre-loading, React `cache()` auth helpers, `parseJsonBody()`/`parseUuidParam()`, `README.md` setup docs, and deleted unused `ui/sonner.tsx` & `public/*.svg`. Remaining: ESLint v10 peer mismatch, redundant deps, `tasks-drawer.tsx` accessibility, raw `<select>`/`<table>`, hardcoded TZ. |
| **Testing & Observability**    |       **Weak**       |     **Needs Tests**     | `/api/health` now runs a real `SELECT 1` ping (`503` on failure). Automated tests (`tests/` still empty) and structured logging/Sentry remain open.                                                                                                                                                                                                                                     |

---

## 2. Project Overview

- **Product:** Self-reported developer time tracking with weekly timesheet submission, manager/admin approval workflows, public holiday/weekend locks with per-employee overrides, and scoped CSV reporting.
- **Tenant Model:** Single active workspace (`andortech` — AndorTech) in [lib/constants.ts](./lib/constants.ts), backed by a multi-tenant-ready relational schema (`workspace_id` everywhere).
- **Development Stage (verified from git history + source):**
  - **Implemented:** Auth (`/sign-in`), workspace layout & responsive sidebar, DB schema + migrations + seed, **Projects & Tasks** (`/w/[slug]/projects`), **Members & Holidays/Overrides** (`/w/[slug]/admin/members`).
  - **Placeholder / Pending:** **Today / Live Timer** (`/w/[slug]/timer`), **My Week** (`/w/[slug]/timesheet/[weekStart]`), **Approvals** (`/w/[slug]/approvals`), **Reports & CSV Export** (`/w/[slug]/reports`), live `/api/health`.
- **Roles:** Stacked array on `memberships.roles`: `member` (always required), `manager`, `admin`.
- **Package Manager:** `pnpm@12.30.1` pinned in [package.json](./package.json#L56) (with lockfile v9.0).

---

## 3. Technology Stack

| Layer                | Technology / Library                                       | Version (from `package.json`)      | Verified Usage                                                              |
| :------------------- | :--------------------------------------------------------- | :--------------------------------- | :-------------------------------------------------------------------------- |
| Framework            | Next.js (App Router, Turbopack)                            | `16.5.3`                           | Pages, layouts, Route Handlers, `proxy.ts`, `next/font/google`              |
| UI Runtime           | React / React DOM                                          | `19.3.1`                           | RSC + Client Components                                                     |
| Language             | TypeScript                                                 | `^5` (`5.9.3` installed)           | `strict: true`, `moduleResolution: "bundler"`                               |
| Styling              | Tailwind CSS + `@tailwindcss/turbopack` + `tw-animate-css` | `4.3.3` / `1.5.0`                  | CSS-first `@theme inline`, oklch tokens in [globals.css](./app/globals.css) |
| Component Primitives | `@base-ui/react` + `shadcn` (`base-nova` style)            | `^1.10.0` / `^4.24.1`              | `Dialog`, `Tabs`, `Select`, `Button`, `Input`, `Badge`                      |
| Class Utilities      | `cn` _(+ unused `clsx`, `tailwind-merge`)_                 | `^0.5.2`                           | Drop-in compiled merger replacing `clsx` + `tailwind-merge`                 |
| Icons & Toasts       | `lucide-react` / `sonner`                                  | `^1.94.0` / `^2.0.8`               | Icons and top-right toast notifications                                     |
| Database & ORM       | PostgreSQL (`pg`) + Drizzle ORM / Drizzle Kit              | `^8.23.1` / `^0.45.4` / `^0.31.11` | Connection pool, typed schema, SQL migrations                               |
| Authentication       | Auth.js v5 (`next-auth`) Credentials + JWT                 | `5.0.0-beta.32`                    | Email/password via Node `crypto.scrypt`                                     |
| Validation           | Zod                                                        | `^4.6.7`                           | Request/input schemas in `lib/schemas` and `server/auth`                    |
| Date Formatting      | `date-fns`                                                 | `^4.4.0`                           | `format`, `startOfWeek` in `lib/time`                                       |
| Linting              | ESLint + `eslint-config-next`                              | `^10` / `16.5.3`                   | Flat config (`core-web-vitals` + `typescript`)                              |
| Seed Runner          | `tsx` + `dotenv`                                           | `^4.23.16` / `^18.0.10`            | Standalone `db/seed.ts` and `drizzle.config.ts`                             |

**Pre-installed but not yet used (planned for pending modules):** `@auth/drizzle-adapter`, `@date-fns/tz`, `papaparse` (`+ @types/papaparse`), `next-themes` (only imported inside unused [components/ui/sonner.tsx](./components/ui/sonner.tsx)).

---

## 4. Existing Folder Structure

Generated/irrelevant directories excluded from tree: `node_modules/`, `.next/`, `.git/`, `db/migrations/meta/` (JSON snapshots), and `*.tsbuildinfo` / `next-env.d.ts`.

```text
developer_timesheet/
├── app/
│   ├── (auth)/
│   │   └── sign-in/
│   │       └── page.tsx                    # Public sign-in page (Server Component)
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts     # Auth.js GET/POST handlers
│   │   ├── health/route.ts                 # Stub health endpoint (no DB ping yet)
│   │   └── w/[slug]/
│   │       ├── day-overrides/
│   │       │   ├── route.ts                # PUT set overrides for date
│   │       │   └── [overrideId]/route.ts   # DELETE revoke single override
│   │       ├── holidays/
│   │       │   ├── route.ts                # GET holidays+overrides, POST add holiday
│   │       │   └── [holidayId]/route.ts    # DELETE holiday
│   │       ├── members/
│   │       │   ├── route.ts                # GET list members, POST create member
│   │       │   └── [membershipId]/route.ts # PATCH update / toggleStatus / resetPassword
│   │       ├── projects/
│   │       │   ├── route.ts                # GET list w/ tasks, POST create project
│   │       │   └── [projectId]/route.ts    # PATCH update / toggleArchive
│   │       └── tasks/
│   │           ├── route.ts                # POST create task
│   │           └── [taskId]/route.ts       # PATCH update / toggleArchive
│   ├── w/[slug]/
│   │   ├── layout.tsx                      # Auth guard + AppSidebar shell
│   │   ├── loading.tsx                     # Route skeleton
│   │   ├── page.tsx                        # Redirects -> /w/[slug]/timer
│   │   ├── admin/members/page.tsx          # Admin-only Members & Holidays page
│   │   ├── approvals/page.tsx              # Placeholder (manager/admin guarded)
│   │   ├── projects/
│   │   │   ├── actions.ts                  # UNUSED Server Actions (dead code)
│   │   │   └── page.tsx                    # Projects & Tasks page
│   │   ├── reports/page.tsx                # Placeholder
│   │   ├── timer/page.tsx                  # Placeholder
│   │   └── timesheet/[weekStart]/page.tsx  # Placeholder
│   ├── favicon.ico
│   ├── globals.css                         # Tailwind v4 theme + tokens
│   ├── layout.tsx                          # Root HTML, Inter/Geist Mono, Sonner Toaster
│   └── page.tsx                            # Root redirect (/sign-in or /w/andortech/timer)
├── components/
│   ├── auth/
│   │   └── sign-in-form.tsx                # Credentials login form
│   ├── layout/
│   │   ├── .gitkeep
│   │   └── app-sidebar.tsx                 # Responsive desktop sidebar + mobile drawer
│   ├── members/
│   │   ├── holiday-dialogs.tsx             # AddHolidayDialog + UnlockDateDialog
│   │   ├── holidays-tab.tsx                # Public holidays + overrides management
│   │   ├── member-form-dialog.tsx          # Add/Edit member modal
│   │   ├── members-client.tsx              # Container for Members & Holidays tabs
│   │   └── reset-password-dialog.tsx       # Admin password reset modal
│   ├── projects/
│   │   ├── project-form-dialog.tsx         # Create/Edit project modal
│   │   ├── projects-client.tsx             # Container for Projects table & tabs
│   │   └── tasks-drawer.tsx                # Slide-over drawer for project tasks
│   └── ui/                                 # shadcn/ui (Base UI) + 2 custom composites
│       ├── .gitkeep
│       ├── badge.tsx
│       ├── button.tsx
│       ├── card.tsx
│       ├── confirm-dialog.tsx              # Custom reusable confirm modal
│       ├── dialog.tsx
│       ├── input.tsx
│       ├── label.tsx
│       ├── password-input.tsx              # Custom eye-toggle password field
│       ├── select.tsx                      # Currently unused
│       ├── sonner.tsx                      # Currently unused
│       ├── table.tsx                       # Wrapper `Table` unused; subcomponents used
│       ├── tabs.tsx
│       └── textarea.tsx                    # Currently unused
├── db/
│   ├── index.ts                            # `pg.Pool` singleton + Drizzle instance
│   ├── seed.ts                             # Idempotent dev seed script
│   ├── migrations/
│   │   ├── .gitkeep
│   │   ├── 0000_marvelous_white_tiger.sql  # Core 9 tables
│   │   └── 0001_fantastic_sauron.sql       # Holidays + day_entry_overrides
│   └── schema/
│       ├── auth.ts                         # users
│       ├── catalog.ts                      # projects, tasks
│       ├── holidays.ts                     # holidays, day_entry_overrides
│       ├── index.ts                        # Barrel export
│       ├── timesheets.ts                   # timesheets, approval_events
│       ├── tracking.ts                     # active_timers, time_entries
│       └── workspaces.ts                   # workspaces, memberships
├── lib/
│   ├── api-client.ts                       # Client JSON fetch wrapper (`apiJson`)
│   ├── constants.ts                        # DEFAULT_WORKSPACE_SLUG/NAME
│   ├── utils.ts                            # Re-export of `cn`
│   ├── permissions/index.ts                # Pure RBAC predicate functions
│   ├── schemas/index.ts                    # Shared Zod validation schemas
│   └── time/index.ts                       # Pure date/duration helpers
├── public/                                 # Stock Next.js SVG assets (unused)
├── server/
│   ├── auth/
│   │   ├── index.ts                        # NextAuth config, requireUser/Membership, badge count
│   │   └── password.ts                     # scrypt hash & timingSafeEqual verify
│   ├── catalog/
│   │   ├── .gitkeep
│   │   └── service.ts                      # Projects & Tasks CRUD/archive service
│   ├── reporting/.gitkeep                  # Planned for Dev 3
│   ├── shared/
│   │   ├── errors.ts                       # AppError class + error code union
│   │   └── http.ts                         # handleApiError -> NextResponse
│   ├── timesheets/.gitkeep                 # Planned for Dev 2 & Dev 3
│   ├── tracking/.gitkeep                   # Planned for Dev 2
│   └── workspaces/
│       ├── .gitkeep
│       ├── holidays.ts                     # Holidays & day overrides service
│       └── service.ts                      # Members CRUD/password/status service
├── tests/.gitkeep                          # Empty placeholder (no tests yet)
├── .env.example
├── .gitignore
├── AGENTS.md
├── components.json
├── drizzle.config.ts
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── proxy.ts                                # Next.js 16 optimistic route gate
├── README.md
├── Requirements.md
├── TEAM_PLAN.md
└── tsconfig.json
```

---

## 5. Folder-by-Folder Analysis

| Folder                                                            | Purpose & Files                                                                                                        | Owns                                                                                                    | Depends On / Used By                                                                                                                                  | Placement & Standards Assessment                                                                                                                                                                                                                                                           |
| :---------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`app/` (root)**                                                 | Next.js App Router entry (`layout.tsx`, `page.tsx`, `globals.css`, `favicon.ico`)                                      | HTML shell, fonts, global Tailwind v4 theme, toaster, root redirect                                     | Uses `server/auth`, `lib/constants`, `sonner`                                                                                                         | **Appropriate.** Standard App Router layout. Minor: uses raw `sonner` instead of `ui/sonner.tsx`.                                                                                                                                                                                          |
| **`app/(auth)/sign-in/`**                                         | Route-grouped public auth page (`page.tsx`)                                                                            | Redirects signed-in users; mounts `<SignInForm>`                                                        | Uses `components/auth`, `server/auth`, `lib/constants`                                                                                                | **Appropriate.** Clean route group keeps URL at `/sign-in`.                                                                                                                                                                                                                                |
| **`app/api/auth/[...nextauth]/`**                                 | Auth.js catch-all handler (`route.ts`)                                                                                 | Exposes `GET`/`POST` Auth.js endpoints                                                                  | Re-exports from `server/auth`                                                                                                                         | **Appropriate.** Standard thin adapter.                                                                                                                                                                                                                                                    |
| **`app/api/health/`**                                             | Health probe (`route.ts`)                                                                                              | Service liveness JSON                                                                                   | None (stub)                                                                                                                                           | **Appropriate location, incomplete implementation.** Still returns `database: "pending-setup"`.                                                                                                                                                                                            |
| **`app/api/w/[slug]/`**                                           | Workspace-scoped REST API handlers (`projects`, `tasks`, `members`, `holidays`, `day-overrides`)                       | HTTP parsing, `requireMembership`, calling `server/*`, `handleApiError`                                 | Depends on `server/auth`, `server/catalog`, `server/workspaces`, `server/shared/http`; consumed by `components/members/*` and `components/projects/*` | **Mostly appropriate.** Thin handlers, consistent workspace scoping. Weaknesses: action multiplexing in `PATCH`, unvalidated UUID params & `req.json()`, `GET /holidays` couples admin-only overrides with public holidays.                                                                |
| **`app/w/[slug]/`**                                               | Authenticated workspace UI routes, `layout.tsx`, `loading.tsx`, plus unused `projects/actions.ts`                      | Workspace session shell, sidebar counts, route-level RBAC guards                                        | Uses `components/layout`, `components/members`, `components/projects`, `server/auth`, `lib/*`                                                         | **Appropriate except `projects/actions.ts`.** Dead Server Actions duplicate the REST layer and contradict actual runtime architecture.                                                                                                                                                     |
| **`components/auth/`**                                            | `sign-in-form.tsx`                                                                                                     | Credentials login form & safe callback redirect                                                         | Uses `next-auth/react`, `components/ui/*`, `lib/constants`                                                                                            | **Appropriate.** Clean single-component folder.                                                                                                                                                                                                                                            |
| **`components/layout/`**                                          | `app-sidebar.tsx`                                                                                                      | Navigation links, role-filtered menu, pending badge, sign-out                                           | Uses `next-auth/react`, `lib/permissions`, `lib/utils`, `ui/badge`                                                                                    | **Appropriate.** Responsive desktop sidebar + mobile drawer.                                                                                                                                                                                                                               |
| **`components/members/`**                                         | `members-client.tsx`, `member-form-dialog.tsx`, `reset-password-dialog.tsx`, `holidays-tab.tsx`, `holiday-dialogs.tsx` | Admin Members, Roles, Password Reset, Public Holidays, and Day Overrides UI                             | Uses `lib/api-client`, `lib/permissions`, `lib/time`, `components/ui/*`, type-only imports from `server/workspaces/*` and `db/schema`                 | **Good cohesion; minor coupling.** Should keep `holidays` separate or clearly grouped as a sub-feature as it grows. Type-only imports from `server/` should move to shared contracts.                                                                                                      |
| **`components/projects/`**                                        | `projects-client.tsx`, `project-form-dialog.tsx`, `tasks-drawer.tsx`                                                   | Projects list/tabs, create/edit modal, tasks slide-over drawer                                          | Uses `lib/api-client`, `components/ui/*`, type-only imports from `server/catalog/service` and `db/schema`                                             | **Good cohesion; minor coupling.** Same type-only import smell. `tasks-drawer.tsx` duplicates overlay logic instead of using a reusable `Sheet`/`Drawer` primitive.                                                                                                                        |
| **`components/ui/`**                                              | 11 shadcn/Base UI primitives + 2 custom composites (`confirm-dialog.tsx`, `password-input.tsx`)                        | Design-system primitives                                                                                | Uses `@base-ui/react`, `class-variance-authority`, `cn` (mostly) / `@/lib/utils` (`password-input.tsx`)                                               | **Appropriate, slight clutter.** `select.tsx`, `sonner.tsx`, `textarea.tsx` unused; `dialog.tsx` hard-blocks backdrop close globally; custom composites could stay here or live in `components/shared/`.                                                                                   |
| **`db/`**                                                         | `index.ts`, `seed.ts`                                                                                                  | PostgreSQL pool singleton (dev HMR safe), standalone CLI seed                                           | Uses `drizzle-orm`, `pg`, `db/schema`, `lib/constants`, `lib/time`, `server/auth/password`                                                            | **Appropriate.** Well-isolated. Note `seed.ts` duplicates `addDays()` and hardcodes `+05:30`.                                                                                                                                                                                              |
| **`db/schema/`**                                                  | 6 domain schema files + barrel `index.ts`                                                                              | All 11 tables, enums, indexes, check constraints, exported `$inferSelect`/`$inferInsert` types          | Self-contained (zero external app imports)                                                                                                            | **Excellent.** Clean domain split with no circular dependencies.                                                                                                                                                                                                                           |
| **`db/migrations/`**                                              | 2 Drizzle SQL migrations + `meta/`                                                                                     | Reproducible schema evolution                                                                           | Managed by `drizzle-kit`                                                                                                                              | **Appropriate.**                                                                                                                                                                                                                                                                           |
| **`lib/`**                                                        | `api-client.ts`, `constants.ts`, `utils.ts`, `permissions/index.ts`, `schemas/index.ts`, `time/index.ts`               | Pure isomorphic helpers, Zod schemas, RBAC predicates, constants, fetch wrapper                         | Zero upward imports (`server/`, `db/`, `components/`, `app/`)                                                                                         | **Good, slightly mixed conventions.** `utils.ts` is a 1-line re-export of `cn`. `lib/schemas/index.ts` is single-file monolithic (fine at 84 lines, will need splitting once tracking/timesheets/reporting land). `lib/api-client.ts` is client-only fetch helper mixed with pure helpers. |
| **`server/auth/`**                                                | `index.ts`, `password.ts`                                                                                              | Auth.js configuration, `requireUser`, `requireMembership`, `getPendingApprovalsCount`, password hashing | Uses `db`, `lib/constants`, `lib/permissions`, `server/shared/errors`                                                                                 | **Strong isolation** (matches `[C-1]` in `Requirements.md`). `getPendingApprovalsCount` queries `timesheets` directly (acceptable today since `server/timesheets/` is empty, but should move once timesheets service exists).                                                              |
| **`server/catalog/`**                                             | `service.ts`                                                                                                           | Projects & Tasks queries + mutations + PG error translation                                             | Uses `db`, `lib/permissions`, `lib/schemas`, `server/auth`, `server/shared/errors`                                                                    | **Appropriate.** Clean domain service. Duplicate `getPgError`/`isUniqueViolation` should move to `server/shared/`.                                                                                                                                                                         |
| **`server/shared/`**                                              | `errors.ts`, `http.ts`                                                                                                 | Domain `AppError` taxonomy + HTTP JSON error mapper                                                     | Used by all `server/*` services and `app/api/**`                                                                                                      | **Appropriate.** Ideal place for shared DB error helpers (`isUniqueViolation`, `getPgError`) and request parsing helpers (`parseJsonBody`, `parseUuidParam`).                                                                                                                              |
| **`server/workspaces/`**                                          | `service.ts`, `holidays.ts`                                                                                            | Members management, last-admin protection, holidays & day overrides                                     | Uses `db`, `lib/permissions`, `lib/schemas`, `lib/time`, `server/auth`, `server/shared/errors`                                                        | **Appropriate.** Contains 3 real bugs/risks documented in Section 16 (`getDayOverrides` full scan, `setDayOverrides` missing membership check, non-atomic last-admin check).                                                                                                               |
| **`server/reporting/`, `server/timesheets/`, `server/tracking/`** | `.gitkeep` only                                                                                                        | Reserved domain modules per `TEAM_PLAN.md`                                                              | None yet                                                                                                                                              | **Appropriate scaffolding** for parallel 3-dev work.                                                                                                                                                                                                                                       |
| **`public/`**                                                     | 5 default `create-next-app` SVGs                                                                                       | Static assets                                                                                           | Unused anywhere                                                                                                                                       | **Minor clutter.**                                                                                                                                                                                                                                                                         |
| **`tests/`**                                                      | `.gitkeep` only                                                                                                        | Future automated test suite                                                                             | None yet                                                                                                                                              | **Placeholder.**                                                                                                                                                                                                                                                                           |

---

## 6. Application Architecture

### Architecture Style: **Modular Monolith (Next.js App Router)**

Evidence from source code:

- **Single deployable unit:** Next.js serves SSR pages, static assets, Auth.js endpoints, and JSON API Route Handlers from one repo and one `package.json`.
- **Single PostgreSQL database:** Shared connection pool in [db/index.ts](./db/index.ts), single schema barrel in [db/schema/index.ts](./db/schema/index.ts).
- **Clear vertical domain modules inside `server/`:** `auth`, `catalog`, `workspaces`, with reserved slots for `tracking`, `timesheets`, and `reporting` — designed for future extraction if ever needed, without premature microservices overhead.
- **No external services/queues yet:** No Redis, message broker, cron jobs, or third-party SDKs wired.

```mermaid
flowchart TB
  subgraph Client["Browser (Client Components)"]
    UI["components/auth, layout, members, projects, ui"]
    APIClient["lib/api-client.ts (apiJson)"]
    NextAuthClient["next-auth/react (signIn / signOut)"]
  end

  subgraph Edge["Request Gate"]
    Proxy["proxy.ts (cookie check only -> /sign-in)"]
  end

  subgraph Server["Next.js Server Runtime"]
    Pages["app/w/[slug]/**/page.tsx & layout.tsx (RSC)"]
    Routes["app/api/w/[slug]/**/route.ts (REST JSON)"]
    AuthAPI["app/api/auth/[...nextauth]/route.ts"]
    DeadSA["app/w/[slug]/projects/actions.ts (UNUSED)"]

    subgraph Domain["server/ (server-only)"]
      Auth["server/auth (NextAuth, requireMembership, password)"]
      Catalog["server/catalog/service.ts"]
      Workspaces["server/workspaces (service.ts, holidays.ts)"]
      Shared["server/shared (errors.ts, http.ts)"]
    end
  end

  subgraph Pure["Shared Pure Layer (lib/)"]
    Lib["permissions, schemas (Zod), time, constants, utils"]
  end

  subgraph Data["PostgreSQL (Drizzle ORM)"]
    DB["db/index.ts + db/schema/* (11 tables)"]
  end

  Proxy --> Pages
  UI --> APIClient --> Routes
  UI --> NextAuthClient --> AuthAPI
  Pages --> Auth
  Routes --> Auth
  Routes --> Catalog
  Routes --> Workspaces
  Routes --> Shared
  AuthAPI --> Auth
  Auth --> DB
  Catalog --> DB
  Workspaces --> DB
  Catalog --> Lib
  Workspaces --> Lib
  UI -. "type-only imports (coupling)" .-> Catalog
  UI -. "type-only imports (coupling)" .-> Workspaces
  UI --> Lib
```

### Layer Communication Rules (Verified)

- `lib/` → zero internal upward imports (**clean**).
- `db/schema/` → zero imports outside `db/schema/` (**clean**).
- `components/` → zero **value** imports from `server/` or `db/` (**clean**); **8 files** have **type-only** imports from `server/` or `db/schema/` (**coupling risk**).
- **Circular dependencies:** `0` value cycles, `0` type-only cycles across all 75 files.

---

## 7. Business Module Analysis

| Module                            |                Status                | Entry Points (Pages / APIs)                                                                                                                                                                                                                                                                                                                                | UI Components                                                                                                                                                                                                     | Service Layer                                                                                       | Validation / Rules                                                                                                                                                               | Shared Dependencies                                                                                  |
| :-------------------------------- | :----------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| **Auth & Session**                |           **Implemented**            | [app/page.tsx](./app/page.tsx), [sign-in/page.tsx](<./app/(auth)/sign-in/page.tsx>), [nextauth route](./app/api/auth/[...nextauth]/route.ts), [proxy.ts](./proxy.ts)                                                                                                                                                                                       | [sign-in-form.tsx](./components/auth/sign-in-form.tsx)                                                                                                                                                            | [server/auth/index.ts](./server/auth/index.ts), [password.ts](./server/auth/password.ts)            | Credentials Zod schema, active membership check in default workspace, fresh DB lookup in `requireMembership`, open-redirect guard                                                | `db/schema`, `lib/constants`, `lib/permissions`, `server/shared/errors`                              |
| **Projects & Tasks (Catalog)**    |           **Implemented**            | [projects/page.tsx](./app/w/[slug]/projects/page.tsx), [api/projects](./app/api/w/[slug]/projects/route.ts), [api/projects/[id]](./app/api/w/[slug]/projects/[projectId]/route.ts), [api/tasks](./app/api/w/[slug]/tasks/route.ts), [api/tasks/[id]](./app/api/w/[slug]/tasks/[taskId]/route.ts) _(+ dead `actions.ts`)_                                   | [projects-client.tsx](./components/projects/projects-client.tsx), [project-form-dialog.tsx](./components/projects/project-form-dialog.tsx), [tasks-drawer.tsx](./components/projects/tasks-drawer.tsx)            | [server/catalog/service.ts](./server/catalog/service.ts)                                            | `canManageProjects` (`manager`/`admin`), unique active name (case-insensitive), unique code, soft archive/restore, block editing archived project                                | `lib/schemas`, `lib/api-client`, `ui/confirm-dialog`, `ui/dialog`, `ui/tabs`, `ui/table`             |
| **Members & Roles**               |           **Implemented**            | [admin/members/page.tsx](./app/w/[slug]/admin/members/page.tsx), [api/members](./app/api/w/[slug]/members/route.ts), [api/members/[id]](./app/api/w/[slug]/members/[membershipId]/route.ts)                                                                                                                                                                | [members-client.tsx](./components/members/members-client.tsx), [member-form-dialog.tsx](./components/members/member-form-dialog.tsx), [reset-password-dialog.tsx](./components/members/reset-password-dialog.tsx) | [server/workspaces/service.ts](./server/workspaces/service.ts)                                      | `canManageMembers` (`admin` only), `member` role always present, valid active manager/admin approver, no self-approver, no self-deactivation, last-admin protection (non-atomic) | `server/auth/password`, `lib/schemas`, `lib/api-client`, `ui/confirm-dialog`, `ui/password-input`    |
| **Holidays & Day Overrides**      | **Implemented** (sub-tab of Members) | Same page ([admin/members/page.tsx](./app/w/[slug]/admin/members/page.tsx)), [api/holidays](./app/api/w/[slug]/holidays/route.ts), [api/holidays/[id]](./app/api/w/[slug]/holidays/[holidayId]/route.ts), [api/day-overrides](./app/api/w/[slug]/day-overrides/route.ts), [api/day-overrides/[id]](./app/api/w/[slug]/day-overrides/[overrideId]/route.ts) | [holidays-tab.tsx](./components/members/holidays-tab.tsx), [holiday-dialogs.tsx](./components/members/holiday-dialogs.tsx)                                                                                        | [server/workspaces/holidays.ts](./server/workspaces/holidays.ts)                                    | `admin` only for mutations & reading overrides; override allowed only on weekend or holiday; replaces all overrides for a date in a transaction                                  | `lib/time` (`isWeekend`, `formatDateDDMMYYYY`), `lib/schemas`, `lib/api-client`, `ui/confirm-dialog` |
| **Live Timer & Time Entries**     |           **Schema only**            | [timer/page.tsx](./app/w/[slug]/timer/page.tsx) (placeholder)                                                                                                                                                                                                                                                                                              | None                                                                                                                                                                                                              | `server/tracking/` empty                                                                            | `active_timers` PK = `user_id` enforces 1 running timer; `time_entries` enforces `1..86400s` & start/end pair                                                                    | Schema in [tracking.ts](./db/schema/tracking.ts)                                                     |
| **Weekly Timesheets & Approvals** |           **Schema only**            | [timesheet/[weekStart]/page.tsx](./app/w/[slug]/timesheet/[weekStart]/page.tsx), [approvals/page.tsx](./app/w/[slug]/approvals/page.tsx) (placeholders)                                                                                                                                                                                                    | None _(badge count in sidebar is live)_                                                                                                                                                                           | `server/timesheets/` empty; badge query sits in [server/auth/index.ts](./server/auth/index.ts#L171) | `timesheets` status enum + append-only `approval_events`; `rejectTimesheetSchema` already exists in `lib/schemas`                                                                | Schema in [timesheets.ts](./db/schema/timesheets.ts)                                                 |
| **Reports & CSV Export**          |           **Placeholder**            | [reports/page.tsx](./app/w/[slug]/reports/page.tsx)                                                                                                                                                                                                                                                                                                        | None                                                                                                                                                                                                              | `server/reporting/` empty                                                                           | `papaparse` installed, not yet wired                                                                                                                                             | Planned                                                                                              |

### Duplicated Patterns Across Existing Modules

1. **PostgreSQL error inspection:** `getPgError` / `isUniqueViolation` duplicated in [server/catalog/service.ts](./server/catalog/service.ts#L29-L60) and [server/workspaces/holidays.ts](./server/workspaces/holidays.ts#L31-L39).
2. **Sticky-header scrollable table shell:** Duplicated verbatim in [members-client.tsx](./components/members/members-client.tsx#L175-L189), [projects-client.tsx](./components/projects/projects-client.tsx#L172-L183), and [holidays-tab.tsx](./components/members/holidays-tab.tsx#L97-L108) (each hand-writes `<table className="w-full caption-bottom text-sm">` bypassing `<Table>`).
3. **API handler boilerplate:** Every handler repeats `try { const { slug } = await context.params; const ctx = await requireMembership(slug); ... } catch (err) { return handleApiError(err); }`.
4. **Role/status badge styling:** Hardcoded Tailwind pill colors (`border-emerald-300 bg-emerald-50 text-emerald-700`, `border-blue-300 bg-blue-50 text-blue-700`, `border-amber-300 bg-amber-50 text-amber-800`) repeated across 4 components.

---

## 8. Component Architecture

- **Server vs. Client Split:**
  - Server Components handle auth redirects and layout chrome ([app/w/[slug]/layout.tsx](./app/w/[slug]/layout.tsx), [admin/members/page.tsx](./app/w/[slug]/admin/members/page.tsx), [projects/page.tsx](./app/w/[slug]/projects/page.tsx)).
  - **Missed RSC opportunity:** Neither `admin/members/page.tsx` nor `projects/page.tsx` pre-fetches initial data on the server — they delegate immediately to `"use client"` shells (`MembersClient`, `ProjectsClient`) that show skeletons and fetch `/api/w/[slug]/...`.
- **Modal Reset Pattern (Good):** Uses `key` props on dialogs (`key={`${modalOpen}-${editingProject?.id ?? "new"}`}`) to reset local form state cleanly without `useEffect` state syncing.
- **UI Primitive Quirks:**
  - [components/ui/dialog.tsx](./components/ui/dialog.tsx#L10-L23) globally disables outside-click closing (`if (!open && eventDetails?.reason === "outside-press") return`). This surprises developers and hurts UX on read-only/simple confirm dialogs; it should be an opt-in prop (`preventOutsideClose`).
  - [components/projects/tasks-drawer.tsx](./components/projects/tasks-drawer.tsx#L100-L102) rolls a manual overlay with no backdrop click-to-close, no `Escape` handler, no `role="dialog"`/`aria-modal`, and no focus trap.
  - [components/members/member-form-dialog.tsx](./components/members/member-form-dialog.tsx#L194-L210) renders a raw `<select>` instead of the installed [components/ui/select.tsx](./components/ui/select.tsx).
  - [components/ui/sonner.tsx](./components/ui/sonner.tsx) is dead code; [app/layout.tsx](./app/layout.tsx#L3) imports `Toaster` directly from `"sonner"`, and `next-themes` `ThemeProvider` is never mounted.

---

## 9. API and Data Flow

### Actual Runtime Flow (Projects / Members / Holidays)

```mermaid
sequenceDiagram
  actor U as Browser User
  participant P as proxy.ts
  participant L as app/w/[slug]/layout.tsx (RSC)
  participant Page as page.tsx (RSC)
  participant C as *Client.tsx ("use client")
  participant API as /api/w/[slug]/** (Route Handler)
  participant Auth as server/auth/requireMembership
  participant Svc as server/*/service.ts
  participant DB as PostgreSQL (Drizzle)

  U->>P: GET /w/andortech/projects
  P-->>U: Cookie missing? 307 /sign-in
  P->>L: Cookie present (optimistic pass)
  L->>Auth: requireMembership(slug)
  Auth->>DB: SELECT user + membership + workspace
  L->>Auth: getPendingApprovalsCount(ctx)
  L->>Page: Render AppSidebar + children
  Page->>Auth: requireMembership(slug) (2nd DB query!)
  Page-->>U: HTML shell (loading skeleton)
  U->>C: Hydrate + useEffect
  C->>API: fetch GET /api/w/andortech/projects
  API->>Auth: requireMembership(slug) (3rd DB query!)
  API->>Svc: getProjectsWithTasks(ctx)
  Svc->>DB: Promise.all([projects, tasks])
  API-->>C: 200 { projects }
  C-->>U: Render table
```

Notice **3 separate `requireMembership` DB round-trips** (6 queries: user + membership/workspace × 3) occur on a single hard page load of `/w/andortech/projects` or `/w/andortech/admin/members`, because `requireMembership` is not wrapped in React's per-request `cache()`, and the initial data fetch happens client-side after hydration.

### Error Handling Flow

- Services throw `AppError(code, httpStatus, message, details)`.
- API handlers catch and delegate to [handleApiError](./server/shared/http.ts): returns structured `{ error: { code, message, details? } }` for `AppError`, and logs + returns `500 INTERNAL` for unknown errors.
- Client components call [apiJson](./lib/api-client.ts), which parses JSON and throws `new Error(data.error?.message ?? "Request failed.")`.
- **Gap in `apiJson`:** If a proxy/server returns an HTML error page or empty response (e.g., `502`/`504` or `204`), `await res.json()` throws an opaque JSON syntax error instead of a clean HTTP error.
- **Gap in Route Handlers:** Malformed JSON bodies (`req.json()`) and invalid UUID path params hit Postgres `22P02` / `SyntaxError` → `500 INTERNAL` instead of `400`/`422`.

---

## 10. State Management

- **Server State:** No query/cache library (no React Query / SWR). Client containers (`MembersClient`, `ProjectsClient`) store fetched arrays in local `useState` and manually re-fetch full lists (`loadAll()`, `loadProjects()`) after every mutation.
  - Note: after mutating projects or members, `router.refresh()` is never called — fine today since sidebar only shows `pendingApprovalsCount`, though when Timer/Approvals land, sidebar badges will go stale unless revalidated.
- **URL State:** Only dynamic route params (`[slug]`, `[weekStart]`) and `callbackUrl` on `/sign-in`. Active tabs (`active`/`archived`, `members`/`holidays`) live in component `useState`, so refreshing resets tab selection.
- **Global Client State:** None (no Context/Zustand/Redux). Appropriate for the current app size — keep it that way unless live timer cross-page sync requires a lightweight shared context or polling hook.
- **Auth State:** Stateless Auth.js JWT cookie (`strategy: "jwt"`, 30-day `maxAge`), containing only `token.sub = user.id`; fresh roles/status are fetched from PostgreSQL on every request.

---

## 11. Routing Architecture

| Route                             | Auth Gate                                 | Role Guard                                                  | Implementation Status |
| :-------------------------------- | :---------------------------------------- | :---------------------------------------------------------- | :-------------------- |
| `/`                               | None (server redirect)                    | Authenticated → `/w/andortech/timer`, else → `/sign-in`     | Live                  |
| `/sign-in`                        | Public (signed-in → `/w/andortech/timer`) | Public                                                      | Live                  |
| `/w/[slug]`                       | `proxy.ts` + `layout.tsx`                 | Redirects → `/w/[slug]/timer`                               | Live                  |
| `/w/[slug]/timer`                 | `proxy.ts` + `layout.tsx`                 | Any active member _(no page-level `requireMembership` yet)_ | Placeholder           |
| `/w/[slug]/timesheet/[weekStart]` | `proxy.ts` + `layout.tsx`                 | Any active member _(no page-level `requireMembership` yet)_ | Placeholder           |
| `/w/[slug]/projects`              | `proxy.ts` + `layout.tsx` + page          | All view; `manager`/`admin` edit                            | Live                  |
| `/w/[slug]/approvals`             | `proxy.ts` + `layout.tsx` + page          | `manager`/`admin` (else redirect to `/timer`)               | Placeholder           |
| `/w/[slug]/reports`               | `proxy.ts` + `layout.tsx`                 | Any active member _(no page-level `requireMembership` yet)_ | Placeholder           |
| `/w/[slug]/admin/members`         | `proxy.ts` + `layout.tsx` + page          | `admin` only (else redirect to `/timer`)                    | Live                  |

**Subtle Routing Issue:** In [app/w/[slug]/layout.tsx](./app/w/[slug]/layout.tsx#L20-L24), `catch` swallows _all_ errors (including `FORBIDDEN` and database outages) and redirects to `/sign-in?callbackUrl=...`. If an authenticated user visits an unauthorized workspace slug (e.g., `/w/other/timer`), they bounce `/w/other/timer` → `/sign-in` → `/w/andortech/timer` silently; if the DB goes down, they get stuck in a redirect loop between `/sign-in` and `/w/andortech/timer` because `/sign-in` checks the JWT cookie without hitting the DB!

---

## 12. Dependency Analysis

### Unused / Redundant Packages (Verified via Repo-Wide Import Scan)

| Package                                                                             | Section           | Status                        | Evidence / Recommendation                                                                                                                                          |
| :---------------------------------------------------------------------------------- | :---------------- | :---------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clsx` (`^2.1.1`)                                                                   | `dependencies`    | **Redundant**                 | 0 imports. `cn@0.5.2` explicitly replaces `clsx + tailwind-merge` (per `node_modules/cn/package.json`). Remove once confirmed unneeded by shadcn CLI.              |
| `tailwind-merge` (`^3.7.3`)                                                         | `dependencies`    | **Redundant**                 | 0 imports. Same reason as `clsx`.                                                                                                                                  |
| `next-themes` (`^0.4.6`)                                                            | `dependencies`    | **Effectively unused**        | Only imported inside unused [components/ui/sonner.tsx](./components/ui/sonner.tsx). Either wire `ThemeProvider` + `ui/sonner` (if dark mode is planned) or remove. |
| `@auth/drizzle-adapter` (`^1.11.3`)                                                 | `dependencies`    | **Unused (planned/optional)** | 0 imports. Auth uses Credentials + JWT only; keep only if OAuth/magic links are imminent.                                                                          |
| `@date-fns/tz` (`^1.5.0`)                                                           | `dependencies`    | **Unused (upcoming)**         | 0 imports. Needed soon by Dev 2 for workspace-TZ date math (`Asia/Kolkata`).                                                                                       |
| `papaparse` (`^5.7.2`) + `@types/papaparse`                                         | `deps`/`devDeps`  | **Unused (upcoming)**         | 0 imports. Explicitly planned for Dev 3 CSV export.                                                                                                                |
| `react-dom` (`19.3.1`)                                                              | `dependencies`    | Required runtime peer         | Not directly imported in app code (expected for Next.js). Keep.                                                                                                    |
| `tsx`, `typescript`, `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom` | `devDependencies` | Required toolchain            | Used by `db:seed` / `typecheck` / TS compiler (expected no source import). Keep.                                                                                   |

### Dependency Health & Config Notes

- **Beta dependency:** `next-auth@5.0.0-beta.32` (tracked as `[D-01]` in `Requirements.md`). Isolated cleanly inside [server/auth/index.ts](./server/auth/index.ts).
- **ESLint v10 peer mismatch (confirmed via `pnpm peers check`):** `eslint@10.17.0` is installed, while `eslint-plugin-import@2.32.0`, `eslint-plugin-jsx-a11y@6.10.2`, and `eslint-plugin-react@7.37.5` (via `eslint-config-next`) declare ESLint `<= 9`. `pnpm lint` currently exits `0`, but pinning `eslint` to `^9` eliminates hidden incompatibility risk until `eslint-config-next` upgrades those plugins.
- **Transitive deprecations:** `drizzle-kit@0.31.11` pulls deprecated `@esbuild-kit/esm-loader@2.6.5` and `@esbuild-kit/core-utils@3.3.2` (dev-only; monitor for Drizzle Kit upgrade).
- **Corepack compatibility:** `package.json` pins `"packageManager": "pnpm@12.30.1"`, which requires Corepack newer than `0.33.0` (Node 22.18 bundled version looks for `bin/pnpm.cjs` instead of `bin/pnpm.mjs`). Document in `README.md`.
- **No formatting / git-hook / test scripts:** `package.json` has `lint` and `typecheck`, but no `format`, `test`, or `test:e2e`.

---

## 13. Code Quality Assessment

### Strengths

- **Strict TypeScript (`5.9.3`):** Zero errors with `strict: true`, zero `any` abuses in application code, clean discriminated union (`ActionResult`) and explicit `AppErrorCode` union.
- **Readable, cohesive service functions:** Short, well-named functions with explicit `assertCanManage`/`assertAdmin` guards at the top.
- **Idempotent seed script:** Safe to re-run, blocks `NODE_ENV === "production"`, reads password from env.
- **Zero circular dependencies** across the entire repository.
- **Clean database invariants:** Composite FKs prevent cross-workspace or cross-project task mismatch at the DB level — not just in application code.

### Weaknesses

- **Inconsistent mutation architecture:** `TEAM_PLAN.md` specifies Server Actions; [app/w/[slug]/projects/actions.ts](./app/w/[slug]/projects/actions.ts) exists unused while all live UI calls REST JSON endpoints via `apiJson`.
- **Unused `version` columns:** All core mutable tables (`workspaces`, `memberships`, `projects`, `tasks`, `timesheets`, `active_timers`, `time_entries`) define `version` for optimistic locking, yet zero existing update/archive mutations check or increment `version`.
- **Validation split between schema & service:** `setDayOverridesSchema` allows `userIds: []`, then `setDayOverrides()` rejects empty arrays in code. `createProjectSchema` allows empty string `code` / `clientName` (`optional().or(z.literal(""))`), forcing manual `|| null` coercion in every service.
- **Inconsistent `cn` import paths:** 10 `components/ui/*` files import from `"cn"`; 5 files (`password-input.tsx`, `app-sidebar.tsx`, `members-client.tsx`, `projects-client.tsx`, `tasks-drawer.tsx`) import from `"@/lib/utils"`.
- **Hardcoded timezone/defaults:** `createMember()` hardcodes `timeZone: "Asia/Kolkata"` instead of copying the workspace's `timeZone`; [holidays-tab.tsx](./components/members/holidays-tab.tsx#L168) uses UTC `new Date().toISOString().slice(0, 10)` for the default unlock date.
- **Minor functional bug:** `createMember()` in [server/workspaces/service.ts](./server/workspaces/service.ts#L194) always returns `approverName: null` even when an approver was assigned (masked in UI by immediately re-fetching the whole member list).
- **Empty `README.md`:** Contains only `# developer_timesheet` — no onboarding steps, env setup, or Corepack/pnpm notes.
- **Dead exports/schemas:** `hasRole` (`lib/permissions`), `formatSecondsToHHMM` / `formatSecondsToHours` (`lib/time`), `timesheetStatusSchema` / `rejectTimesheetSchema` (`lib/schemas`) are unused today (though clearly staged for pending pages).

---

## 14. Security Review

### Verified Good Practices

- `server-only` guards in [db/index.ts](./db/index.ts), [server/auth/index.ts](./server/auth/index.ts), [server/catalog/service.ts](./server/catalog/service.ts), [server/workspaces/service.ts](./server/workspaces/service.ts), and [server/workspaces/holidays.ts](./server/workspaces/holidays.ts).
- Random 16-byte salt + `scrypt` + `timingSafeEqual` in [server/auth/password.ts](./server/auth/password.ts).
- Fresh PostgreSQL membership/role/status verification in `requireMembership()` on every API/server check (deactivated users blocked immediately).
- Safe relative-path `callbackUrl` check preventing open redirects in [sign-in-form.tsx](./components/auth/sign-in-form.tsx#L20-L26).
- HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) in [next.config.ts](./next.config.ts).
- Parameterized Drizzle queries everywhere (no raw string-interpolated SQL).
- No secrets committed; `.env` is properly in `.gitignore`.

### Security Findings & Gaps

|  Severity  | Finding                                                            | Evidence                                                                                                                                                                  | Risk & Fix                                                                                                                                                                                                                                                                                                 |
| :--------: | :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  **High**  | **No brute-force / rate limiting on sign-in**                      | [server/auth/index.ts](./server/auth/index.ts#L45-L84) (`RATE_LIMITED` exists in `errors.ts` but unused)                                                                  | Credentials endpoint allows unlimited password guesses. Add IP + email rate limiting (e.g., Upstash Redis / Postgres counter / edge limiter) before production.                                                                                                                                            |
|  **High**  | **Missing workspace membership validation in `setDayOverrides()`** | [server/workspaces/holidays.ts](./server/workspaces/holidays.ts#L186-L207)                                                                                                | Accepts arbitrary UUIDs in `userIds` without checking active membership in `ctx.workspaceId`. In multi-workspace mode, an admin could create override rows targeting users from another workspace (or hit FK `23503` → `500`). Validate all `userIds` belong to active `memberships` in `ctx.workspaceId`. |
|  **High**  | **Full cross-workspace `users` table scan in `getDayOverrides()`** | [server/workspaces/holidays.ts](./server/workspaces/holidays.ts#L118-L120)                                                                                                | Loads **every user row in the entire database** (`name`, `email`) into Node memory without a workspace/ID filter. Replace with a SQL `innerJoin` / `inArray` limited to override user IDs within `ctx.workspaceId`.                                                                                        |
| **Medium** | **Unrestricted `GET /api/w/[slug]/members` PII exposure**          | [app/api/w/[slug]/members/route.ts](./app/api/w/[slug]/members/route.ts#L6-L18)                                                                                           | Any `member` can retrieve all colleagues' emails, role arrays, status, and approver hierarchy. Either restrict full fields to `admin`/`manager` or return a minimal DTO for standard members.                                                                                                              |
| **Medium** | **Path `membershipId` ignored on password reset**                  | [app/api/w/[slug]/members/[membershipId]/route.ts](./app/api/w/[slug]/members/[membershipId]/route.ts#L24-L30)                                                            | `PATCH /members/:membershipId` with `action: "resetPassword"` reads `body.userId` instead of deriving `userId` from the `:membershipId` in the URL path. Derive `userId` strictly from the verified membership row.                                                                                        |
| **Medium** | **No password-change-invalidates-JWT mechanism**                   | [server/auth/index.ts](./server/auth/index.ts#L30-L33)                                                                                                                    | 30-day JWT stays valid after an admin resets a compromised user's password (deactivation _is_ checked on every request, password reset is _not_). Add a `passwordChangedAt` or `tokenVersion` check in `requireUser()` if session revocation on reset is required.                                         |
| **Medium** | **Missing CSP & HSTS headers**                                     | [next.config.ts](./next.config.ts#L3-L8)                                                                                                                                  | Add `Strict-Transport-Security` (production HTTPS) and a compatible `Content-Security-Policy`.                                                                                                                                                                                                             |
|  **Low**   | **Auth error messaging & timing (minor)**                          | [server/auth/index.ts](./server/auth/index.ts#L61-L62)                                                                                                                    | Unknown email returns immediately without running `scrypt`, enabling slight user-enumeration timing difference. Run a dummy hash check when user is missing (if threat model warrants).                                                                                                                    |
|  **Low**   | **Upcoming page routes lack page-level auth**                      | [timer/page.tsx](./app/w/[slug]/timer/page.tsx), [timesheet/page.tsx](./app/w/[slug]/timesheet/[weekStart]/page.tsx), [reports/page.tsx](./app/w/[slug]/reports/page.tsx) | Always call `requireMembership(slug)` inside every page/handler/action (do not rely solely on `layout.tsx`, which Next.js does not re-run on every soft navigation).                                                                                                                                       |
|  **Low**   | **`trustHost: true` in Auth.js**                                   | [server/auth/index.ts](./server/auth/index.ts#L37)                                                                                                                        | Safe behind Vercel/trusted reverse proxy; confirm proxy strips forged `X-Forwarded-Host` headers when self-hosting.                                                                                                                                                                                        |

---

## 15. Performance Assessment

1. **Confirmed — Synchronous `scryptSync` blocks the Node.js event loop** ([server/auth/password.ts](./server/auth/password.ts#L8-L26)): Each login, member creation, or password reset blocks the single JS thread (~50–150 ms+ per call under load). Switch to async `crypto.scrypt` via `promisify`.
2. **Confirmed — Full `users` table scan in `getDayOverrides()`** ([server/workspaces/holidays.ts](./server/workspaces/holidays.ts#L118-L120)): O(total users across all workspaces) memory & query cost on every Holidays tab load.
3. **Confirmed — Redundant auth DB round-trips per page load:** `requireMembership()` is uncached per request, causing 2–3 duplicate user + membership/workspace queries per hard load (layout + page + client API fetch). Wrapping `requireMembership` / `requireUser` in React `cache()` collapses RSC duplicate lookups immediately.
4. **Confirmed — Client-side fetch waterfalls:** `admin/members/page.tsx` and `projects/page.tsx` render shells and wait for JS hydration before firing `fetch('/api/w/...')`. Pre-loading data inside the RSC page eliminates the extra RTT and initial skeleton flash.
5. **Confirmed — In-memory role filtering in `countOtherActiveAdmins()`** ([server/workspaces/service.ts](./server/workspaces/service.ts#L37-L51)): Fetches all active memberships in the workspace just to count admins in JS. Use SQL `count()` with `'admin' = ANY(roles)`.
6. **Potential Risk — Missing `max` pool config / serverless tuning** ([db/index.ts](./db/index.ts#L10-L13)): `new Pool({ connectionString })` uses default pool settings (`max: 10`). On Neon + serverless deployments (multiple instances), verify pooled connection string usage (`-pooler`) and set appropriate `max` / `idleTimeoutMillis` / `connectionTimeoutMillis`.
7. **Potential Risk — Unbounded list queries:** `getMembers`, `getProjectsWithTasks`, `getHolidays`, and `getDayOverrides` have no pagination (fine for 5–50 employees; revisit before scaling past hundreds).
8. **Potential Risk — Missing `aria-live`/abort handling:** Client `useEffect` fetches use a `cancelled` boolean (good!) rather than `AbortController`, so superseded requests still finish downloading.

---

## 16. Architectural Issues and Risks

### Finding Status Tracker _(Updated for PR #4 `0e9a930`)_

| ID | Baseline Severity | Status (PR #4) | Location | Problem | Resolution / Remaining Action | Complexity |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **F-01** | **Critical** | **✅ Fixed (PR #4)** | [server/auth/password.ts](./server/auth/password.ts) | Used synchronous `scryptSync` on the request path. | Switched to `promisify(scrypt)` and `await` in callers (`authorize`, `createMember`, `resetMemberPassword`, `seed`). | Low |
| **F-02** | **Critical** | **✅ Fixed (PR #4)** | [server/workspaces/holidays.ts](./server/workspaces/holidays.ts) | `getDayOverrides()` fetched the entire `users` table with zero filter. | Now filters with `inArray(users.id, relevantUserIds)`. | Low |
| **F-03** | **High** | **✅ Fixed (PR #4)** | [server/workspaces/holidays.ts](./server/workspaces/holidays.ts) | `setDayOverrides()` did not verify `userIds` were active members of `ctx.workspaceId`. | Now queries active `memberships` in `ctx.workspaceId` and rejects unknown/inactive IDs with `422`. | Low |
| **F-04** | **High** | **✅ Fixed (PR #4)** | [server/workspaces/service.ts](./server/workspaces/service.ts) | Last-admin protection ran check-then-update outside a transaction/lock. | Wrapped in `db.transaction` with `.for("update")` row lock + SQL `'admin' = ANY(roles)` in `assertAnotherActiveAdminExists()`. | Medium |
| **F-05** | **High** | **⚠️ Fixed w/ Caveat (PR #4)** | [server/auth/index.ts](./server/auth/index.ts), [server/shared/rate-limit.ts](./server/shared/rate-limit.ts) | No rate limiting on Credentials login. | Added PostgreSQL-backed `login_attempts` table (`0002_panoramic_drax.sql`) — 10 attempts / 15 min. **Caveat:** keyed only by `email` (targeted lockout DoS risk for a known email) and expired rows are only cleaned up when that email retries. Consider IP+email keying and periodic pruning. | Medium |
| **F-06** | **High** | **❌ Open (Correction)** | [app/w/[slug]/projects/actions.ts](./app/w/[slug]/projects/actions.ts), `timer/actions.ts`, `timesheet/[weekStart]/actions.ts` | 3 unused Server Action files (`timer`/`timesheet` also lack `try/catch`); mixed REST API vs Server Actions (`approvals/actions.ts` is active). *(Earlier note mistakenly marked deleted due to PowerShell `[slug]` wildcard.)* | Pick one transport (REST APIs recommended) and delete the 3 dead `actions.ts` files. | Low |
| **F-07** | **High** | **✅ Fixed (PR #4)** | [app/api/w/[slug]/holidays/route.ts](./app/api/w/[slug]/holidays/route.ts), [day-overrides/route.ts](./app/api/w/[slug]/day-overrides/route.ts) | `GET /holidays` called admin-only `getDayOverrides(ctx)` unconditionally. | Split into `GET /holidays` (members) and `GET /day-overrides` (admin); lazy-loaded in `MembersClient` on tab switch. | Low |
| **F-08** | **High** | **✅ Fixed (PR #4)** | `app/api/w/[slug]/**/route.ts`, [server/shared/http.ts](./server/shared/http.ts) | Unvalidated `req.json()` and unvalidated dynamic UUID path params. | Added `parseJsonBody()` and `parseUuidParam()` across `members`, `projects`, `tasks`, `holidays`, and `day-overrides` routes. | Low |
| **F-09** | **High** | **❌ Open** | `tests/` | Zero automated tests and no test runner configured. | Add Vitest for unit/service tests + Playwright for key E2E flows. | Medium |
| **F-10** | **Medium** | **✅ Fixed (PR #4)** | [app/api/w/[slug]/members/[membershipId]/route.ts](./app/api/w/[slug]/members/[membershipId]/route.ts) | `resetPassword` ignored URL `membershipId` and trusted `body.userId`. | Uses URL `membershipId` directly; removed `userId` from `ResetPasswordDialog` and `resetMemberPasswordSchema`. | Low |
| **F-11** | **Medium** | **✅ Fixed (PR #4)** | [app/w/[slug]/layout.tsx](./app/w/[slug]/layout.tsx) | Broad `catch` redirected *every* failure (including `FORBIDDEN` and DB errors) to `/sign-in`. | Redirects only on `UNAUTHENTICATED`, calls `notFound()` on `FORBIDDEN`, rethrows DB errors to `error.tsx`. | Low |
| **F-12** | **Medium** | **✅ Fixed (PR #4)** | `lib/types/catalog.ts`, `lib/types/members.ts`, `lib/types/holidays.ts` | Client components imported types directly from `@/server/*` and `@/db/schema`. | Extracted shared DTO types into `lib/types/` and updated client components. | Low |
| **F-13** | **Medium** | **✅ Fixed (PR #4)** | [app/api/w/[slug]/members/route.ts](./app/api/w/[slug]/members/route.ts), [server/workspaces/service.ts](./server/workspaces/service.ts) | Any `member` could list colleagues' emails, roles, status, and approver hierarchy. | `getMembers()` now enforces `assertAdmin(ctx)`. | Low |
| **F-14** | **Medium** | **✅ Fixed (PR #4)** | [server/auth/index.ts](./server/auth/index.ts), [admin/members/page.tsx](./app/w/[slug]/admin/members/page.tsx), [projects/page.tsx](./app/w/[slug]/projects/page.tsx) | Uncached `requireMembership()` and client-side fetch waterfalls. | Wrapped `requireUser()` and `requireMembership()` in React `cache()`; RSC pages now pass `initialMembers` / `initialProjects`. | Low |
| **F-15** | **Medium** | **⚠️ Fixed w/ Caveat (PR #4)** | `server/catalog/service.ts`, `server/workspaces/service.ts`, `app/api/w/[slug]/**` | `version` columns were never checked or incremented. | Enforced optimistic concurrency checks and `version + 1` on `projects`, `tasks`, and `memberships`; UI sends `expectedVersion`. **Caveat:** the 3 `PATCH` handlers check `typeof body.expectedVersion === "number"` instead of `z.number().int().positive()` (floats/negative/`NaN` bypass validation). | Medium |
| **F-16** | **Medium** | **✅ Fixed (PR #4)** | [server/shared/db-errors.ts](./server/shared/db-errors.ts) | Duplicated `getPgError` / `isUniqueViolation` helpers. | Extracted to `server/shared/db-errors.ts`, reused by `catalog/service.ts` and `workspaces/holidays.ts`. | Low |
| **F-17** | **Medium** | **❌ Open** | [package.json](./package.json) | `eslint@^10` has unmet peer constraints on 3 plugins inside `eslint-config-next`. | Pin `"eslint": "^9"` until `eslint-config-next` declares ESLint 10 support. | Low |
| **F-18** | **Medium** | **✅ Fixed (PR #4)** | [app/api/health/route.ts](./app/api/health/route.ts) | Stubbed health endpoint returned `database: "pending-setup"`. | Runs `SELECT 1` with `dynamic = "force-dynamic"`, returning `503` on DB failure. | Low |
| **F-19** | **Medium** | **❌ Open** | [server/auth/index.ts](./server/auth/index.ts) | `authorize()` still hardcodes `DEFAULT_WORKSPACE_SLUG`. | Check existence of *any* active membership at login; keep workspace checks in `requireMembership(slug)`. | Low |
| **F-20** | **Medium** | **❌ Open** | [components/projects/tasks-drawer.tsx](./components/projects/tasks-drawer.tsx) | Hand-rolled slide-over lacks Escape close, backdrop close, `role="dialog"`, and focus trap. | Build a reusable `Sheet` wrapper on `@base-ui/react/dialog`. | Low |
| **F-21** | **Low** | **⚠️ Partial (PR #4)** | [package.json](./package.json), `components/ui/*` | Unused/redundant deps, unused `ui/sonner.tsx`, inconsistent `cn` imports, raw `<select>`/`<table>`, global `Dialog` outside-press block. | Deleted unused `components/ui/sonner.tsx`. Remaining: remove `clsx`/`tailwind-merge`, standardize `cn` imports, adopt `<Select>` & `<Table>`, make `Dialog` outside-press opt-in, decide on `next-themes`. | Low |
| **F-22** | **Low** | **❌ Open** | [holidays-tab.tsx](./components/members/holidays-tab.tsx), [service.ts](./server/workspaces/service.ts) | Hardcoded `"Asia/Kolkata"` in `createMember()` and UTC `toISOString().slice(0,10)` default date. | Derive dates using `workspace.timeZone` (via `@date-fns/tz`). | Low |
| **F-23** | **Low** | **✅ Fixed (PR #4)** | [server/workspaces/service.ts](./server/workspaces/service.ts) | `createMember()` returned `approverName: null` even when an approver was set. | `assertValidApprover()` now returns the approver's resolved `name`. | Low |
| **F-24** | **Low** | **❌ Open** | [sign-in-form.tsx](./components/auth/sign-in-form.tsx) | `readOnly={!isAutofillUnlocked}` + `autoComplete="new-password"` hack on sign-in form. | Use standard `autoComplete="email"` / `"current-password"`. | Low |
| **F-25** | **Low** | **✅ Fixed (PR #4)** | `app/`, `app/w/[slug]/`, `public/`, [README.md](./README.md) | Missing `error.tsx` / `not-found.tsx` boundaries, unused stock SVGs, placeholder `README.md`. | Added root & workspace `error.tsx` / `not-found.tsx`, deleted unused `public/*.svg`, documented setup in `README.md`. *(Optional: add Corepack/pnpm 12 note to `README.md`.)* | Low |
| **F-26** | **High** | **✅ Fixed (PR #5 `0f3062a`)** | [server/timesheets/approvals.ts](./server/timesheets/approvals.ts) | `stopActiveTimerFromBanner()` re-implemented timer stop separately from `server/tracking/service.ts`. | Delegates directly to `stopTimer(ctx, { expectedVersion })` (`-119` lines, removed unused local date/weekend helpers). | Low |
| **F-27** | **High** | **❌ Open (`0e9a930`)** | [server/reporting/service.ts](./server/reporting/service.ts), [server/timesheets/approvals.ts](./server/timesheets/approvals.ts) | Server value-imports runtime helpers from `components/reports/types.ts` (`getPresetDateRange`) and `components/approvals/types.ts` (`addDaysIso`). | Move shared DTOs to `lib/types/` and date helpers to `lib/time/`. | Low |
| **F-28** | **Medium** | **⚠️ Partial (PR #5 `0f3062a`)** | [components/reports/reports-view.tsx](./components/reports/reports-view.tsx), [app/api/reports/export/route.ts](./app/api/reports/export/route.ts) | `exportQuery` omitted `status`; CSV export error handler returns `{ error: string }`. | `status: filters.status` added in PR #5; `/api/reports/export` error shape cleanup (`handleApiError`) remains open. | Low |
| **F-29** | **Medium** | **❌ Open (`0e9a930`)** | [server/tracking/service.ts](./server/tracking/service.ts) (1,233 lines), `timer/page.tsx`, `timesheet/[weekStart]/page.tsx` | Single large file owns timers, entries, overlaps, locks, and dropdowns; `timer` and `timesheet` pages skip page-level `requireMembership(slug)`. | Split into `timers.ts`, `entries.ts`, `guards.ts` and call cached `requireMembership(slug)` inside both pages. | Medium |
| **F-30** | **Low** | **❌ Open (`0e9a930`)** | [app/api/w/[slug]/projects/route.ts](./app/api/w/[slug]/projects/route.ts) | `GET /projects` calls both `getProjectsWithTasks` and `getTrackingProjects`, double-querying `projects` and `tasks`. | Derive `trackingProjects` from `getProjectsWithTasks` or split into a dedicated endpoint. | Low |

### Additional Improvements Delivered in PR #4 (`0e9a930`)

- **`db/connection-string.ts`:** Normalizes legacy `pg` SSL modes (`prefer`/`require`/`verify-ca`) to `verify-full` unless `uselibpqcompat=true` is set; wired into `db/index.ts`, `db/seed.ts`, and `drizzle.config.ts`.
- **`GET /api/openapi` auth guard:** Protected with `requireMembership(DEFAULT_WORKSPACE_SLUG)` and `handleApiError`.
- **Client fetch hardening:** `lib/api-client.ts` now safely handles empty/non-JSON responses with `credentials: "same-origin"` and conditional `Content-Type`; `components/tracking/api-client.ts` re-exports it instead of duplicating `apiFetch`.
- **UI consistency:** Unified `DD-MM-YYYY` date formatting across `components/approvals/types.ts`, `components/reports/types.ts`, `components/tracking/timer-client.tsx`, and `components/tracking/timesheet-client.tsx`; replaced native confirm dialogs in `timer-client.tsx` with `ConfirmDialog`.
- **Build-script security:** Set explicit `allowBuilds: false` for all 5 `swagger-ui-react` transitive packages in [pnpm-workspace.yaml](./pnpm-workspace.yaml).

### Potential Risks Requiring Further Investigation

- **PR-01 — Serverless PG Connection Pool Exhaustion:** Confirm whether production uses Neon pooled URL (`DATABASE_URL`) vs unpooled (`DATABASE_URL_UNPOOLED`) and tune `pg.Pool` limits in `db/index.ts`.
- **PR-02 — Auth.js v5 Beta Lifecycle:** Confirm `[D-01]` decision (stay on `next-auth@beta` vs migrate to Better Auth per `Requirements.md`) before adding OAuth/magic links.
- **PR-03 — Password Reset Session Revocation:** Confirm whether resetting an employee's password should immediately invalidate existing 30-day JWT sessions (requires `passwordChangedAt` or `tokenVersion`).
- **PR-04 — Dark Mode Scope:** `.dark` tokens exist in `globals.css` and `next-themes` is installed, yet feature components hardcode light-only colors (`bg-emerald-50`, `bg-amber-50`, `bg-blue-50`) and `ThemeProvider` is unmounted. Decide whether dark mode is in scope or drop `next-themes`/`.dark`.

---

## 17. Recommended Folder Structure

### A. Current Structure (Summary)

See Section 4 above. Key structural friction points:

- Dead `app/w/[slug]/projects/actions.ts` beside active `app/api/w/[slug]/projects/**`.
- Shared DTO types live inside `server/*/service.ts` and get imported by client components.
- No `error.tsx` / `not-found.tsx` in `app/` or `app/w/[slug]/`.
- No `server/shared/db-errors.ts` or `lib/types/`.
- No `tests/unit/`, `tests/integration/`, `tests/e2e/` organization.

### B. Recommended Structure (Minimal, Practical Evolution — Preserves Your 3-Dev Ownership)

```text
developer_timesheet/
├── app/
│   ├── (auth)/sign-in/page.tsx
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── health/route.ts                     # Real SELECT 1 check
│   │   └── w/[slug]/
│   │       ├── day-overrides/                  # Admin-only GET, PUT, DELETE /[overrideId]
│   │       ├── holidays/                       # All-member GET; Admin POST, DELETE /[holidayId]
│   │       ├── members/                        # GET, POST, PATCH /[membershipId], POST /[membershipId]/reset-password
│   │       ├── projects/                       # GET, POST, PATCH /[projectId]
│   │       ├── tasks/                          # POST, PATCH /[taskId]
│   │       ├── timer/route.ts                  # (Dev 2) GET/POST/PATCH/DELETE active timer
│   │       ├── timesheets/                     # (Dev 2/3) submit/withdraw/approve/reject/reopen
│   │       └── reports/export/route.ts         # (Dev 3) scoped CSV download
│   ├── w/[slug]/
│   │   ├── error.tsx                           # NEW: graceful DB/runtime error UI
│   │   ├── not-found.tsx                       # NEW: unknown slug / forbidden UI
│   │   ├── layout.tsx                          # Handles UNAUTHENTICATED only
│   │   ├── loading.tsx
│   │   ├── page.tsx
│   │   ├── admin/members/page.tsx              # RSC pre-loads initial data
│   │   ├── approvals/page.tsx
│   │   ├── projects/page.tsx                   # RSC pre-loads initial data (dead actions.ts removed)
│   │   ├── reports/page.tsx
│   │   ├── timer/page.tsx
│   │   └── timesheet/[weekStart]/page.tsx
│   ├── error.tsx                               # NEW: global fallback
│   ├── globals.css
│   ├── layout.tsx                              # Wire ui/sonner.tsx consistently
│   └── page.tsx
├── components/
│   ├── auth/sign-in-form.tsx
│   ├── layout/app-sidebar.tsx
│   ├── shared/                                 # NEW: reusable app-level composites
│   │   ├── confirm-dialog.tsx                  # Moved from components/ui (domain-agnostic modal)
│   │   ├── data-table-shell.tsx                # Extracted sticky-header scrollable table wrapper
│   │   ├── password-input.tsx                  # Moved from components/ui
│   │   └── status-badge.tsx                    # Centralized Role/Status/Billable badge tokens
│   ├── members/                                # Members & Holidays UI (consider splitting holidays/ later)
│   ├── projects/
│   └── ui/                                     # Pure shadcn/Base UI primitives (+ sheet.tsx for TasksDrawer)
├── db/
│   ├── index.ts                                # Pool limits configured for env
│   ├── seed.ts
│   ├── migrations/
│   └── schema/                                 # Unchanged (already well-structured!)
├── lib/
│   ├── api-client.ts                           # Safe JSON/text error parsing
│   ├── constants.ts
│   ├── permissions/index.ts
│   ├── schemas/                                # Split by domain as Devs 2 & 3 add schemas
│   │   ├── index.ts
│   │   ├── catalog.ts
│   │   ├── members.ts
│   │   └── holidays.ts
│   ├── time/index.ts                           # Add addDays() + workspace-TZ helpers (@date-fns/tz)
│   ├── types/                                  # NEW: shared DTOs (breaks client -> server type coupling)
│   │   ├── catalog.ts                          # ProjectWithTasks, ProjectDTO, TaskDTO
│   │   ├── members.ts                          # MemberRow
│   │   └── holidays.ts                         # HolidayDTO, DayOverrideRow
│   └── utils.ts                                # Single canonical `cn` export
├── server/
│   ├── auth/
│   │   ├── index.ts                            # Wrap requireUser/requireMembership in React cache()
│   │   └── password.ts                         # Async crypto.scrypt
│   ├── catalog/service.ts
│   ├── reporting/service.ts                    # (Dev 3)
│   ├── shared/
│   │   ├── db-errors.ts                        # NEW: getPgError, isUniqueViolation
│   │   ├── errors.ts
│   │   ├── http.ts                             # Add parseJsonBody, parseUuidParam, withWorkspaceApi
│   │   └── rate-limit.ts                       # NEW: login rate limiter
│   ├── timesheets/
│   │   ├── approvals.ts                        # (Dev 3)
│   │   └── submit.ts                           # (Dev 2)
│   ├── tracking/service.ts                     # (Dev 2)
│   └── workspaces/
│       ├── holidays.ts                         # Fix getDayOverrides join & setDayOverrides membership check
│       └── service.ts                          # Transactional last-admin lock, SQL count, approverName fix
├── tests/
│   ├── unit/                                   # lib/time, lib/permissions, lib/schemas, password
│   ├── integration/                            # service tests vs test Postgres (RBAC, locks, overlaps)
│   └── e2e/                                    # Playwright critical flows
└── (root config files + README.md updated with setup & Corepack note)
```

**Why these changes matter:**

- Keeps the exact modular monolith shape and preserves **Dev 1 / Dev 2 / Dev 3 file ownership** without over-engineering.
- Eliminates dual transport confusion (`actions.ts` vs `/api/w/[slug]/**`).
- Decouples client components from `server/` and `db/` via `lib/types/`.
- Extracts only genuine repeated patterns (`db-errors.ts`, `http.ts` parsers, `data-table-shell.tsx`, `status-badge.tsx`) — zero speculative abstractions.

---

## 18. Improvement Roadmap *(Updated for PR #4 `0e9a930` & PR #5 `0f3062a`)*

### Phase 1 — Immediate Improvements
- ✅ **Done (PR #4):** Async `scrypt` *(F-01)*, `getDayOverrides()` scoped query *(F-02)*, `setDayOverrides()` membership check *(F-03)*, transactional last-admin lock *(F-04)*, DB-backed login rate limit *(F-05)*, split `GET /holidays` vs `GET /day-overrides` *(F-07)*, `parseJsonBody()` & `parseUuidParam()` *(F-08)*, URL `membershipId` for password reset *(F-10)*, `layout.tsx` error handling + `error.tsx`/`not-found.tsx` *(F-11, F-25)*, real `SELECT 1` `/api/health` *(F-18)*.
- ✅ **Done (PR #5 `0f3062a`):** `stopActiveTimerFromBanner()` delegates to `stopTimer()` *(F-26 / A-3)* and `exportQuery` includes `status: filters.status` *(F-28 / A-4)*.
- **Still Open Before Deploy:** Run `pnpm run db:migrate` (`0002_panoramic_drax.sql`), run `pnpm run build` locally/in CI, and confirm env vars / `/api-docs` audience.
- **Follow-up Phase 1 Cleanup:**
  1. **Tighten `expectedVersion` validation** in `PATCH` routes (`members`, `projects`, `tasks`) using `z.number().int().positive()` _(F-15 caveat, Low)_.
  2. **Harden login rate limiter** to key by IP+email (avoid targeted lockout DoS) and prune expired `login_attempts` rows _(F-05 caveat, Low–Medium)_.
  3. **Pin `eslint` to `^9`** in [package.json](./package.json) to eliminate peer mismatch _(F-17, Low)_.

### Phase 2 — Architectural Improvements

- ✅ **Done (PR #4):** React `cache()` on `requireUser()`/`requireMembership()` + RSC `initialMembers`/`initialProjects` _(F-14)_, extracted `lib/types/` _(F-12)_, extracted `server/shared/db-errors.ts` _(F-16)_, optimistic concurrency `version` checks _(F-15)_, `assertAdmin()` on `getMembers()` _(F-13)_, resolved `approverName` in `createMember()` _(F-23)_.
- **Still Open in Phase 2:**
  1. **Add reusable `Sheet` (`@base-ui/react/dialog`) for `TasksDrawer`**, `DataTableShell`, and `StatusBadge` _(F-20 & F-21, Low)_.
  2. **Remove redundant deps (`clsx`, `tailwind-merge`)**, standardize `cn` imports via `@/lib/utils`, adopt `<Select>` & `<Table>`, make `Dialog` outside-press opt-in, decide on `next-themes` / dark mode _(F-21 & PR-04, Low)_.
  3. **Use `workspace.timeZone` via `@date-fns/tz`** for all default dates, week starts, and `createMember()` _(F-22, Low)_.
  4. **Unblock multi-workspace sign-in** in `authorize()` by checking any active membership rather than only `DEFAULT_WORKSPACE_SLUG` _(F-19, Low)_.
  5. **Clean up `sign-in-form.tsx` autofill hack** (`autoComplete="email"` / `"current-password"`) _(F-24, Low)_.

### Phase 3 — Long-Term Scalability & Engineering Excellence

1. **Testing Pyramid _(F-09)_:**
   - **Unit (`Vitest`):** `lib/time`, `lib/permissions`, `lib/schemas`, CSV formula-injection guard.
   - **Integration (`Vitest` + disposable Postgres):** Last-admin concurrency, holiday/weekend lock rules, timer switch/stop atomicity, overlap rejection, timesheet state transitions, role-scoped SQL reporting.
   - **E2E (`Playwright`):** Sign-in → timer → submit → reject → resubmit → approve → CSV export.
2. **Observability:** Structured JSON logging (e.g., `pino`) with request IDs + Sentry error tracking (already noted in `Requirements.md [C-4]`).
3. **CI Pipeline:** Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `drizzle-kit check` on every PR.
4. **Connection Pool & Scale Hardening:** Explicitly configure `pg.Pool` limits for serverless/Neon, paginate `members`/`projects`/`holidays`/`day-overrides`, and add CSP + HSTS headers.
5. **Developer Experience:** Add Corepack >= 0.34 / `pnpm@12` note to [README.md](./README.md), add formatting check, and keep `TEAM_PLAN.md` aligned with actual REST API architecture.
6. **Auth Lifecycle Checkpoint (`[D-01]`):** Decide on staying with `next-auth@5` vs migrating to Better Auth before adding OAuth/magic links or password-reset session revocation.

---

## 19. Final Architectural Assessment

This is a **well-conceived foundation with a notably strong relational schema** — composite multi-tenant foreign keys, check constraints, partial unique indexes, integer-second time math, and an append-only approval log.

**Following PR #4 (`0e9a930`) & PR #5 (`0f3062a`)**, **both Critical findings, the banner timer stop divergence (`F-26`), the CSV `status` filter mismatch (`F-28`), and almost all High/Medium security, concurrency, layering, and validation defects are resolved.** The codebase now has async `scrypt` hashing, scoped override queries and membership validation, locked transactional last-admin protection, PostgreSQL-backed login rate limiting, strict API JSON/UUID parsing, optimistic concurrency checks, React `cache()` auth helpers, RSC initial data loading, clean `lib/types/` DTO separation, route error/not-found boundaries, and a live `/api/health` check.

The remaining priority gaps are focused and well-scoped: **automated testing (`F-09`)**, **3 unused `actions.ts` files (`F-06`)**, **`server/ → components/` inverted imports (`F-27`)**, **`server/tracking/service.ts` split & page-level auth (`F-29`)**, two small **PR #4 caveats** (IP+email rate-limit keying & Zod validation for `expectedVersion` in `PATCH` routes), **ESLint v10 peer alignment (`F-17`)**, **`TasksDrawer` accessibility (`F-20`)**, **workspace timezone consistency (`F-22`)**, **multi-workspace login (`F-19`)**, and minor UI/dependency cleanup (`F-21`, `F-24`, `F-30`). *(Companion deployment checklist: [POC_READINESS_REVIEW.md](./POC_READINESS_REVIEW.md).)*
