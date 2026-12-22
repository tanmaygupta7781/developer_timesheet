# Developer Timesheet (AndorTech) — 3-Developer Execution Plan

> **Purpose:** Practical, conflict-free task split for **3 developers** starting **after** the initial Next.js, shadcn/ui, Sidebar, and 9-table Drizzle PostgreSQL migration setup (already pushed to `develop`).

---

## 1. Current Baseline (Already Done ✅)

- **Stack:** Next.js `16.5.3` (App Router) + React `19.3.1` + TypeScript `5` + Tailwind CSS `4.3.3` + `pnpm` + **shadcn/ui** (11 starter components in `components/ui/`) + PostgreSQL `18.7` (Neon) + **Drizzle ORM** + Auth.js v5 (`next-auth@beta`) + Zod + `date-fns` + `papaparse`
- **Database migrated & live (`db/migrations/0000_marvelous_white_tiger.sql`):**
  1. `db/schema/auth.ts` → `users` *(includes nullable `password_hash`)*
  2. `db/schema/workspaces.ts` → `workspaces`, `memberships`
  3. `db/schema/catalog.ts` → `projects`, `tasks`
  4. `db/schema/timesheets.ts` → `timesheets`, `approval_events`
  5. `db/schema/tracking.ts` → `active_timers`, `time_entries`
- **Routes scaffolded:** `/sign-in`, `/w/andortech/timer`, `/w/andortech/timesheet/[weekStart]`, `/w/andortech/approvals`, `/w/andortech/reports`, `/w/andortech/projects`, `/w/andortech/admin/members`, `/api/health`
- **Workspace constant:** `DEFAULT_WORKSPACE_SLUG = "andortech"`, `DEFAULT_WORKSPACE_NAME = "AndorTech"` (`lib/constants.ts`)
- **Responsive sidebar built:** `components/layout/app-sidebar.tsx` *(currently uses a temporary role-preview switcher until Dev 1 wires Auth.js)*

> **No schema changes are needed** to complete all 7 pages below.
> *(Ignore `connection_check_dummy` in Neon — it was only used to test connectivity.)*

---

## 2. Locked Decisions (All 3 Devs Must Follow)

1. **Authentication:** Simple **Email + Password** (`next-auth` Credentials provider + JWT `HttpOnly` cookie).
   - Hash passwords using Node's built-in **`crypto.scrypt`** + random salt (`salt:hash`), verified with **`crypto.timingSafeEqual`**. **Never store plain-text passwords.**
   - **No extra packages** (`nodemailer`, `bcrypt`, `resend` are NOT needed).
   - **No public `/register` page** — Admin creates accounts with a temporary password and resets forgotten passwords inside `/w/andortech/admin/members`.
   - Always check `memberships.status === 'active'` and fetch `roles[]` **from PostgreSQL on every request** (never trust cached roles inside JWT).
2. **Roles (stacked on `memberships.roles[]`):**
   - `member` — Track own time, submit/withdraw own week, view projects, view/download **own** reports/CSV.
   - `manager` — Everything `member` does **+** manage projects/tasks **+** approve/reject/reopen **direct reports'** weeks **+** view/download **own + direct reports'** reports/CSV.
   - `admin` — Everything above **+** manage members/roles/approvers/password resets/deactivation **+** approve/reopen any week (no self-approval unless sole admin) **+** view/download **all** AndorTech reports/CSV.
3. **Time storage rules:**
   - Store `durationSeconds` as an **integer** (`1..86400`), never decimal floats.
   - Store UTC timestamps (`startAt`, `endAt`) **and** `localDate` (`YYYY-MM-DD`).
   - Never hard-delete `users`, `projects`, `tasks`, or `time_entries` — use `status = 'deactivated'`, `archivedAt`, and `deletedAt`.
4. **Reports & CSV access:** **All 3 roles** can view and download CSV reports, **automatically scoped on the server**. Never trust a `userId` query param from the URL.

---

## 3. All 7 Pages & 4 API Route Handlers

### Pages (7 Total)
| # | Route | Page | Access | Owner |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `/sign-in` | Sign In (Email + Password) | Public | **Dev 1** |
| 2 | `/w/andortech/admin/members` | Members, Roles, Approver, Reset Password, Deactivate | `admin` | **Dev 1** |
| 3 | `/w/andortech/projects` | Projects & Tasks (inline Client name + Tasks drawer) | All *(view)*; `manager`/`admin` *(edit)* | **Dev 1** |
| 4 | `/w/andortech/timer` | Today / Live Timer Bar + Today's Entries + Manual Entry Modal | All roles | **Dev 2** |
| 5 | `/w/andortech/timesheet/[weekStart]` | My Week (Summary Grid + Entries + Submit/Withdraw + History) | All roles | **Dev 2** |
| 6 | `/w/andortech/approvals` | Approvals Queue (`Pending` / `Approved` / `Rejected` + Review/Reopen Modal) | `manager`, `admin` | **Dev 3** |
| 7 | `/w/andortech/reports` | Reports (`Summary` / `Detailed`) + Scoped CSV Download | All roles *(scoped)* | **Dev 3** |

*(Helper routes already in place: `/` index page, `/w/[slug]` → redirects to `/timer`.)*

### HTTP Route Handlers (`app/api/**`) — 4 Total
| Method & Path | Purpose | Owner |
| :--- | :--- | :--- |
| `GET/POST /api/auth/[...nextauth]` | Auth.js v5 login / logout / session handler | **Dev 1** |
| `GET /api/me/timer` | Returns current user's running timer + `serverNow` | **Dev 2** |
| `GET /api/reports/export` | Role-scoped streaming CSV export (`papaparse` + formula-injection guard) | **Dev 3** |
| `GET /api/health` | Liveness + real `SELECT 1` PostgreSQL check | **Dev 3** |

---

## 4. Developer 1 — Auth, Seed Data, Members & Projects/Tasks

**Branch:** `feat/dev1-auth-setup`
**Pages owned:** `/sign-in`, `/w/andortech/admin/members`, `/w/andortech/projects` + Sidebar session wiring

### Database Tasks (Do `db/seed.ts` FIRST to unblock Dev 2 & Dev 3!)
- Fill in **`db/seed.ts`** *(idempotent — safe to re-run without duplicates)*:
  - 1 workspace: `{ slug: "andortech", name: "AndorTech", timeZone: "Asia/Kolkata", weekStart: 1 }`
  - 4 users (with **hashed** temp passwords — print dev credentials only in console comment, never commit real prod passwords):
    - 1 `admin` (`["member", "manager", "admin"]`)
    - 1 `manager` (`["member", "manager"]`, approver = admin)
    - 2 `member` (`["member"]`, approver = manager)
  - 3 projects (*Payments*, *Mobile App v2*, *Internal*) + 6 tasks (2 per project)
  - 3 sample `timesheets` (`open`, `submitted`, `approved`) + sample `time_entries` + matching `approval_events`
- Run `pnpm.cmd run db:seed` against Neon so all 3 devs immediately have real data.
- Tables written by Dev 1: `users`, `workspaces`, `memberships`, `projects`, `tasks`.

### Backend Tasks
- **`server/auth/password.ts`** (`import "server-only"`)
  - `hashPassword(password: string): string` using `crypto.randomBytes(16)` + `crypto.scryptSync`
  - `verifyPassword(password: string, stored: string): boolean` using `crypto.timingSafeEqual`
- **`server/auth/index.ts`**
  - Configure Auth.js v5 (`Credentials` provider, JWT session cookie, `AUTH_SECRET`)
  - Verify `passwordHash` **and** `memberships.status === 'active'` on login
  - Export **`requireUser()`** and **`requireMembership(slug)`** (queries `memberships` fresh from DB on every request!)
- **`app/api/auth/[...nextauth]/route.ts`** — Export `GET` and `POST` handlers from Auth.js
- **`proxy.ts`** *(Next.js 16 replacement for `middleware.ts`)* — Optimistic redirect to `/sign-in` when no session cookie exists on `/w/*`
- **`server/workspaces/service.ts`** *(all guarded by `admin` role + Zod)*:
  - `getMembers(ctx)`
  - `createMember(ctx, input)` — creates `users` + `memberships` inside `db.transaction`
  - `updateMember(ctx, membershipId, input)` — update roles (`member` always included!), `approverMembershipId` (cannot be self)
  - `resetMemberPassword(ctx, userId, newPassword)` — updates `passwordHash`
  - `toggleMemberStatus(ctx, membershipId)` — deactivate/reactivate (**protect last active `admin`!**)
- **`server/catalog/service.ts`**:
  - `getProjectsWithTasks(ctx)` *(shared helper Dev 2 & Dev 3 also call!)*
  - `createProject`, `updateProject`, `toggleArchiveProject` *(`manager` / `admin` only)*
  - `createTask`, `updateTask`, `toggleArchiveTask` *(`manager` / `admin` only)*
- Create thin Server Action wrappers (`app/.../actions.ts` or `server/*/actions.ts`) calling the services.

### Frontend Tasks
- **`/sign-in` (`app/(auth)/sign-in/page.tsx`)** — Clean Email + Password card using shadcn/ui, error toast/banner on wrong login, loading button, redirect to `/w/andortech/timer`.
- **`components/layout/app-sidebar.tsx`** — Replace temporary `previewRole` switcher with **real logged-in user name, roles, logout button, and live pending-approvals count**.
- **`/w/andortech/admin/members`** — Table (Name, Email, Role badges, Approver, Status), **+ Add Member** modal (with temp password input), **Edit Roles / Approver** modal, **Reset Password** modal, **Deactivate / Reactivate** action.
- **`/w/andortech/projects`** — Projects table (inline Client Name, Billable pill, Task count, Archive toggle), **+ New Project / Edit** modal, **Manage Tasks** slide-over drawer (add/edit/archive tasks). Hide create/edit/archive controls for `member`.

### Done When
- [ ] `pnpm.cmd run db:seed` runs cleanly twice without creating duplicates.
- [ ] Seeded Admin, Manager, and Member can log in/out; wrong password and deactivated users are rejected.
- [ ] Admin cannot deactivate or remove `admin` from the last active admin.
- [ ] Admin/Manager can create/archive projects & tasks, and they appear immediately in Dev 2's dropdowns.
- [ ] Unauthenticated visit to `/w/andortech/timer` redirects to `/sign-in`.

---

## 5. Developer 2 — Live Timer & My Week

**Branch:** `feat/dev2-timer-week`
**Pages owned:** `/w/andortech/timer`, `/w/andortech/timesheet/[weekStart]`

### Database Tasks
- Tables written by Dev 2:
  - `active_timers` (`userId` PK — max 1 live timer per user)
  - `time_entries` (all timed logs; soft delete via `deletedAt`)
  - `timesheets` (lazy create `ON CONFLICT DO NOTHING`, update status on `submit` / `withdraw`)
  - `approval_events` (append `submit` and `withdraw` rows)
- Reads: `projects` and `tasks` (via Dev 1's `getProjectsWithTasks`).

### Backend Tasks
- **`lib/time/index.ts`** — Add helper functions:
  - `getWeekDates(weekStart)` → returns Mon–Sun `YYYY-MM-DD` strings + display labels
  - `computeDurationSeconds(startAt, endAt)` → exact UTC elapsed seconds
  - `hasTimeOverlap(aStart, aEnd, bStart, bEnd)` → `aStart < bEnd && bStart < aEnd`
- **`lib/schemas/`** — Add Zod schemas for `startTimer`, `manualEntry`, `updateEntry`, `submitTimesheet`.
- **`server/tracking/service.ts`**:
  - `getActiveTimer(ctx)`
  - `startTimer(ctx, input)` — inside `db.transaction`: if timer already running and `onRunning === "switch"`, stop old timer (save to `time_entries` + insert/find timesheet) and start new timer at the exact same timestamp `now()`. Reject archived project/task!
  - `stopTimer(ctx, expectedVersion)` — inside `db.transaction`: delete active timer, ensure target `timesheets` row exists, insert `time_entries` row (if overlapping, save with `hasOverlap = true`), return entry.
  - `updateActiveTimer(ctx, input)` — edit project/task/description/billable/`startedAt` (not future, ≤ 24h ago) with optimistic `version` check.
  - `discardTimer(ctx)` — deletes active timer without creating an entry.
  - `getTodayEntries(ctx, localDate)` — excludes `deletedAt IS NOT NULL`.
  - `createManualEntry(ctx, input)` / `updateEntry(ctx, id, input)` / `softDeleteEntry(ctx, id)`:
    - Verify target week's timesheet status is `open` or `rejected` (block `submitted`/`approved` with `409 TIMESHEET_LOCKED`).
    - Enforce `endAt > startAt`, `1 <= durationSeconds <= 86400`, daily total ≤ `86400`, and no future `endAt` (> now + 5 min).
    - **Reject overlapping manual entries** with `409 OVERLAP`.
- **`server/timesheets/submit.ts`** *(separate file from Dev 3's `approvals.ts` — zero merge conflicts!)*:
  - `getWeekTimesheet(ctx, weekStart)` — lazy upsert timesheet, return entries + Project/Task × Mon–Sun totals + `approval_events` history.
  - `submitTimesheet(ctx, timesheetId, expectedVersion)` — inside `db.transaction`: lock row, verify `status ∈ {open, rejected}`, verify no unresolved `hasOverlap` / `needsReview`, verify no running timer started in that week, update status → `submitted`, set `submittedAt`, bump `version`, insert `approval_events` row (`submit`, `totalSeconds`, `billableSeconds`).
  - `withdrawTimesheet(ctx, timesheetId, expectedVersion)` — only owner when `status === 'submitted'`, sets status → `open`, inserts `approval_events` row (`withdraw`).
- **`app/api/me/timer/route.ts`** — `GET` running timer + `serverNow` ISO timestamp.

### Frontend Tasks
- **`/w/andortech/timer`**:
  - Hero **Live Timer Bar**: Project select, Task select (filtered by project), Description input, Billable toggle, live `HH:MM:SS` clock (computed from `startedAt`, never tick-accumulated), **Start / Stop / Discard** buttons.
  - **Today's Entries** card with total duration, Project/Task/Description, start–end time, Billable badge, Edit & Soft-Delete buttons (with confirmation).
  - **+ Manual Entry** modal (Date, Start time, End time, Project, Task, Description, Billable) showing clear inline validation / overlap errors.
- **`/w/andortech/timesheet/[weekStart]`**:
  - Week switcher (`<` | `Dec 21 – Dec 27, 2026` | `>`), Status badge (`Open` / `Submitted` / `Approved` / `Rejected`).
  - **Rejection banner** (red) showing latest `decisionComment` when `status === 'rejected'`.
  - **Read-only Weekly Summary table** (Project/Task × Mon–Sun + Row/Column/Grand totals).
  - **Timed Entries list grouped by day** (edit/delete enabled only when `open` or `rejected`; highlight `Overlap` badge if flagged).
  - **Approval History Timeline** (renders rows from `approval_events`).
  - **Submit Week / Resubmit Week / Withdraw** buttons.

### Done When
- [ ] Starting, switching, stopping, and discarding a timer works reliably across page reloads.
- [ ] Stopping a timer immediately inserts a row into `time_entries` and updates Today's list and My Week totals.
- [ ] Manual overlapping entry returns a clear error; valid entry saves and persists.
- [ ] Submitting a week locks editing and writes a `submit` row to `approval_events`.
- [ ] Rejecting a week (tested with Dev 3) shows the red reason banner and allows editing & resubmitting.

---

## 6. Developer 3 — Approvals, Reports, CSV Export & Health Check

**Branch:** `feat/dev3-approvals-reports`
**Pages owned:** `/w/andortech/approvals`, `/w/andortech/reports`

### Database Tasks
- Reads all 9 tables for approval review details, scoping, and SQL reporting aggregations.
- Updates `timesheets` (`status`, `decidedAt`, `decidedBy`, `decisionComment`, `selfApproved`, `version`) and inserts `approval_events` (`approve`, `reject`, `reopen`) inside `db.transaction`.

### Backend Tasks
- **`server/timesheets/approvals.ts`** *(separate file from Dev 2's `submit.ts` — zero merge conflicts!)*:
  - Guard every function with `canApproveTimesheets(ctx.roles)` (`manager` or `admin`).
  - `getApprovalsQueue(ctx, statusTab)`:
    - `manager` → **only** direct reports (`memberships.approverMembershipId === ctx.membershipId`).
    - `admin` → all workspace members.
  - `getPendingApprovalsCount(ctx)` *(shared helper for Dev 1's sidebar badge!)*.
  - `getTimesheetReviewDetail(ctx, timesheetId)` — returns full week grid, timed entries, and `approval_events` timeline (enforce scoping — return `404` if unauthorized!).
  - `approveTimesheet(ctx, timesheetId, expectedVersion)`:
    - Inside `db.transaction`: verify `status === 'submitted'` & `version === expectedVersion`.
    - **No self-approval** (`timesheet.userId !== ctx.userId`), *except* if user is the **sole active admin** (`selfApproved = true`).
    - Update `status = 'approved'`, `decidedAt`, `decidedBy`, `decisionComment = null`, `version + 1`.
    - Insert `approval_events` (`approve`, `totalSeconds`, `billableSeconds`).
  - `rejectTimesheet(ctx, timesheetId, expectedVersion, comment)`:
    - Require `comment` length **5..2000 chars**.
    - Same ownership/version checks; update `status = 'rejected'`, save `decisionComment`, insert `approval_events` (`reject`).
  - `reopenTimesheet(ctx, timesheetId, expectedVersion, reason)`:
    - Require `reason` length **5..2000 chars**.
    - Allowed for `admin`, or the `manager` who originally approved it (`decidedBy === ctx.userId`).
    - Update `status = 'open'`, insert `approval_events` (`reopen`).
- **`server/reporting/service.ts`**:
  - **Enforce role scoping inside SQL query** (never trust URL `userId`!):
    - `member` → `timeEntries.userId === ctx.userId`
    - `manager` → `timeEntries.userId === ctx.userId` OR user is their direct report
    - `admin` → all entries in workspace
  - `getSummaryReport(ctx, filters)` — SQL `SUM(duration_seconds)` grouped by `project` + `member` (and `billable`), max 366-day range.
  - `getDetailedReport(ctx, filters)` — paginated entry rows (100/page) matching the exact same filters so **Summary total === Detailed sum**.
- **`app/api/reports/export/route.ts`** — `GET` Route Handler:
  - Uses `requireMembership(DEFAULT_WORKSPACE_SLUG)` + identical scoped query from `server/reporting/service.ts`.
  - Formats CSV using **`papaparse`** (`\r\n`, UTF-8 BOM `\uFEFF` for Excel).
  - **CSV Formula-Injection Protection:** Any text cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with `'`.
  - Returns `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="timesheet-report_andortech_<from>_<to>.csv"`.
- **`app/api/health/route.ts`** — Replace `"pending-setup"` with a real `SELECT 1` ping using `db.execute(sql\`SELECT 1\`)`.

### Frontend Tasks
- **`/w/andortech/approvals`**:
  - Segmented tabs: `Pending (count)` \| `Approved` \| `Rejected`.
  - Queue table: Member, Week, Total Hours, Submitted Date, Status pill, Action (`Review` or `Reopen`).
  - **Review Modal Dialog**: read-only Project/Task × Mon–Sun summary, daily entry list with descriptions, **Approval History timeline**, **Rejection Reason** textarea (required when rejecting), **Reject** (red outline) & **Approve Timesheet** (green) buttons.
  - **Reopen Dialog** (on `Approved` tab) requiring a reason.
- **`/w/andortech/reports`**:
  - Filter bar: `From Date`, `To Date`, `Project`, `Member` *(hidden for `member`; direct reports only for `manager`; all for `admin`)*, `Billable`, `Timesheet Status`, `Apply`.
  - Summary KPI strip: **Total Hours** · **Billable Hours (%)**.
  - Tabs: **`Summary` \| `Detailed`** tables (matching totals!).
  - **`Download CSV`** button calling `/api/reports/export?...`.

### Done When
- [ ] `manager` sees only their direct reports in `/approvals` and cannot approve themselves or another team.
- [ ] Rejecting without a reason is blocked; rejecting with a reason updates `timesheets` + inserts `approval_events`.
- [ ] Reopening an `approved` week returns it to `open` so the employee can edit again.
- [ ] All 3 roles can download CSV, each strictly scoped to their own permitted rows.
- [ ] Note containing `=SUM(A1:A2)` is escaped to `'=SUM(A1:A2)` inside the downloaded CSV.
- [ ] `/api/health` returns `database: "connected"`.

---

## 7. Team Execution Order & Git Rules

### Execution Timeline
1. **Kickoff (First 2 hours):**
   - **Dev 1** writes & runs **`db/seed.ts`** + `server/auth/password.ts`, pushes to `develop`.
   - **Dev 2 & Dev 3** pull `develop` and immediately start building against real seeded data.
2. **Parallel Build (Days 1–3):**
   - Each dev works strictly in their own files and branch (`feat/dev1-auth-setup`, `feat/dev2-timer-week`, `feat/dev3-approvals-reports`).
   - Merge PRs into `develop` daily (`pnpm.cmd run typecheck && pnpm.cmd run lint` must pass first!).
3. **End-to-End Test & Security Check (Day 4):**
   - Full loop: *Admin creates member/project → Member runs timer + adds manual entry → Submits → Manager rejects with reason → Member fixes & resubmits → Manager approves → Admin reopens → Re-approves → All 3 roles download CSV & verify scoping.*
   - Security checks:
     - `member` visiting `/w/andortech/approvals` or `/w/andortech/admin/members` → blocked!
     - `member` editing `?userId=<other>` on `/api/reports/export` → no data leaked!
     - `manager` approving another team or own timesheet → blocked!
     - Editing `submitted` / `approved` timesheet via direct call → blocked!
     - Entering overlapping manual entry or > 24h/day → blocked!

### File Ownership Rules (Zero Merge Conflicts)
| Shared Area | Single Owner |
| :--- | :--- |
| `db/schema/*`, `db/migrations/*`, `db/seed.ts` | **Dev 1** *(announce in chat before any future migration)* |
| `server/auth/*`, `server/workspaces/*`, `server/catalog/*`, `components/layout/app-sidebar.tsx` | **Dev 1** |
| `server/tracking/*`, `server/timesheets/submit.ts`, `lib/time/*` | **Dev 2** |
| `server/timesheets/approvals.ts`, `server/reporting/*`, `app/api/reports/export/route.ts`, `app/api/health/route.ts` | **Dev 3** |

### Standard Pre-PR Commands
```cmd
pnpm.cmd run typecheck
pnpm.cmd run lint
git add .
git commit -m "feat: <short description>"
git push -u origin feat/<your-branch>
```
