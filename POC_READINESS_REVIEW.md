# POC Deployment & Future Product Readiness Review — `developer_timesheet` (TimeTrack)

**Review Date:** 2026-12-29  
**Role:** Senior Software Architect & Technical Lead  
**Codebase State:** Commit `0e9a930` (includes PR #1–#4: Auth, Members & Holidays, Projects & Tasks, Live Timer & My Week, Approvals, Reports & CSV Export, Swagger/OpenAPI)  
**Scope:** Strictly read-only validation of POC deployment readiness and future product scalability. No repository files were modified.

---

## 1. Executive Summary

`developer_timesheet` (**TimeTrack**) is a **functional, cohesive full-stack POC** built as a **modular monolith** on **Next.js 16.5.3 (App Router)**, **React 19.3.1**, **PostgreSQL + Drizzle ORM 0.45.4**, **Auth.js v5 beta**, **Tailwind CSS v4**, and **shadcn/ui (Base UI)**.

Unlike a throwaway prototype, **all core user journeys are implemented end-to-end** against a strong, multi-tenant-ready relational schema (12 PostgreSQL tables across 3 migrations): sign-in, live timer + manual time entries, weekly timesheet submission/withdrawal, manager/admin approval queues with audit history, role-scoped reports + CSV export (with formula-injection protection), project/task management, member/role administration, and holiday/weekend locks with per-employee overrides.

**Bottom line:** The technical foundation **is good enough to build the actual product directly on top of it** after Product Owner approval — no rewrite is needed. A small set of pre-deploy checks (**Category A**) should be completed before sharing the POC URL, and targeted architectural cleanup (**Category B**) should happen right after approval to keep multi-developer product work fast and bug-free.

### Final Architectural Decision Preview: **GO WITH RECOMMENDATIONS**
*(Full justification in Section 16.)*

---

## 2. Product and POC Overview

- **Product Goal:** Honest, low-friction developer time capture with weekly review/approval loops, weekend/holiday locks, and role-scoped reporting/CSV export.
- **Current POC Functionality (All Core Modules Live):**
  - **Authentication (`/sign-in`):** Email/password via Auth.js Credentials + JWT cookie; fresh DB role/status check on every request; PostgreSQL-backed login rate limiter (`login_attempts`).
  - **Live Timer & Today's Entries (`/w/[slug]/timer`):** Start/switch/stop/discard timer persisted in `active_timers`, manual entries, overlap detection/acknowledgement, 24h daily limit, weekend/holiday lock enforcement.
  - **My Week (`/w/[slug]/timesheet/[weekStart]`):** Weekly grid summary, daily entry list, day lock badges, Submit/Resubmit/Withdraw workflow, append-only approval history timeline.
  - **Approvals (`/w/[slug]/approvals`):** Manager/Admin queue (`Pending` / `Approved` / `Rejected`), review modal with grid + history, Approve/Reject/Reopen actions, live running-timer banner.
  - **Reports & CSV Export (`/w/[slug]/reports`):** Role-scoped SQL reporting (`member` = self, `manager` = self + active direct reports, `admin` = all), Summary & Detailed tabs, paginated detailed view, UTF-8 BOM Excel-safe CSV export via `/api/reports/export`.
  - **Projects & Tasks (`/w/[slug]/projects`):** Read-only for members; CRUD + soft archive/restore + nested tasks drawer for managers/admins.
  - **Members & Holidays (`/w/[slug]/admin/members`):** Admin-only user creation, stacked roles, approver assignment, password reset, activate/deactivate (with transactional last-admin lock), public holidays, and per-employee weekend/holiday overrides.
  - **API Docs (`/api-docs`, `/api/openapi`):** Auth-guarded Swagger UI covering timer/project/entry/timesheet endpoints.
  - **Health Check (`/api/health`):** Dynamic `SELECT 1` DB liveness endpoint (`200` / `503`).

---

## 3. Existing Technology Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| Framework | Next.js (App Router, Turbopack) | `16.5.3` | RSC, Route Handlers, Server Actions, `proxy.ts`, security headers |
| UI Runtime | React / React DOM | `19.3.1` | Server + Client Components |
| Language | TypeScript | `5.9.3` | `strict: true`, `moduleResolution: "bundler"` |
| Styling & UI | Tailwind CSS v4 + `@base-ui/react` + `shadcn` | `4.3.3` / `1.10.0` / `4.24.1` | Design tokens, dialogs, tabs, selects, tables |
| Icons / Toasts | `lucide-react` / `sonner` | `1.94.0` / `2.0.8` | UI iconography and toast notifications |
| Database / ORM | PostgreSQL (`pg`) + Drizzle ORM / Kit | `8.23.1` / `0.45.4` / `0.31.11` | Connection pool, typed schema, SQL migrations |
| Auth | Auth.js v5 (`next-auth`) | `5.0.0-beta.32` | Credentials provider + JWT sessions + `crypto.scrypt` |
| Validation | Zod | `4.6.7` | Input & route parameter schemas |
| Dates / CSV | `date-fns` + `@date-fns/tz` / `papaparse` | `4.4.0` / `1.5.0` / `5.7.2` | TZ-safe date math and CSV generation |
| API Docs | `swagger-ui-react` | `5.36.0` | In-app OpenAPI 3.0.3 viewer (`/api-docs`) |
| Linting / Seed | ESLint / `tsx` / `dotenv` | `10.17.0` / `4.23.16` / `18.0.10` | Static lint, standalone CLI seed script |

---

## 4. Current Folder Structure

*(Excludes `node_modules/`, `.next/`, `.git/`, `db/migrations/meta/` snapshots, and `*.tsbuildinfo` / `next-env.d.ts`.)*

```text
developer_timesheet/
├── app/
│   ├── (auth)/sign-in/page.tsx
│   ├── api-docs/page.tsx                               # Auth-guarded Swagger UI page
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── health/route.ts                             # Real SELECT 1 ping
│   │   ├── me/timer/{route.ts, stop/route.ts}          # Active timer GET/PATCH/DELETE/stop
│   │   ├── openapi/route.ts                            # Auth-guarded OpenAPI JSON
│   │   ├── reports/export/route.ts                     # Role-scoped CSV download
│   │   └── w/[slug]/
│   │       ├── day-overrides/{route.ts, [overrideId]/route.ts}
│   │       ├── holidays/{route.ts, [holidayId]/route.ts}
│   │       ├── members/{route.ts, [membershipId]/route.ts}
│   │       ├── projects/{route.ts, [projectId]/route.ts}
│   │       ├── tasks/{route.ts, [taskId]/route.ts}
│   │       ├── time-entries/{route.ts, [entryId]/{route.ts, acknowledge-overlap/route.ts}}
│   │       ├── timer/route.ts
│   │       └── timesheets/[weekStart]/{route.ts, submit/route.ts, withdraw/route.ts}
│   ├── w/[slug]/
│   │   ├── admin/members/page.tsx                      # RSC pre-loads members
│   │   ├── approvals/{page.tsx, actions.ts}            # RSC + active Server Actions
│   │   ├── projects/{page.tsx, actions.ts}             # RSC + UNUSED Server Actions
│   │   ├── reports/page.tsx                            # RSC searchParams-driven
│   │   ├── timer/{page.tsx, actions.ts}                # Client shell + UNUSED Server Actions
│   │   ├── timesheet/[weekStart]/{page.tsx, actions.ts}# Client shell + UNUSED Server Actions
│   │   ├── error.tsx / loading.tsx / not-found.tsx / layout.tsx / page.tsx
│   ├── error.tsx / favicon.ico / globals.css / layout.tsx / not-found.tsx / page.tsx
├── components/
│   ├── api-docs/swagger-viewer.tsx
│   ├── approvals/{approvals-view, reopen-dialog, review-dialog, running-timer-banner, types}.tsx/.ts
│   ├── auth/sign-in-form.tsx
│   ├── layout/app-sidebar.tsx
│   ├── members/{holiday-dialogs, holidays-tab, member-form-dialog, members-client, reset-password-dialog}.tsx
│   ├── projects/{project-form-dialog, projects-client, tasks-drawer}.tsx
│   ├── reports/{reports-view, types}.tsx/.ts
│   ├── tracking/{api-client, timer-client, timesheet-client}.ts/.tsx
│   └── ui/{badge, button, card, confirm-dialog, dialog, input, label, password-input, select, table, tabs, textarea}.tsx
├── db/
│   ├── connection-string.ts                            # pg SSL mode normalizer
│   ├── index.ts                                        # Pool singleton + Drizzle
│   ├── seed.ts                                         # Idempotent dev seed (guards NODE_ENV=production)
│   ├── migrations/{0000_*, 0001_*, 0002_*}.sql         # 12 tables
│   └── schema/{auth, catalog, holidays, index, timesheets, tracking, workspaces}.ts
├── lib/
│   ├── api-client.ts                                   # Safe JSON fetch helper
│   ├── constants.ts                                    # DEFAULT_WORKSPACE_SLUG/NAME
│   ├── openapi.ts                                      # OpenAPI 3.0.3 spec
│   ├── utils.ts                                        # Re-exports `cn`
│   ├── permissions/index.ts                            # Pure RBAC predicates
│   ├── schemas/index.ts                                # Monolithic Zod schemas (182 lines)
│   ├── time/index.ts                                   # Date/duration/TZ helpers
│   └── types/{catalog, holidays, members}.ts           # Shared DTOs (for Dev 1 modules)
├── server/
│   ├── auth/{index, password}.ts                       # Auth.js, cache() guards, async scrypt
│   ├── catalog/service.ts
│   ├── reporting/service.ts
│   ├── shared/{db-errors, errors, http, rate-limit, validation}.ts
│   ├── timesheets/{approvals, submit}.ts
│   ├── tracking/service.ts                             # 1,233 lines (largest file)
│   └── workspaces/{holidays, service}.ts
├── tests/.gitkeep                                      # No tests yet
└── (root configs: next.config.ts, drizzle.config.ts, eslint.config.mjs, tsconfig.json, proxy.ts, components.json, package.json, pnpm-lock.yaml, pnpm-workspace.yaml, .env.example, .gitignore, README.md, TEAM_PLAN.md, Requirements.md, ARCHITECTURE_ASSESSMENT.md)
```

**Inspection checklist:**
- **Fully analysed (116 source/config files):** `app/`, `components/`, `db/` (schemas, SQL migrations, connection helper), `lib/`, `server/`, `tests/`, root configs.
- **Excluded / not verified:** `db/migrations/meta/*.json` (generated snapshots), full `pnpm-lock.yaml`, `Requirements.md` beyond overview, live production database state, runtime `next build` execution (blocked by sandbox Windows junction permission `os error 5`), and live end-to-end browser testing.

---

## 5. Folder-by-Folder Assessment

- **`app/` & `app/w/[slug]/`**: Clean Next.js App Router organization with proper `error.tsx`, `loading.tsx`, `not-found.tsx`, and `layout.tsx`. **Issue:** 3 unused Server Action files still exist (`projects/actions.ts`, `timer/actions.ts`, `timesheet/[weekStart]/actions.ts`). *(Correction from earlier draft: `projects/actions.ts` was NOT deleted — PowerShell `Test-Path` had wildcard-skipped `[slug]`.)* Also, `timer/page.tsx` and `timesheet/[weekStart]/page.tsx` skip page-level `requireMembership(slug)`.
- **`app/api/`**: Well-scoped REST handlers. **Inconsistency:** `/api/me/timer` and `/api/reports/export` take `?slug=...` query params while all other endpoints use `/api/w/[slug]/...`. `/api/reports/export` returns `{ error: string }` instead of `{ error: { code, message } }`. `GET /api/w/[slug]/projects` double-queries `projects`/`tasks` by calling both `getProjectsWithTasks` and `getTrackingProjects`.
- **`app/api-docs/` & `components/api-docs/`**: Both `/api-docs` and `/api/openapi` are properly auth-guarded. **Note:** `lib/openapi.ts` only documents Timer/Entries/Projects/Timesheets (omits Members, Holidays, Day Overrides, Reports) and any signed-in `member` can access Swagger UI in production.
- **`components/`**: Good feature grouping (`approvals`, `auth`, `layout`, `members`, `projects`, `reports`, `tracking`, `ui`). **Structural flaw:** Shared DTO types and pure helper functions (`addDaysIso`, `getPresetDateRange`) live in `components/approvals/types.ts` and `components/reports/types.ts` and are **value-imported by `server/`**! `components/tracking/api-client.ts` holds both DTOs, a `apiFetch` re-export, and timezone helpers.
- **`db/`**: Excellent schema split (`auth`, `catalog`, `holidays`, `timesheets`, `tracking`, `workspaces`), reproducible migrations, standalone `connection-string.ts`, production-safe `seed.ts`.
- **`lib/`**: Clean, zero upward imports (`lib/` never imports `server/`, `db/`, `components/`, or `app/`). Only `lib/types/` is half-populated (missing `tracking`, `timesheets`, `approvals`, `reports`). `lib/schemas/index.ts` (182 lines) is still manageable, ready to split by domain once product growth starts.
- **`server/`**: Strong modular monolith boundaries with `server-only` guards and zero circular dependencies (`0` value cycles). **Main issues:**
  - `server/tracking/service.ts` is 1,233 lines (handles timers, manual entries, edits, soft deletes, overlap detection, holiday locks, and project dropdowns in one file).
  - `server/timesheets/approvals.ts` duplicates timer-stopping logic in `stopActiveTimerFromBanner()` instead of reusing `server/tracking/service.ts` — missing advisory lock, `maxTimerHours`, `weekStart`, holiday/override checks, overlap flagging, and daily 24h limit!
  - `server/reporting/service.ts` and `server/timesheets/approvals.ts` value-import helpers from `components/` (inverted layer dependency).
  - Duplicate helpers across files (`lockUser`, `ensureTimesheet`, `addDays`, `getLocalDate*`, `getMondayOfIsoDate`/`getWeekStartForDate`, duration formatters).
- **`tests/`**: Empty (`.gitkeep` only) — expected in an early POC, must be populated before product phase.

---

## 6. Application Architecture Assessment

- **Architecture Style:** Modular monolith (Next.js App Router + single PostgreSQL DB). Right-sized for both POC and initial product phase — **no microservices or external queues needed**.
- **Strength — Solid Data Layer:** Composite tenant foreign keys, check constraints, partial unique indexes, soft deletes, integer seconds, advisory locks (`pg_advisory_xact_lock`) for per-user time serialization, optimistic concurrency (`version`), and append-only `approval_events`.
- **Main Architectural Debt — Mixed Transport Patterns:** Across just 6 features, 3 different patterns coexist:
  1. **Projects & Members:** RSC initial load + REST JSON API (`apiJson`).
  2. **Timer & My Week:** Client-only shell + REST JSON API (`apiFetch` alias).
  3. **Approvals:** RSC initial load + Server Actions (`approvals/actions.ts`).
  4. **Reports:** RSC URL `searchParams` + GET CSV route handler.
  Plus **3 dead Server Action files** (`projects/actions.ts`, `timer/actions.ts`, `timesheet/[weekStart]/actions.ts`). Note also `timer/actions.ts` and `timesheet/[weekStart]/actions.ts` lack `try/catch` error mapping.
- **Inverted Layer Dependency (Confirmed by Static Audit):**
  - `server/reporting/service.ts` → value-imports `getPresetDateRange` from `components/reports/types.ts`.
  - `server/timesheets/approvals.ts` → value-imports `addDaysIso` from `components/approvals/types.ts`.

---

## 7. Code Quality Assessment

- **TypeScript:** `strict: true`, `0` errors across all files (`tsc --noEmit` verified).
- **ESLint:** `0` errors (`eslint` verified). Peer dependency mismatch (`eslint@10` vs plugins declaring `<= 9`) remains.
- **Circular Dependencies:** `0` value-import cycles across all 116 scanned files.
- **Error Handling & Loading/Empty States:** Good overall (`error.tsx`/`not-found.tsx`/`loading.tsx` present, structured `AppError` + `handleApiError`, `ConfirmDialog` used consistently in members/projects/timer). Minor gap: `app/api/reports/export/route.ts` uses inconsistent `{ error: string }` JSON shape; `components/reports/reports-view.tsx` omits `status` from `exportQuery` (URL `?status=` mismatch with CSV download).
- **Reusability & Styling Consistency:** Mix of shadcn primitives (`Button`, `Dialog`, `Tabs`, `Select`) and raw HTML `<select>`/`<table>`/hand-rolled drawer (`tasks-drawer.tsx` lacks Escape/backdrop close/focus trap); inconsistent `cn` import paths (`"cn"` vs `"@/lib/utils"`); hardcoded light-only Tailwind pill colors (`bg-emerald-50`, `bg-blue-50`, `bg-amber-50`, `bg-rose-50`).
- **Validation Consistency:** Two validation wrappers exist (`server/shared/validation.ts` `parseInput` returning all Zod issues vs manual `schema.safeParse` returning only `issues[0].message` in `catalog` & `workspaces`). `PATCH` routes for `members`, `projects`, `tasks` check `typeof body.expectedVersion === "number"` instead of `z.number().int().positive()`.

---

## 8. API and Database Architecture

- **Database Design:** **Very strong.** 12 tables with strict PostgreSQL invariants, soft deletes (`deletedAt` / `archivedAt` / `deactivated`), SSL URL normalization (`db/connection-string.ts`), and HMR-safe `pg.Pool` singleton.
- **Multi-Tenancy Readiness:** Every table carries `workspace_id` with composite FKs. **Minor gaps:**
  - `server/auth/index.ts` `authorize()` hardcodes `DEFAULT_WORKSPACE_SLUG`.
  - `getActiveTimer` queries by `userId` without `workspaceId` (fine for single-workspace PK design, just note for multi-workspace UX).
  - `server/tracking/service.ts` `stopActiveTimerFromBanner` in `approvals.ts` bypasses workspace `weekStart`, `maxTimerHours`, holidays/overrides, overlap checks, and daily 24h limit.
- **CSV Export Security:** `app/api/reports/export/route.ts` properly implements role-scoped SQL, Excel formula-injection neutralization (`sanitizeCsvCell` prefixes `= + - @ \t \r` with `'`), UTF-8 BOM, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`.
- **Scaling Note:** `getReportExportRows()` loads all matching rows in memory with no cap/streaming (safe for POC, add row cap/streaming before enterprise scale).

---

## 9. Dependency and Configuration Assessment

- **Env Vars Verified (`process.env` audit):** Only `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NODE_ENV`, and `SEED_DEFAULT_PASSWORD` (seed only) are referenced in app/config code (plus `AUTH_SECRET` read internally by Auth.js). **Zero `NEXT_PUBLIC_*` secrets exposed to client code.**
- **Localhost / Hardcoded URLs Audit:** **Zero** `localhost`, `127.0.0.1`, or `http://` URLs anywhere in runtime code (all fetches use relative paths; `lib/openapi.ts` uses `servers: [{ url: "/" }]`).
- **Redundant / Unused Runtime Dependencies (Verified):**
  - `clsx` & `tailwind-merge` (0 imports — `cn@0.5.2` already replaces both).
  - `next-themes` (0 imports after `components/ui/sonner.tsx` was deleted).
  - `@auth/drizzle-adapter` (0 imports — Credentials + JWT doesn't use it).
  - *(Note: `swagger-ui-react` is in `dependencies` and ships in prod for `/api-docs`; keep only if API docs are wanted in prod.)*
- **Security Headers ([next.config.ts](./next.config.ts)):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`. Missing `Strict-Transport-Security` and `Content-Security-Policy` (recommended before full public launch).
- **Package Manager / Scripts:** `pnpm@12.30.1` pinned; `pnpm-workspace.yaml` explicitly blocks the 5 unneeded `swagger-ui-react` build scripts (`allowBuilds: false`). No `test` or `format` scripts yet.

---

## 10. POC Deployment Readiness

| Checklist Item | Status | Evidence |
| :--- | :---: | :--- |
| TypeScript compiles (`pnpm typecheck`) | **Pass** | Verified `tsc --noEmit` exit `0` |
| ESLint passes (`pnpm lint`) | **Pass** | Verified `eslint` exit `0` |
| Drizzle schema & migrations valid (`pnpm db:check`) | **Pass** | Verified `Everything's fine` |
| Production build (`pnpm build`) | **Verify in CI/local** | Blocked in this sandbox by Windows junction permission (`os error 5` on `.next/node_modules/pg-*`); must run before deploy |
| DB migration `0002_panoramic_drax.sql` applied | **Required Step** | App login writes to `login_attempts`; skipping `db:migrate` breaks **all** logins |
| No secrets exposed in frontend code | **Pass** | Zero `NEXT_PUBLIC_*` secrets; `server-only` on all DB/service files |
| No hardcoded `localhost` URLs | **Pass** | Static scan of all 116 files returned 0 runtime hits |
| API endpoints configured properly | **Pass** | All relative paths; `withCredentials`/`credentials: "same-origin"` |
| Nested route refresh works | **Pass** | All `/w/[slug]/**` routes are dynamic App Router pages |
| Error & loading boundaries present | **Pass** | Root + workspace `error.tsx`, `not-found.tsx`, `loading.tsx`, and `SELECT 1` `/api/health` |
| Security / auth on all routes | **Pass** | `proxy.ts` + `requireMembership` + `assertAdmin`/`assertApprover` + auth-guarded `/api-docs` & `/api/openapi` |

---

## 11. Future Product Development Readiness

| Capability | Ready? | Notes |
| :--- | :---: | :--- |
| Adding new business modules | **Yes** | Clean `server/<domain>/` + `app/w/[slug]/<feature>/` + `db/schema/<domain>.ts` pattern |
| Multiple developers working simultaneously | **Yes (with cleanup)** | Clear vertical ownership works well; resolve mixed REST vs Server Actions and delete dead `actions.ts` files first |
| Reusable UI components | **Mostly** | Base UI primitives are solid; extract `Sheet`, `DataTableShell`, `StatusBadge` to stop copying markup |
| API expansion | **Needs alignment** | Decide canonical URL style (`/api/w/[slug]/...`), error shape (`handleApiError`), and OpenAPI coverage |
| Database schema expansion | **Yes** | Composite FKs, Drizzle migrations, soft deletes, and `version` columns scale smoothly |
| Future auth expansion (OAuth / magic link / multi-workspace) | **Yes** | Auth.js isolated in `server/auth/`; `passwordHash` nullable; just un-hardcode `DEFAULT_WORKSPACE_SLUG` in `authorize()` |
| Testing & CI maintainability | **No (needs setup)** | Zero automated tests today — add Vitest + Playwright + CI immediately after POC approval |

---

## 12. Identified Risks and Technical Debt

### Category A — Must Fix / Verify Before POC Deployment

| ID | Priority | Location | Current Implementation | Concern / Why It Matters | Recommended Fix | Complexity |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **A-1** | **Critical** | Deployment DB (`db/migrations/0002_panoramic_drax.sql`) | `login_attempts` table required on every sign-in | **Confirmed deployment blocker:** without `pnpm run db:migrate`, every sign-in fails with `500` | Run `pnpm run db:migrate` on the target DB before serving traffic; verify `/api/health` returns `200` + `"database": "connected"` | Low |
| **A-2** | **Critical** | Build pipeline | `next build` not completed in this sandbox (`os error 5` junction issue) | **Unverified risk:** runtime/bundling issues (e.g., `swagger-ui-react` CSS) must be caught before sharing POC URL | Run `pnpm run build` cleanly in local terminal or CI and verify zero build errors | Low |
| **A-3** | **High** | [server/timesheets/approvals.ts](./server/timesheets/approvals.ts#L909-L1012) | `stopActiveTimerFromBanner()` re-implements timer stop separately from `tracking/service.ts` | **Confirmed bug/integrity risk:** bypasses advisory lock, `maxTimerHours`, `weekStart`, holiday/override checks, overlap flagging, and daily 24h limit — demoing "Stop" from Approvals/Reports banner can produce inconsistent entries | Replace body of `stopActiveTimerFromBanner()` by delegating directly to `stopTimer()` in `server/tracking/service.ts` | Low |
| **A-4** | **Medium** | [components/reports/reports-view.tsx](./components/reports/reports-view.tsx#L106-L114) | `exportQuery` omits `status: filters.status` | **Confirmed minor bug:** if URL includes `?status=approved`, clicking Download CSV exports all statuses instead of matching screen totals | Add `status: filters.status` to `exportQuery` | Low |
| **A-5** | **Medium** | Production env & `/api-docs` | `/api-docs` & `/api/openapi` accessible to any signed-in active member | Verify intended POC audience; ensure `AUTH_SECRET`, pooled `DATABASE_URL`, and unpooled `DATABASE_URL_UNPOOLED` are set, and do **not** run `db:seed` in production | Confirm env vars; optionally restrict `/api-docs` to `admin` if not meant for demo users | Low |

### Category B — Recommended Before Actual Product Development

| ID | Priority | Location | Issue | Why It Matters | Recommended Fix | Complexity |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **B-1** | **High** | `app/w/[slug]/projects/actions.ts`, `timer/actions.ts`, `timesheet/[weekStart]/actions.ts` | 3 unused Server Action files (`timer`/`timesheet` also lack `try/catch`); mixed REST API vs Server Actions (`approvals`) | Confuses new devs, doubles maintenance surface, risks unauthenticated/divergent paths | Pick one transport (REST APIs recommended since 5 of 6 modules already use them, or migrate Approvals) and delete the 3 dead `actions.ts` files | Low–Med |
| **B-2** | **High** | `server/reporting/service.ts`, `server/timesheets/approvals.ts` | Server value-imports helpers from `components/reports/types.ts` and `components/approvals/types.ts` | Inverted layer boundary; breaks clean RSC/client separation | Move shared DTOs to `lib/types/` and date/range helpers to `lib/time/` | Low |
| **B-3** | **High** | `tests/` | Zero automated tests | Financial/time data integrity (`overlap`, `locks`, `approvals`, `CSV injection`, `last-admin`) needs regression safety | Add Vitest (unit + Postgres integration tests) and Playwright smoke E2E + GitHub Actions CI | Medium |
| **B-4** | **High** | [server/tracking/service.ts](./server/tracking/service.ts) (1,233 lines) | Single massive file owning timers, entries, overlaps, locks, and dropdowns | Hard to review, merge conflicts across devs | Split into `timers.ts`, `entries.ts`, `guards.ts` (re-exporting cleanly from `index.ts`) | Medium |
| **B-5** | **Medium** | [server/shared/rate-limit.ts](./server/shared/rate-limit.ts) | Rate limiter keyed only by `email`; no expired-row cleanup | Enables targeted lockout DoS on known emails; table grows slowly over time | Key by IP + email (or separate counters) and prune expired rows | Low–Med |
| **B-6** | **Medium** | `app/api/w/[slug]/members/[membershipId]`, `projects/[projectId]`, `tasks/[taskId]` | `typeof body.expectedVersion === "number"` instead of Zod `.int().positive()` | Floats/negative/`NaN` bypass guard and can trigger `22P02` (`500`) | Validate with `z.number().int().positive().optional()` | Low |
| **B-7** | **Medium** | `app/api/w/[slug]/projects/route.ts` | Calls both `getProjectsWithTasks` and `getTrackingProjects` on every `GET` | Queries `projects` and `tasks` twice unnecessarily | Derive `trackingProjects` from `getProjectsWithTasks` or split endpoint | Low |
| **B-8** | **Medium** | `app/w/[slug]/timer/page.tsx`, `timesheet/[weekStart]/page.tsx` | Missing page-level `requireMembership(slug)` | Best practice in Next.js App Router is auth check inside every page, not relying only on `layout.tsx` | Call `requireMembership(slug)` (cached via React `cache()` — zero extra DB query!) | Low |
| **B-9** | **Medium** | `package.json` | `eslint@^10` unmet peer warning on 3 `eslint-config-next` plugins | Potential future lint breakage | Pin `"eslint": "^9"` until `eslint-config-next` supports v10 | Low |
| **B-10** | **Medium** | `lib/time/index.ts`, `server/timesheets/submit.ts`, `server/workspaces/service.ts` | Duplicated `addDays`, `getLocalDate*`, `lockUser`, `ensureTimesheet`, `formatDuration*`; hardcoded `"Asia/Kolkata"` in `createMember()`; UTC dates in `holidays-tab.tsx` / `reports/types.ts` | Subtle midnight TZ drift (00:00–05:30 IST) and duplicate logic | Consolidate pure date helpers in `lib/time/` using `@date-fns/tz` and workspace TZ; consolidate `lockUser`/`ensureTimesheet` in `server/timesheets/shared.ts` | Low–Med |
| **B-11** | **Medium** | `app/api/reports/export/route.ts`, `server/shared/validation.ts` | Inconsistent error shape (`{ error: string }` vs `handleApiError`); two validation styles (`parseInput` vs `safeParse`) | Forces callers to branch on error shape | Use `handleApiError` and `parseInput` uniformly | Low |
| **B-12** | **Medium** | `server/auth/index.ts` | `authorize()` hardcodes `DEFAULT_WORKSPACE_SLUG` | Blocks multi-workspace login later | Check existence of *any* active membership at login | Low |

### Category C — Future Enhancements (As Product Grows)

- **C-1 (`Low`):** Remove unused/redundant packages (`clsx`, `tailwind-merge`, `next-themes`, `@auth/drizzle-adapter` if staying Credentials-only) and standardize `cn` imports through `@/lib/utils`.
- **C-2 (`Low`):** Build reusable `Sheet` (`@base-ui/react/dialog`) for `tasks-drawer.tsx` (Escape/backdrop close/focus trap), extract `DataTableShell` & `StatusBadge`, replace raw `<select>`/`<table>` with shadcn primitives, make `Dialog` outside-press opt-in.
- **C-3 (`Low`):** Unify `/api/me/timer` & `/api/reports/export` under `/api/w/[slug]/...` and expand `lib/openapi.ts` to cover all endpoints (or generate from Zod schemas).
- **C-4 (`Low`):** Add `Strict-Transport-Security` and `Content-Security-Policy` headers in `next.config.ts`.
- **C-5 (`Low`):** Add streaming/row cap to `getReportExportRows()` and pagination to `members`/`projects`/`holidays`/`day-overrides`.
- **C-6 (`Low`):** Replace `sign-in-form.tsx` autofill `readOnly` hack with `autoComplete="email"` / `"current-password"`, add Corepack/pnpm 12 note to `README.md`, and settle `[D-01]` (`next-auth@beta` vs Better Auth) + dark mode scope + password-reset JWT invalidation.
- **C-7 (`Medium`):** Add structured logging (e.g., `pino`) and error tracking (Sentry) once real users onboard.

---

## 13. Recommended Folder Structure

*(Minimal, incremental evolution of the current structure — preserves existing 3-dev module ownership and introduces zero unnecessary abstraction.)*

```text
developer_timesheet/
├── app/
│   ├── (auth)/sign-in/page.tsx
│   ├── api-docs/page.tsx                       # Keep admin/dev gated if needed
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── health/route.ts
│   │   ├── openapi/route.ts
│   │   └── w/[slug]/                           # Single canonical workspace API prefix
│   │       ├── day-overrides/
│   │       ├── holidays/
│   │       ├── members/
│   │       ├── projects/
│   │       ├── reports/export/route.ts         # Moved from /api/reports/export
│   │       ├── tasks/
│   │       ├── time-entries/
│   │       ├── timer/{route.ts, stop/route.ts} # Consolidates /api/me/timer
│   │       ├── timesheets/[weekStart]/
│   │       └── approvals/                      # Optional if unifying off Server Actions
│   └── w/[slug]/                               # Clean pages (remove 3 dead actions.ts files)
│       ├── admin/members/page.tsx
│       ├── approvals/page.tsx
│       ├── projects/page.tsx
│       ├── reports/page.tsx
│       ├── timer/page.tsx                      # Add cached requireMembership(slug)
│       ├── timesheet/[weekStart]/page.tsx      # Add cached requireMembership(slug)
│       └── error.tsx / loading.tsx / not-found.tsx / layout.tsx / page.tsx
├── components/
│   ├── api-docs/ | auth/ | layout/ | members/ | projects/ | approvals/ | reports/ | tracking/
│   ├── shared/                                 # confirm-dialog, password-input, data-table-shell, status-badge
│   └── ui/                                     # Pure shadcn/Base UI primitives (+ sheet.tsx)
├── db/                                         # Unchanged (already well-structured!)
├── lib/
│   ├── api-client.ts | constants.ts | openapi.ts | utils.ts
│   ├── permissions/index.ts
│   ├── schemas/{index, catalog, members, holidays, tracking, timesheets, reports}.ts
│   ├── time/index.ts                           # Single source of truth (addDays, getPresetDateRange, TZ helpers)
│   └── types/{approvals, catalog, holidays, members, reports, tracking}.ts
├── server/
│   ├── auth/{index, password}.ts
│   ├── catalog/service.ts
│   ├── reporting/service.ts                    # Imports from lib/types & lib/time (never components/)
│   ├── shared/{db-errors, errors, http, rate-limit, validation}.ts
│   ├── timesheets/{approvals, shared, submit}.ts
│   ├── tracking/{entries, guards, timers, index}.ts
│   └── workspaces/{holidays, service}.ts
└── tests/{unit, integration, e2e}/
```

---

## 14. Must-Fix Recommendations (Before Sharing POC URL)

1. Run `pnpm run db:migrate` on the deployed DB so `login_attempts` exists (**A-1**).
2. Run `pnpm run build` cleanly in local/CI (**A-2**).
3. Fix `stopActiveTimerFromBanner()` to delegate to `stopTimer()` in `server/tracking/service.ts` (**A-3**).
4. Pass `status: filters.status` into `exportQuery` in `components/reports/reports-view.tsx` (**A-4**).
5. Confirm production env vars (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`), skip `db:seed`, smoke-test `/api/health` + core user flows, and confirm `/api-docs` audience (**A-5**).

---

## 15. Future Improvement Roadmap

- **Before POC Demo (1–2 hours):** Complete Category A (`A-1` to `A-5`).
- **Sprint 1 Post-Approval (Foundation Lock):** Remove dead `actions.ts` files and pick one transport (`B-1`), break `server/ → components/` imports (`B-2`), split `server/tracking/service.ts` (`B-4`), deduplicate `GET /projects` (`B-7`), add page-level `requireMembership` (`B-8`), harden `rate-limit.ts` & `expectedVersion` (`B-5`, `B-6`), pin `eslint@^9` (`B-9`), consolidate `lib/time/` helpers (`B-10`).
- **Sprint 2+ (Scale & Hardening):** Add Vitest + Playwright + CI (`B-3`), standardize API routes/errors/OpenAPI (`B-11`, `C-3`), UI primitive cleanup (`C-1`, `C-2`), CSP/HSTS (`C-4`), export streaming/pagination (`C-5`), structured logging + Sentry (`C-7`).

---

## 16. Final Architectural Recommendation

### Decision: **GO WITH RECOMMENDATIONS**

**Why:**
- **POC deployment readiness:** All core flows (Auth, Timer, My Week, Approvals, Reports, CSV Export, Projects/Tasks, Members/Holidays) are implemented end-to-end with zero TypeScript errors, zero ESLint errors, zero circular dependencies, zero exposed frontend secrets, zero hardcoded `localhost` URLs, proper error/not-found boundaries, and a live DB health endpoint.
- **Future product readiness:** The PostgreSQL schema, composite multi-tenant foreign keys, advisory locks, optimistic concurrency design, `server-only` isolation, and modular monolith layout are **genuinely strong** — you can safely continue building the full product directly on this repository without a rewrite.
- **Why not unconditional "GO":** Verify `db:migrate` (`0002_panoramic_drax.sql`) and `pnpm run build` before deploy (`A-1`, `A-2`), fix the small `stopActiveTimerFromBanner` logic divergence (`A-3`) and CSV `status` param (`A-4`), and plan **Category B** cleanup (`B-1`–`B-4`, especially dead Server Actions, `server/ → components/` imports, and automated tests) right after Product Owner sign-off.
