# Developer Timesheet (AndorTech) — Remaining Work Plan (3 Developers)

> **Status:** Login, route protection, real Sidebar session, **11 PostgreSQL tables**, and **seed data** are **DONE ✅**.
> **Remaining:** **6 inner pages** (split **2 pages per developer**) + **3 API route handlers**. **Zero schema changes needed!**

---

## 1. Already Completed (Do NOT Rebuild ✅)

- **Project foundation:** Next.js `16.5.3` (App Router) + React `19.3.1` + TypeScript `5` + Tailwind CSS `4.3.3` + `pnpm` + **shadcn/ui** (11 starter components in `components/ui/`) + security headers (`next.config.ts`).
- **Database & Migration live on Neon (`neondb`):** `db/migrations/0000_marvelous_white_tiger.sql`
  - `db/schema/auth.ts` → `users` *(with `password_hash`)*
  - `db/schema/workspaces.ts` → `workspaces`, `memberships`
  - `db/schema/catalog.ts` → `projects`, `tasks`
  - `db/schema/timesheets.ts` → `timesheets`, `approval_events`
  - `db/schema/tracking.ts` → `active_timers`, `time_entries`
  - `db/schema/holidays.ts` → `holidays`, `day_entry_overrides` *(weekend Sat/Sun + public holiday locks with per-employee Admin override)*
- **Seed Data live (`db/seed.ts` — idempotent):**
  - Workspace: `AndorTech` (`slug: "andortech"`)
  - 4 demo users: `admin@andortech.test`, `manager@andortech.test`, `member1@andortech.test`, `member2@andortech.test` *(password from `.env` `SEED_DEFAULT_PASSWORD`)*
  - 3 projects: `Enabled Services`, `M2H`, `Prime Inventory Trace`
  - 3 tasks in each project: `Development`, `Meetings`, `Testing`
  - 3 sample timesheets (`open`, `submitted`, `approved`) + 6 entries + 3 `approval_events`
- **Auth & Layout (Page 1 of 7 DONE ✅):**
  - `/sign-in` *(Email + Password login UI)* & `app/api/auth/[...nextauth]/route.ts`
  - `server/auth/password.ts` *(Node `crypto.scrypt` + `timingSafeEqual`)*
  - `server/auth/index.ts` *(`auth`, `requireUser()`, `requireMembership(slug)`, `getPendingApprovalsCount(ctx)`)*
  - `proxy.ts` *(redirects logged-out `/w/*` requests to `/sign-in`)*
  - `/` *(redirects logged-out → `/sign-in`, logged-in → `/w/andortech/timer`)*
  - `components/layout/app-sidebar.tsx` + `app/w/[slug]/layout.tsx` *(real user, role badges, Sign Out, live pending badge)*
  - Role guards on `/w/[slug]/approvals` and `/w/[slug]/admin/members`

---

## 2. What Is Left — **6 Pages & 3 API Routes**

### Remaining Pages (6 Left)
| # | Route | Page | Access | Owner |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `/w/andortech/admin/members` | Members, Roles, Approver, Reset Password, Deactivate | `admin` | **Dev 1** |
| 2 | `/w/andortech/projects` | Projects & Tasks *(inline Client name + Tasks drawer)* | All *(view)*; `manager`/`admin` *(edit)* | **Dev 1** |
| 3 | `/w/andortech/timer` | Today / Live Timer Bar + Today's Entries + Manual Entry Modal | All roles | **Dev 2** |
| 4 | `/w/andortech/timesheet/[weekStart]` | My Week *(Summary Grid + Entries + Submit/Withdraw + History)* | All roles | **Dev 2** |
| 5 | `/w/andortech/approvals` | Approvals Queue *(`Pending` / `Approved` / `Rejected` + Review/Reopen Modal)* | `manager`, `admin` | **Dev 3** |
| 6 | `/w/andortech/reports` | Reports *(`Summary` / `Detailed`)* + Scoped CSV Download | All roles *(scoped)* | **Dev 3** |

### Remaining HTTP Route Handlers (3 Left)
| Method & Path | Purpose | Owner |
| :--- | :--- | :--- |
| `GET /api/me/timer` | Returns current user's running timer + `serverNow` | **Dev 2** |
| `GET /api/reports/export` | Role-scoped streaming CSV export (`papaparse` + formula-injection guard) | **Dev 3** |
| `GET /api/health` | Update placeholder to run a real `SELECT 1` DB check | **Dev 3** |

*(All form/button mutations inside pages use Next.js **Server Actions** calling `server/*/service.ts`.)*

---

## 3. Shared Security & Data Rules (All 3 Devs)

1. **Always call `const ctx = await requireMembership(slug);`** at the top of every Server Action and Route Handler — never trust roles or `userId` sent from the browser!
2. **Use `durationSeconds` as an integer** (`1..86400`), never decimal floats.
3. **Store UTC timestamps (`startAt`, `endAt`) + `localDate` (`YYYY-MM-DD`).**
4. **Never hard-delete** users, projects, tasks, or entries — use `status = 'deactivated'`, `archivedAt`, and `deletedAt`.
5. **All 3 roles can view & download CSV reports**, automatically scoped on the server:
   - `member` → own entries only
   - `manager` → own + direct reports only
   - `admin` → all AndorTech entries
6. **Weekends (Sat/Sun) & Public Holidays are locked by default:**
   - Weekends are detected in code via `isWeekend(localDate)` (`lib/time/index.ts`).
   - Public holidays live in `holidays`.
   - Admin can unlock **any** holiday or Sat/Sun for **specific employees only** via `day_entry_overrides` (tab inside `/w/andortech/admin/members`).
7. **Zero DB migrations needed** — all 11 tables are already live in Neon.

---

## 4. Developer 1 — Admin Members & Projects/Tasks *(2 Pages)*

**Branch:** `feat/dev1-members-projects`
**Pages:** `/w/andortech/admin/members`, `/w/andortech/projects`

### Frontend Tasks
- **`/w/andortech/admin/members`**:
  - Table: Name, Email, Role pills (`member` / `manager` / `admin`), Approver name, Status pill (`Active` / `Deactivated`), Actions.
  - **+ Add Member** modal (Name, Email, Role checkboxes [`member` always checked], Approver dropdown, Temporary Password input).
  - **Edit Roles / Approver** modal.
  - **Reset Password** modal (new temp password input).
  - **Deactivate / Reactivate** toggle button with confirmation & toast.
- **`/w/andortech/projects`**:
  - Table: Project Name, Code, Client Name *(inline text)*, Billable Default badge, Task count, Status (`Active` / `Archived`), Actions.
  - **+ New Project / Edit Project** modal (Name, Code, Color, Client Name, Billable Default toggle).
  - **Archive / Restore** toggle button.
  - **Manage Tasks** slide-over drawer (list tasks inside that project + add/edit/archive task).
  - Hide create/edit/archive controls for `member` (read-only view).
- **2nd Tab inside `/w/andortech/admin/members`: `Holidays & Overrides` *(no extra page!)***:
  - **Company Holidays** table + `+ Add Holiday` (Date, Name) + `Delete`.
  - **Employee Day Overrides** table + **`+ Unlock Date`** modal (pick any holiday or Sat/Sun date, check specific employees, optional reason, Save).

### Backend / API Tasks
- **`server/workspaces/service.ts`** *(all guarded by `ctx.roles.includes("admin")` + Zod)*:
  - `getMembers(ctx)` — list members joined with `users` + approver name.
  - `createMember(ctx, input)` — lowercase email, hash password with `hashPassword()` from `server/auth/password.ts`, insert `users` + `memberships` inside `db.transaction`.
  - `updateMember(ctx, membershipId, input)` — update `roles[]` (always keep `"member"`) & `approverMembershipId` (cannot be self). **Block removing `admin` from the last active admin.**
  - `resetMemberPassword(ctx, userId, newPassword)` — hash & update `users.passwordHash`.
  - `toggleMemberStatus(ctx, membershipId)` — switch `active` ↔ `deactivated` (**block deactivating self or last active admin**).
- **`server/catalog/service.ts`**:
  - `getProjectsWithTasks(ctx)` — **shared helper Dev 2 & Dev 3 can also import!**
  - `createProject`, `updateProject`, `toggleArchiveProject` *(`manager` or `admin` only)*.
  - `createTask`, `updateTask`, `toggleArchiveTask` *(`manager` or `admin` only)*.
- **`server/workspaces/holidays.ts`** *(`admin` only)*:
  - `getHolidays(ctx)`, `addHoliday(ctx, date, name)`, `deleteHoliday(ctx, id)`
  - `getDayOverrides(ctx)`, `setDayOverrides(ctx, date, userIds[], reason?)` *(replaces unlocked employees for a holiday or Sat/Sun)*
- Thin Server Action wrappers (`app/w/[slug]/admin/members/actions.ts`, `app/w/[slug]/projects/actions.ts`).

### Database Tasks
- **Writes:** `users`, `memberships`, `projects`, `tasks`, `holidays`, `day_entry_overrides`.
- **Reads:** `workspaces`, `users`, `memberships`, `projects`, `tasks`, `holidays`, `day_entry_overrides`.
- **No schema/migration changes.**

### Done When
- [ ] Admin can create a new user with temp password, and that user can log in on `/sign-in`.
- [ ] Admin can reset a password and deactivate a user (deactivated user is immediately blocked from logging in or loading `/w/*`).
- [ ] Last active admin cannot be demoted or deactivated.
- [ ] Manager/Admin can create/archive projects & tasks; `member` can only view them.

---

## 5. Developer 2 — Live Timer & My Week *(2 Pages + 1 API Route)*

**Branch:** `feat/dev2-timer-week`
**Pages:** `/w/andortech/timer`, `/w/andortech/timesheet/[weekStart]`

### Frontend Tasks
- **`/w/andortech/timer`**:
  - Hero **Live Timer Bar**: Project dropdown, Task dropdown (filtered by project), Description input, Billable toggle, live `HH:MM:SS` clock (computed from server `startedAt`, never tick-accumulated), **Start / Stop / Discard** buttons.
  - **Today's Entries** card: total duration, Project/Task/Description, start–end time, Billable pill, Edit & Soft-Delete buttons.
  - **+ Manual Entry** modal (Date, Start Time, End Time, Project, Task, Description, Billable) showing clear inline validation / overlap errors.
- **`/w/andortech/timesheet/[weekStart]`**:
  - Header with `<` | `Week Range` | `>` switcher, Status badge (`Open` / `Submitted` / `Approved` / `Rejected`).
  - **Rejection banner** (red) showing latest `decisionComment` when `status === 'rejected'`.
  - **Read-only Weekly Summary table** (Project/Task × Mon–Sun + Row/Column/Grand totals).
  - **Timed Entries list grouped by day** (edit/delete only when `open` or `rejected`; show `Overlap` warning pill if flagged).
  - **Approval History timeline** (renders rows from `approval_events`).
  - Show subtle pills on locked days (`Weekend`, `Holiday: Christmas`, or `Unlocked` if overridden for this user).
  - **Submit Week / Resubmit Week / Withdraw** buttons.

### Backend / API Tasks
- **`lib/time/index.ts`** — Add:
  - `getWeekDates(weekStart)` → 7 `YYYY-MM-DD` dates + labels
  - `computeDurationSeconds(startAt, endAt)` → exact elapsed UTC seconds
  - `hasTimeOverlap(aStart, aEnd, bStart, bEnd)` → `aStart < bEnd && bStart < aEnd`
- **`lib/schemas/`** — Zod schemas for `startTimer`, `manualEntry`, `updateEntry`, `submitTimesheet`.
- **`server/tracking/service.ts`**:
  - `getActiveTimer(ctx)`
  - `startTimer(ctx, input)` — inside `db.transaction`: if timer running and `onRunning === "switch"`, stop old timer (save to `time_entries` + ensure timesheet) and start new timer at the same timestamp. Reject archived project/task!
  - `stopTimer(ctx, expectedVersion)` — inside `db.transaction`: delete active timer, ensure target `timesheets` row exists, insert `time_entries` (if overlapping, save with `hasOverlap = true`).
  - `updateActiveTimer(ctx, input)` & `discardTimer(ctx)`.
  - `getTodayEntries(ctx, localDate)` — excludes `deletedAt IS NOT NULL`.
  - `createManualEntry(ctx, input)` / `updateEntry(ctx, id, input)` / `softDeleteEntry(ctx, id)`:
    - Verify target week status is `open` or `rejected` (block `submitted`/`approved` with `409 TIMESHEET_LOCKED`).
    - Enforce `endAt > startAt`, `1 <= durationSeconds <= 86400`, daily total ≤ `86400`, no future `endAt` (> now + 5 min).
    - **Reject overlapping manual entries** with `409 OVERLAP`.
  - **`assertDateEditable(ctx, localDate)`** (call in `startTimer`, `createManualEntry`, `updateEntry`):
    - If `isWeekend(localDate)` OR `localDate` exists in `holidays`, require a matching row in `day_entry_overrides` for `(workspaceId, localDate, ctx.userId)`; otherwise throw `"Weekends and holidays are locked. Ask Admin to enable this date if you worked."`
    - *(For `stopTimer`, do not lose time if a running timer crosses midnight — save and flag `needsReview = true`!)*
- **`server/timesheets/submit.ts`** *(separate file from Dev 3's `approvals.ts` — zero conflicts!)*:
  - `getWeekTimesheet(ctx, weekStart)` — lazy upsert timesheet, return entries + Mon–Sun totals + `approval_events`.
  - `submitTimesheet(ctx, timesheetId, expectedVersion)` — verify `open`/`rejected`, no unresolved overlaps, no running timer in that week → update status `submitted`, bump `version`, insert `approval_events` (`submit`, `totalSeconds`, `billableSeconds`).
  - `withdrawTimesheet(ctx, timesheetId, expectedVersion)` — owner only when `submitted` → set `open`, insert `approval_events` (`withdraw`).
- **`app/api/me/timer/route.ts`** — `GET` running timer + `serverNow` ISO timestamp.
- Thin Server Action wrappers (`app/w/[slug]/timer/actions.ts`, `app/w/[slug]/timesheet/[weekStart]/actions.ts`).

### Database Tasks
- **Writes:** `active_timers`, `time_entries`, `timesheets` (lazy create / submit / withdraw), `approval_events` (`submit`, `withdraw`).
- **Reads:** `projects`, `tasks` (via Dev 1's `getProjectsWithTasks`), `timesheets`, `time_entries`, `approval_events`.
- **No schema/migration changes.**

### Done When
- [ ] Starting, switching, stopping, and discarding a timer persists cleanly across page reloads.
- [ ] Stopping a timer adds a row to `time_entries` and updates Today's list + My Week totals.
- [ ] Manual overlapping entry or >24h/day is rejected server-side with a clear error.
- [ ] Submitting a week locks editing and writes a `submit` row to `approval_events`.
- [ ] Rejected week displays the manager's comment and lets the employee edit & resubmit.

---

## 6. Developer 3 — Approvals, Reports, CSV Export & Health *(2 Pages + 2 API Routes)*

**Branch:** `feat/dev3-approvals-reports`
**Pages:** `/w/andortech/approvals`, `/w/andortech/reports`

### Frontend Tasks
- **`/w/andortech/approvals`**:
  - Tabs: `Pending (count)` \| `Approved` \| `Rejected`.
  - Queue table: Member, Week, Total Hours, Submitted Date, Status pill, Action (`Review` or `Reopen`).
  - **Review Modal Dialog**: read-only Project/Task × Mon–Sun summary, daily entry list with notes, **Approval History timeline** (`approval_events`), **Rejection Reason** textarea (required when rejecting), **Reject** (red outline) & **Approve Timesheet** (green) buttons.
  - **Reopen Dialog** (on `Approved` tab) requiring a reason.
- **`/w/andortech/reports`**:
  - Filter bar: `From Date`, `To Date`, `Project`, `Member` *(hidden for `member`; direct reports only for `manager`; all for `admin`)*, `Billable`, `Timesheet Status`, `Apply`.
  - Summary KPI strip: **Total Hours** · **Billable Hours (%)**.
  - Tabs: **`Summary` \| `Detailed`** tables (totals must match exactly!).
  - **`Download CSV`** button calling `/api/reports/export?...`.

### Backend / API Tasks
- **`server/timesheets/approvals.ts`** *(separate file from Dev 2's `submit.ts` — zero conflicts!)*:
  - Guard every function with `canApproveTimesheets(ctx.roles)` (`manager` or `admin`).
  - `getApprovalsQueue(ctx, statusTab)` — `manager` sees **only** direct reports (`memberships.approverMembershipId === ctx.membershipId`); `admin` sees all.
  - `getTimesheetReviewDetail(ctx, timesheetId)` — returns week grid, entries, and `approval_events` (return `404` if unauthorized!).
  - `approveTimesheet(ctx, timesheetId, expectedVersion)` — inside `db.transaction`: check `status === 'submitted'` & `version === expectedVersion`, **block self-approval** unless sole active admin (`selfApproved = true`), update `timesheets`, insert `approval_events` (`approve`).
  - `rejectTimesheet(ctx, timesheetId, expectedVersion, comment)` — require comment `5..2000` chars, update `status = 'rejected'`, save `decisionComment`, insert `approval_events` (`reject`).
  - `reopenTimesheet(ctx, timesheetId, expectedVersion, reason)` — require reason `5..2000` chars, allowed for `admin` or the `manager` who originally approved (`decidedBy === ctx.userId`), update `status = 'open'`, insert `approval_events` (`reopen`).
- **`server/reporting/service.ts`**:
  - **Enforce role scoping inside SQL** (never trust URL `userId`!):
    - `member` → own entries only
    - `manager` → own + direct reports only
    - `admin` → all workspace entries
  - `getSummaryReport(ctx, filters)` — SQL `SUM(duration_seconds)` grouped by `project` + `member` + `billable` (max 366-day range).
  - `getDetailedReport(ctx, filters)` — paginated rows (100/page) using identical filter helper so **Summary total === Detailed sum**.
- **`app/api/reports/export/route.ts`** — `GET` Route Handler:
  - Uses `requireMembership(DEFAULT_WORKSPACE_SLUG)` + identical scoped query.
  - Uses **`papaparse`** (`\r\n`, UTF-8 BOM `\uFEFF` for Excel).
  - **CSV Formula-Injection Protection:** Prefix any text cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
  - Sets `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="timesheet-report_andortech_<from>_<to>.csv"`.
- **`app/api/health/route.ts`** — Replace `"pending-setup"` with a real `SELECT 1` DB check using `db.execute(sql\`SELECT 1\`)`.
- Thin Server Action wrappers (`app/w/[slug]/approvals/actions.ts`).

### Database Tasks
- **Writes:** Updates `timesheets` (`status`, `decidedAt`, `decidedBy`, `decisionComment`, `selfApproved`, `version`) and inserts `approval_events` (`approve`, `reject`, `reopen`).
- **Reads:** All 9 tables for review details, scoping, and reporting aggregations.
- **No schema/migration changes.**

### Done When
- [ ] `manager` sees only direct reports in `/approvals` and cannot approve themselves or another team.
- [ ] Rejecting without a reason is blocked; rejecting with a reason updates `timesheets` + inserts `approval_events`.
- [ ] Reopening an `approved` week moves it back to `open` so the employee can edit again.
- [ ] All 3 roles can download CSV, strictly scoped to their own permitted rows (URL tampering with `?userId=` leaks nothing).
- [ ] Note starting with `=SUM(A1:A2)` is escaped to `'=SUM(A1:A2)` in the downloaded CSV.
- [ ] `/api/health` returns `database: "connected"`.

---

## 7. Team Rules & Final Checklist

### File Ownership (Zero Merge Conflicts)
| Area | Single Owner |
| :--- | :--- |
| `server/workspaces/*`, `server/catalog/*`, `app/w/[slug]/admin/members/*`, `app/w/[slug]/projects/*` | **Dev 1** |
| `server/tracking/*`, `server/timesheets/submit.ts`, `lib/time/*`, `app/api/me/timer/*`, `app/w/[slug]/timer/*`, `app/w/[slug]/timesheet/*` | **Dev 2** |
| `server/timesheets/approvals.ts`, `server/reporting/*`, `app/api/reports/export/*`, `app/api/health/*`, `app/w/[slug]/approvals/*`, `app/w/[slug]/reports/*` | **Dev 3** |

### Pre-PR Commands (Every Dev)
```cmd
pnpm.cmd run typecheck
pnpm.cmd run lint
git add .
git commit -m "feat: <short description>"
git push -u origin feat/<your-branch>
```

### Final End-to-End Test (All 3 Together)
1. Admin creates a member & project/task → new member logs in on `/sign-in`.
2. Member runs live timer, adds manual entry, tests overlap error, submits week.
3. Manager rejects with comment → Member sees red banner, edits, resubmits → Manager approves.
4. Admin reopens → Member edits → Re-approves.
5. All 3 roles open `/w/andortech/reports` & download CSV — verify scoping and Excel totals.
6. Verify unauthorized URL/action checks fail (`member` on `/approvals` & `/admin/members`; `manager` approving another team or self; `?userId=` tampering on CSV export).
