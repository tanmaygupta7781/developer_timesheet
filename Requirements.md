# Time Tracker — Product and Technical Requirements

| Field | Value |
|---|---|
| Document | REQUIREMENTS.md (companion: [ROADMAP.md](ROADMAP.md)) |
| Version | 1.0 (planning baseline) |
| Date | 2026-12-21 |
| Status | Draft for build kickoff |
| Architecture diagram | [docs/architecture.png](docs/architecture.png) |

**Evidence legend used throughout this document**

- **[V]** — verified against official documentation on 2026-12-21 (links in §13 References).
- **[A]** — assumption or engineering judgement; must be confirmed during implementation.
- **[D-nn]** — open decision; see §12.2 for the recommended default.

---

## Table of contents

1. [Product overview](#1-product-overview)
2. [Roles and permissions](#2-roles-and-permissions)
3. [Functional requirements](#3-functional-requirements)
4. [Business rules and state transitions](#4-business-rules-and-state-transitions)
5. [Time rules](#5-time-rules)
6. [Data model](#6-data-model)
7. [Architecture, UX and API](#7-architecture-ux-and-api)
8. [Technology stack, local setup and deployment](#8-technology-stack-local-setup-and-deployment)
9. [Nonfunctional requirements and operations](#9-nonfunctional-requirements-and-operations)
10. [Advanced integrations (Release: Advanced)](#10-advanced-integrations-release-advanced)
11. [Example flows](#11-example-flows)
12. [Acceptance checklist and open decisions](#12-acceptance-checklist-and-open-decisions)
13. [References](#13-references)

---

## 1. Product overview

### 1.1 Problem and goals

Developers and small engineering teams need an honest, low-friction record of where their working time goes, and managers need a predictable weekly review loop. Existing tools are either heavyweight (payroll/invoicing suites) or invasive (screenshots, activity monitoring). This product focuses on **reliable, self-reported time capture with a clear weekly review and approval workflow**, and remains fully useful with **zero third-party integrations**.

| ID | Goal |
|---|---|
| G-1 | Capturing time takes under 5 seconds for the common case (one click/keystroke to start or switch a timer). |
| G-2 | Recorded time is trustworthy: no lost timers, no silent double counting, every change is attributable. |
| G-3 | A weekly loop (record → review → submit → approve/reject → correct) works without email chains or spreadsheets. |
| G-4 | Teams understand where time goes (by project, task, person, billable status) and can export it. |
| G-5 | Integrations (Jira, GitHub, GitLab, Clockify, Toggl) reduce re-typing later, but are never required. |

### 1.2 Users and personas

| Persona | Description | Primary jobs |
|---|---|---|
| **Solo developer** | Freelancer or individual using a personal workspace. | Track time per client project, mark billable, export CSV. Approvals usually off. |
| **Team developer** | Member of a team workspace. | Run timers, fix the week, submit on time, respond to rejections. |
| **Manager** | Team lead / engineering manager; often also a developer. | Review and approve direct reports' weeks, read team reports. |
| **Workspace admin** | Owner or operations lead. | Configure workspace, manage members/roles/projects, export data, handle corrections. |

### 1.3 Success measures

Targets are for the first 90 days after the MVP release with at least one real team (5–25 people) **[A]**.

| ID | Measure | Target | How measured |
|---|---|---|---|
| SM-1 | Weekly active trackers / active members | ≥ 80% | Distinct users with ≥ 1 entry per ISO week |
| SM-2 | Timesheets submitted by the workspace deadline | ≥ 85% | `submitted_at <= deadline` |
| SM-3 | Median time from submit to decision | ≤ 2 business days | `decided_at - submitted_at` |
| SM-4 | Rejection rate | ≤ 10% after the first month | rejected / decided |
| SM-5 | Timer start/stop success rate | ≥ 99.9% | Server metrics, error budget |
| SM-6 | Data-integrity incidents (lost or duplicated time) | 0 | Incident log |
| SM-7 | Median time to start a timer from app open | ≤ 5 s | Product analytics (privacy-preserving, aggregate only) |

### 1.4 Baseline assumptions

| ID | Assumption | Status |
|---|---|---|
| AS-1 | Responsive web app only; usable on phone-size screens (≥ 360 px) for timer and approvals. | Accepted |
| AS-2 | Start with one small team; data model supports many workspaces per user from day one. | Accepted |
| AS-3 | Roles: developer (`member`), `manager`, `admin`. A membership can hold several roles; permissions are the union. | Accepted |
| AS-4 | Track **actual** time with optional billable flag. No planned/scheduled time. | Accepted |
| AS-5 | Payroll, invoicing, native mobile apps, automatic surveillance (screenshots, keystroke/mouse/idle monitoring, URL tracking) are excluded. | Accepted |
| AS-6 | English UI only in MVP; locale-aware number/date formatting. | [A] |
| AS-7 | Expected scale for planning: ≤ 50 workspaces, ≤ 500 users, ≤ 2 million time entries in the first 2 years. | [A] |
| AS-8 | GitHub accounts are near-universal among target users, making GitHub OAuth a practical first sign-in provider. | [A] |

### 1.5 Changes to the baseline and reasons

| # | Change | Reason |
|---|---|---|
| C-1 | **Auth.js kept, but isolated behind a `server/auth` module, with an explicit decision point [D-01].** | Auth.js's site now states "The Auth.js project is now part of Better Auth" and offers a migration guide **[V]**. Auth.js v5 is still installed as `next-auth@beta` **[V]**. Isolation keeps a future switch cheap. |
| C-2 | **Next.js 16 uses `proxy.ts`** (formerly `middleware.ts`) for request interception. | Verified in Auth.js installation guide **[V]**. Only optimistic redirects happen there; authorization happens in server modules. |
| C-3 | **Add an email provider (Resend) in Milestone 4.** | Reminders and invitations need transactional email. Resend has a first-party Auth.js provider (enables magic links later) **[V]** (provider listed). Any SMTP-compatible provider is acceptable. |
| C-4 | **Add Sentry (or equivalent) for error tracking in Milestone 1.** | Needed for the reliability targets in §9; Vercel logs alone do not group or alert on exceptions. |
| C-5 | **Reminders on Vercel Cron require the Vercel Pro plan for hourly schedules.** | Hobby plans are limited to once-per-day cron with hour-level precision **[V]**. Workspace-local reminder times need hourly evaluation. Hobby fallback: one daily run (reduced precision). Vercel also marks Cron Jobs as legacy, to be migrated to "Schedules" **[V]** — keep the cron surface to a single route handler so migration is trivial. |
| C-6 | **Running timers live in a separate `active_timers` table** rather than as open-ended rows in `time_entries`. | Keeps `time_entries` always closed (finite duration), making reports, overlap checks and exports simpler, and enforces "one running timer per user" with a primary key. |
| C-7 | **Duration-only entries** (date + duration, no clock times) are supported (P1). | Weekly-grid entry is the fastest way to fix a forgotten day; many teams expect it. Excluded from overlap checks by definition. |

### 1.6 Scope

Releases (used consistently in both documents):

| Release | Content | Roadmap milestones |
|---|---|---|
| **MVP** | All **P0** requirements: sign-in, workspaces, members, projects/tasks, timer, manual entries, history, weekly timesheet, submit/approve/reject/reopen, reports, CSV export, weekly reminder, workspace settings, launch hardening. | M1–M4 + M6A |
| **MVP+** (fast-follow) | **P1** requirements not tied to integrations: magic-link sign-in, duration-only and grid entry, copy week, bulk approve, entry-level comments, charts, summary CSV, approval digest, in-app notifications, audit log viewer, workspace export/deletion. | Optional slices in M2–M4 |
| **Advanced** | Integrations (Jira, GitHub, GitLab, Clockify, Toggl, generic CSV import), durable job service, **P2** features (tags, budgets, rates, saved reports, period locks, API tokens). | M5 + M6B |

### 1.7 Exclusions (all releases unless re-planned)

- Payroll, invoicing, payments, tax, expenses, PTO/leave accounting.
- Native iOS/Android/desktop apps and browser extensions (the responsive web app and PWA "add to home screen" only).
- Automatic surveillance: screenshots, keystroke/mouse activity, idle detection by input monitoring, app/URL tracking, location tracking.
- Treating commits, pull requests or any external activity as proof of hours. Such data is **suggestion-only** and always requires human confirmation.
- Scheduling/resource planning, forecasting, Gantt charts.
- SSO/SAML/SCIM (candidate for a later enterprise phase) **[D-10]**.
- Offline-first editing (read-only offline banner only).

---

## 2. Roles and permissions

### 2.1 Role definitions

Roles are attached to a **membership** (user × workspace), never globally. A user can be `admin` in one workspace and `member` in another.

| Role | Meaning |
|---|---|
| `member` (developer) | Records own time; sees own data and workspace projects they can access. Every active membership has `member`. |
| `manager` | Approves timesheets of members for whom they are the **assigned approver**; sees those members' time and reports. |
| `admin` | Full workspace administration; sees all time in the workspace; can approve any timesheet except their own (see BR-16). |

**Multiple roles:** permissions are the **union** of roles. A manager who is also a developer tracks their own time as a `member`; their own timesheet is approved by *their* approver (another manager or an admin), never by themselves. A personal workspace's single user holds all three roles.

### 2.2 Permission matrix

Legend: ✔ allowed · Own = only own records · Reports = only members whose approver they are · ✖ not allowed.

| Capability | member | manager | admin |
|---|---|---|---|
| View workspace projects/tasks (non-restricted) | ✔ | ✔ | ✔ |
| Create/edit/archive projects and tasks | ✖ (configurable [D-05]) | ✔ | ✔ |
| Start/stop/edit timer | Own | Own | Own |
| Create/edit/delete entries (open or rejected week) | Own | Own | Own; others' with reason (audited) |
| View entries | Own | Own + Reports | All |
| Submit/withdraw timesheet | Own | Own | Own |
| Approve/reject timesheet | ✖ | Reports (not own) | All (not own, except BR-16 sole-admin) |
| Reopen approved timesheet | ✖ | Ones they approved | All |
| Reports | Own | Own + Reports | All |
| CSV export | Own | Own + Reports | All |
| Invite members, change roles, set approvers, deactivate | ✖ | ✖ | ✔ |
| Workspace settings, audit log, data export, deletion | ✖ | ✖ | ✔ |
| Connect personal integrations (R: Advanced) | Own | Own | Own |
| Connect workspace integrations, map projects | ✖ | ✖ | ✔ |

Cross-workspace requests always return **404 NOT_FOUND** (not 403) to avoid leaking the existence of resources.

---

## 3. Functional requirements

**Priority:** P0 = required for MVP · P1 = MVP+ fast-follow · P2 = later (Advanced).
**Format:** each requirement has a stable ID, priority, release, user story and numbered, testable acceptance criteria (AC). IDs are referenced from [ROADMAP.md](ROADMAP.md).

### 3.1 Identity, workspaces and membership (WS)

**FR-WS-01 — Sign in with GitHub** · P0 · MVP
*As a developer, I want to sign in with my GitHub account so that I don't manage another password.*
1. Unauthenticated access to any `/w/*` route redirects to `/sign-in?callbackUrl=…`; after sign-in the user lands on the callback URL if it is same-origin, otherwise `/`.
2. First sign-in creates a `users` row (email, name, avatar) and links the GitHub account in `accounts`.
3. Sign-in requests only identity scopes (`read:user`, `user:email`); no repository access is requested at sign-in.
4. Sign-out invalidates the database session; a reused session cookie returns 401 on the next API call.
5. A GitHub account without a verified email is rejected with a clear message.

**FR-WS-02 — Personal workspace on first sign-in** · P0 · MVP
*As a solo developer, I want a ready workspace so that I can track time immediately.*
1. On first sign-in, a workspace of `kind = personal` is created with the user holding `member`, `manager`, `admin`; approvals disabled; time zone = browser-detected IANA zone (fallback `UTC`).
2. Personal workspaces cannot invite other members (UI hidden, API returns 422 `WORKSPACE_PERSONAL`). They can be converted to team workspaces by the owner [D-07].

**FR-WS-03 — Create team workspace** · P0 · MVP
1. Any signed-in user can create a team workspace with name (2–80 chars), unique slug (`^[a-z0-9-]{3,40}$`), time zone, week start day.
2. Creator becomes `member`+`manager`+`admin`. Approvals default to **required**.

**FR-WS-04 — Invite members** · P0 · MVP
*As an admin, I want to invite teammates by email with roles so that they join the right workspace.*
1. Admin enters 1–50 emails, roles and an optional approver; each invite produces a single-use token (stored hashed), valid 7 days.
2. Email delivery uses the transactional email provider; in MVP before email (M1–M3) the admin can copy an invite link.
3. Re-inviting the same pending email revokes the previous token.
4. Inviting an existing active member returns a validation error per email; other emails still succeed (partial success reported).

**FR-WS-05 — Accept invitation** · P0 · MVP
1. Visiting `/invite/{token}` while signed in with any account creates the membership; while signed out, the user signs in and is returned to the invite.
2. Expired, revoked or used tokens show a non-revealing error page with "ask your admin for a new invite".
3. Acceptance is idempotent: double-clicking produces exactly one membership.

**FR-WS-06 — Manage roles and approvers** · P0 · MVP
1. Admin can add/remove `manager`/`admin` roles; `member` cannot be removed from an active membership.
2. Admin assigns each member an approver (a membership with `manager` or `admin` in the same workspace, not themselves).
3. Changing roles takes effect on the next request (authorization reads the database each request).
4. Removing the last `admin` is rejected (FR-AD-02).

**FR-WS-07 — Deactivate and reactivate member** · P0 · MVP
1. Deactivation stops any running timer in that workspace at the deactivation time (entry flagged `auto_stopped`), blocks further access to the workspace, and keeps all historical data.
2. Their pending (submitted) timesheets remain in the approval queue.
3. Reactivation restores access and roles; no data is lost.

**FR-WS-08 — Workspace switcher** · P0 · MVP
1. Users with multiple memberships switch via a header menu; the URL slug (`/w/{slug}/…`) is the source of truth for context.
2. The global running-timer indicator is visible regardless of current workspace and links to the timer's workspace.

**FR-WS-09 — Profile and time zone** · P0 · MVP
1. User sets display name and IANA time zone (searchable list), with a prompt when the browser zone differs from the profile zone.
2. Changing time zone affects **new** entries only; existing entries keep their stored zone (TR-04).

**FR-WS-10 — Email magic-link sign-in** · P1 · MVP+
1. Users without GitHub can sign in by email link (Auth.js email provider + verification tokens table); links expire in 15 minutes and are single use.

### 3.2 Projects and tasks (PT)

**FR-PT-01 — Create and edit projects** · P0 · MVP
*As a manager, I want to define projects so that time is categorized consistently.*
1. Fields: name (unique per workspace among non-archived, case-insensitive), optional code (unique, `^[A-Z0-9_-]{1,12}$`), color (from an accessible palette), optional client name, `billable_default` (bool).
2. Edits are versioned (optimistic concurrency) and audited.

**FR-PT-02 — Archive and restore projects** · P0 · MVP
1. Archived projects disappear from pickers and cannot receive new entries or timers (BR-11).
2. Existing entries remain visible in timesheets and reports with an "archived" badge.
3. Restore makes the project selectable again. Hard delete is only allowed for projects with zero entries.

**FR-PT-03 — Tasks** · P0 · MVP
1. Tasks belong to exactly one project; fields: name (unique per project), optional `external_ref` (e.g. `PAY-123`), archived flag.
2. A project setting `task_required` (default false) forces task selection on entries.
3. Archiving a task follows BR-12.

**FR-PT-04 — Restricted project access** · P1 · MVP+
1. Project `visibility = restricted` limits tracking to listed members; others cannot see it in pickers; reports for admins still include it.

**FR-PT-05 — Tags** · P2 · Advanced — free-form workspace tags on entries, filterable in reports.

**FR-PT-06 — Project hour budgets and alerts** · P2 · Advanced — budget hours per project/period; notify managers at 80% and 100%.

### 3.3 Timer (TM)

**FR-TM-01 — Start timer** · P0 · MVP
*As a developer, I want to start a timer with one action so that tracking doesn't interrupt my work.*
1. User selects project (required), optional task, description (≤ 2,000 chars) and billable (defaults from project); pressing Start creates an active timer with `started_at = server now`.
2. The UI shows elapsed time updating every second without server calls; elapsed time is computed from `started_at` (never by counting ticks).
3. If a timer is already running, the default UI action is **switch** (FR-TM-03); the API default is `onRunning = "fail"` returning 409 `TIMER_ALREADY_RUNNING` with the running timer in the body.
4. Repeating the same request with the same `Idempotency-Key` returns the same timer and creates nothing new.
5. Starting on an archived project returns 422 `PROJECT_ARCHIVED`.

**FR-TM-02 — Stop timer** · P0 · MVP
1. Stop converts the active timer into a time entry with `end_at = server now` (or a user-provided stop time ≥ `started_at` and ≤ now), computes duration and local date (TR-05), and deletes the active timer, atomically.
2. Stopping when nothing is running returns 409 `TIMER_NOT_RUNNING`, unless the same idempotency key already produced an entry, in which case that entry is returned with 200.
3. If the resulting entry overlaps another entry, it is saved and **flagged** (BR-04) and the user sees a non-blocking warning with a "resolve" link.
4. If the entry's week is not editable (submitted/approved), stop still succeeds; the entry is attached to that week as `needs_review` and the user is told to withdraw/reopen (BR-09). Data is never lost.

**FR-TM-03 — Switch timer** · P0 · MVP
1. With `onRunning = "switch"`, the server stops the running timer at time *T* and starts the new one at the same *T* in one transaction, so there is no gap and no overlap.

**FR-TM-04 — Edit running timer** · P0 · MVP
1. User can change project, task, description, billable, and `started_at` (not in the future; not more than 24 h ago) while running.
2. Edits use the timer's `version`; stale edits return 409 `VERSION_CONFLICT` with the current timer.

**FR-TM-05 — Discard running timer** · P0 · MVP
1. Discard deletes the active timer without creating an entry after a confirmation dialog; an audit record is written.

**FR-TM-06 — Consistency across tabs and devices** · P0 · MVP
1. The timer state is fetched on page load, on window focus, and every 60 s while visible; a `BroadcastChannel` syncs tabs of the same browser immediately.
2. If the server state differs from the client (e.g. stopped on another device), the UI updates within 60 s or immediately on focus, and shows a toast "Timer was stopped on another device".

**FR-TM-07 — Long-running timer handling** · P0 · MVP
1. After `workspace.max_timer_hours` (default 10 h) the UI shows a persistent banner: "Still working? Keep running / Stop at…".
2. A scheduled job stops timers running longer than 24 h, setting `end_at = started_at + max_timer_hours`, flagging the entry `auto_stopped` and `needs_review`; the user is notified (in-app and, when enabled, email).
3. Entries flagged `needs_review` block weekly submission until confirmed or edited (BR-06).

**FR-TM-08 — Continue from a recent entry** · P1 · MVP+
1. Each entry in the recent list has a "continue" action that starts a timer with the same project/task/description/billable.

**FR-TM-09 — Keyboard shortcuts and command palette** · P1 · MVP+
1. `s` start/stop, `n` new manual entry, `/` focus search, `⌘/Ctrl+K` command palette; shortcuts are disabled in text inputs and documented in a help dialog.

### 3.4 Manual entries and editing (TE)

**FR-TE-01 — Manual timed entry** · P0 · MVP
*As a developer, I want to add time I forgot to track so that my week is complete.*
1. Input: date, start time, end time (or start + duration) in the user's time zone, project, optional task, description, billable.
2. End before or equal to start → 422; duration > 24 h → 422; end in the future (> now + 5 min) → 422.
3. Nonexistent local times (DST gap) → 422 with message; ambiguous times (DST overlap) require choosing the offset (TR-07).
4. Overlap handling follows BR-04 (`reject` by default for manual input).

**FR-TE-02 — Duration-only entry** · P1 · MVP+
1. Input: date, duration (`1:30`, `1.5h`, `90m` accepted), project, task, description. Stored with `start_at`/`end_at` null.
2. Excluded from overlap checks; daily total > 24 h is rejected.

**FR-TE-03 — Edit entry** · P0 · MVP
1. Owner can edit any field while the entry's timesheet is `open` or `rejected` (BR-09).
2. Each successful edit increments `version` and writes a revision (FR-TE-06). Stale `version` → 409 `VERSION_CONFLICT` showing a field-level diff and "reload".
3. Moving an entry to another week requires both weeks to be editable.
4. Admin edits of others' entries require a reason (≥ 5 chars) and notify the owner.

**FR-TE-04 — Delete and restore entry** · P0 · MVP
1. Delete is a soft delete (`deleted_at`), allowed under the same rules as edit; an "Undo" toast is shown for 10 s.
2. Deleted entries are excluded from timesheets, reports and exports; history keeps a revision.
3. Soft-deleted entries are purged after 30 days (§9.4).

**FR-TE-05 — Overlap detection** · P0 · MVP
1. On every create/edit/stop, the server checks the user's timed entries in the same workspace **and across workspaces** [D-03] for range intersection (`[start, end)` semantics; touching edges are not overlaps).
2. Under policy `reject` (default for manual create/edit) the server returns 409 `OVERLAP` listing conflicting entries; under `flag` the entry is saved with `has_overlap = true` on all participating entries.
3. Timer stops and imports never get rejected for overlap; they are flagged.
4. The timesheet view highlights flagged entries; submission is blocked while any flag is unresolved unless the user acknowledges with a note (BR-04).

**FR-TE-06 — Entry edit history** · P0 · MVP
1. Every create/update/delete/restore writes a `time_entry_revisions` row with actor, timestamp, changed fields (before/after), reason, and request id.
2. Owners, their approvers and admins can view history in an entry drawer; history is read-only and cannot be deleted by any role.

**FR-TE-07 — Duplicate entry / copy previous week** · P1 · MVP+
1. "Duplicate" creates an editable copy dated today.
2. "Copy last week's rows" in the timesheet creates duration-only rows (project/task, zero hours) for the current week — never copies hours automatically.

**FR-TE-08 — Bulk edit** · P2 · Advanced — change project/task/billable for selected entries in editable weeks.

### 3.5 Weekly timesheets (TS)

**FR-TS-01 — Weekly timesheet view** · P0 · MVP
*As a developer, I want to see my week at a glance so that I can fix gaps before submitting.*
1. Shows Mon–Sun (or configured week start) columns × project/task rows with per-day and per-row totals, plus an entry list grouped by day.
2. Navigation: previous/next week, "this week", date picker; URL `/w/{slug}/timesheet/{weekStart}`.
3. Status badge (`open`, `submitted`, `approved`, `rejected`) and the latest decision comment are visible at the top.

**FR-TS-02 — Grid entry** · P1 · MVP+
1. Typing a duration in a grid cell creates/updates one duration-only entry for that row/day; clearing the cell deletes it (with undo). Cells containing timed entries are read-only totals that open the entry list.

**FR-TS-03 — Totals and validation warnings** · P0 · MVP
1. Warnings (non-blocking): day > 12 h, week > 60 h, weekday with 0 h, entries without task when the project prefers tasks.
2. Blocking issues: unresolved overlaps, `needs_review` entries, running timer started inside this week.

**FR-TS-04 — Submit week** · P0 · MVP
1. Submit is enabled only when there are no blocking issues; submitting a week with 0 h requires an explicit confirmation.
2. On success: status → `submitted`, entries become read-only, approver is notified, an approval event with a totals snapshot is stored.
3. Duplicate submissions are idempotent (BR-05).
4. When approvals are disabled, submit transitions directly to `approved` (`auto_approve` event) (FR-AP-08).

**FR-TS-05 — Withdraw submission** · P0 · MVP
1. The owner can withdraw a `submitted` week (not yet decided) → `open`; approver notification is cleared.

**FR-TS-06 — Status and history** · P0 · MVP
1. A timeline shows every transition with actor, time and comment.

### 3.6 Approvals (AP)

**FR-AP-01 — Approval queue** · P0 · MVP
*As a manager, I want a queue of submitted weeks so that I can review them quickly.*
1. Lists `submitted` timesheets where the viewer is the effective approver (BR-16), sorted by oldest submitted; filters by week and member; admins can toggle "all".
2. Shows member, week, total hours, billable hours, flags count (acknowledged overlaps, edits after rejection), and submitted-at.

**FR-AP-02 — Review detail** · P0 · MVP
1. Shows the week grid, entry list with descriptions, acknowledged-overlap notes, edit history indicators (entries changed since last rejection are highlighted), and prior comments.

**FR-AP-03 — Approve** · P0 · MVP
1. Approve sets `approved`, records `decided_by/decided_at`, stores a snapshot hash of entries, and notifies the owner.
2. Approving a timesheet whose `version` changed since loading returns 409 `VERSION_CONFLICT` (e.g. withdrawn meanwhile).

**FR-AP-04 — Reject with comment** · P0 · MVP
1. A comment of 5–2,000 characters is **required**; status → `rejected`; owner is notified with the comment.
2. Owner can edit entries in a `rejected` week and resubmit; the next review highlights changed entries.

**FR-AP-05 — Entry-level review comments** · P1 · MVP+
1. Approver can attach comments to specific entries when rejecting; owner sees them inline.

**FR-AP-06 — Reopen approved timesheet** · P0 · MVP
1. Admins, or the manager who approved it, can reopen with a required reason; status → `open`; owner and previous approver are notified; the reopen is audited.
2. If entries were already pushed to an external system (Advanced), the reopen screen warns that external worklogs will be updated on next approval.

**FR-AP-07 — Bulk approve** · P1 · MVP+
1. Select up to 50 submitted weeks without flags and approve in one action; result reports per-item success/failure.

**FR-AP-08 — Approvals-disabled mode** · P0 · MVP
1. Workspace setting `approvals_required = false` makes submit auto-approve; locks still apply; reopen remains available to the owner (who is admin in personal workspaces).

### 3.7 Reports (RP)

**FR-RP-01 — Summary report** · P0 · MVP
*As a manager, I want totals by project and person so that I can see where time goes.*
1. Filters: date range (max 366 days), members (scoped by FR-RP-04), projects, tasks, billable (all/yes/no), timesheet status (any/approved only/submitted+approved), include archived projects (default yes).
2. Group by one or two dimensions: project, task, member, day, week, month, billable.
3. Shows hours (decimal and h:mm per user preference), billable hours, non-billable hours, share %.
4. Totals equal the sum of the detailed report for the same filters (property-tested).

**FR-RP-02 — Detailed report** · P0 · MVP
1. Paginated entry list (cursor-based, 100 per page) with all entry fields, status, flags, rounded and unrounded duration.

**FR-RP-03 — Billable calculations** · P0 · MVP
1. Billable hours = sum of rounded durations of entries with `billable = true` (BR-13, BR-14). Amounts (money) are P2 (FR-RP-07).

**FR-RP-04 — Report visibility scoping** · P0 · MVP
1. Members see only their own data; managers see own + members they approve; admins see all. Scoping is enforced in the query layer, not only the UI; tests prove a manager cannot fetch a non-report's data by crafting filters.

**FR-RP-05 — Charts** · P1 · MVP+ — stacked bar by day/week and donut by project, each with an accessible data table alternative.

**FR-RP-06 — Saved reports** · P2 · Advanced — named filter sets per user, shareable within workspace.

**FR-RP-07 — Billable amounts with rates** · P2 · Advanced — hourly rates by project or member (effective-dated), amounts in reports. Not invoicing.

### 3.8 CSV export (EX)

**FR-EX-01 — Detailed CSV export** · P0 · MVP
1. Exports the detailed report with the current filters; columns: `entry_id, date, start_local, end_local, time_zone, duration_hours, duration_hhmm, rounded_hours, member_name, member_email, project, project_code, task, task_external_ref, description, billable, timesheet_status, source, flags`.
2. Up to 100,000 rows streamed from the server; beyond that the user is asked to narrow filters (P1: background export).
3. Filename: `time-entries_{workspace-slug}_{from}_{to}.csv`.

**FR-EX-02 — Summary CSV export** · P1 · MVP+ — exports the summary table as shown.

**FR-EX-03 — CSV safety and format** · P0 · MVP
1. UTF-8 with BOM (Excel compatibility), RFC 4180 quoting, `\r\n` line endings, `.` decimal separator.
2. Cells beginning with `=`, `+`, `-`, `@`, tab or carriage return are prefixed with `'` to prevent CSV/formula injection.
3. Exports are audited (who, filters, row count).

### 3.9 Reminders and notifications (RM)

**FR-RM-01 — Weekly submission reminder** · P0 · MVP
*As a developer, I want a reminder to submit my week so that I don't miss the deadline.*
1. Workspace setting: reminder day and local hour (default Friday 16:00 workspace time); members with an `open`/`rejected` current week receive an email.
2. Each reminder is sent at most once per user per week (`reminder_deliveries` unique key), even if the cron fires multiple times.
3. Email contains week total and a deep link; no time-entry descriptions in emails.

**FR-RM-02 — Manager approval digest** · P1 · MVP+ — Monday 09:00 digest of pending approvals.

**FR-RM-03 — Long-running timer notice** · P1 · MVP+ — email when a timer passes `max_timer_hours` (in addition to the in-app banner in FR-TM-07).

**FR-RM-04 — Notification preferences** · P0 · MVP
1. Users can opt out of each email type per workspace; every email has a one-click unsubscribe link for that type (signed token).

**FR-RM-05 — In-app notifications** · P1 · MVP+ — bell menu with unread count for rejections, approvals, reopen events, auto-stops.

### 3.10 Administration (AD)

**FR-AD-01 — Workspace settings** · P0 · MVP
1. Settings: name, slug, time zone, week start day, approvals required, overlap policy (`reject`/`flag`), rounding (mode + increment), max timer hours (1–24), reminder schedule, members-can-create-projects [D-05].
2. Changes to rounding apply to reports retroactively (rounding is computed, never stored) and are audited.

**FR-AD-02 — Last-admin protection** · P0 · MVP
1. The last active admin cannot remove their admin role, deactivate themselves or leave; the API returns 422 `LAST_ADMIN`.

**FR-AD-03 — Audit log viewer** · P1 · MVP+ (recording is P0, see NFR-SEC-06)
1. Admins can filter audit events by actor, action, target and date; export as CSV.

**FR-AD-04 — Workspace data export** · P1 · MVP+
1. Admin downloads a ZIP of CSV files (members, projects, tasks, entries, timesheets, approval events) for the whole workspace.

**FR-AD-05 — Workspace deletion** · P1 · MVP+
1. Requires typing the slug; workspace becomes inaccessible immediately; data hard-deleted after 30 days; can be restored by support within that window.

**FR-AD-06 — Account deletion** · P1 · MVP+
1. A user can delete their account; memberships are deactivated; personal identifiers on retained time entries are replaced with "Deleted user #n" where workspace retention requires keeping aggregate time [D-08].

**FR-AD-07 — Period lock** · P2 · Advanced — admin locks all weeks up to a date; no edits, submissions or reopen without unlocking.

**FR-AD-08 — Personal API tokens** · P2 · Advanced — scoped, hashed tokens for scripts/CLI against `/api/v1`.

### 3.11 Integrations (IN) — summary

Specified in §10. All are **Advanced** release.

| ID | Requirement | Priority |
|---|---|---|
| FR-IN-01 | Integration framework: connections, encrypted credentials, sync runs, status UI, durable jobs | P1 |
| FR-IN-02 | Jira: push approved entries as worklogs | P1 |
| FR-IN-03 | Jira: issue picker for tasks; import own worklogs as reviewable drafts | P1 |
| FR-IN-04 | GitHub: commit/PR activity suggestions for human review | P1 |
| FR-IN-05 | GitLab: push approved entries as timelogs | P2 |
| FR-IN-06 | GitLab: import own timelogs as reviewable drafts | P2 |
| FR-IN-07 | Clockify: import projects/tasks/entries | P2 |
| FR-IN-08 | Toggl Track: import projects/tasks/entries | P2 |
| FR-IN-09 | Generic CSV import with preview and duplicate detection | P1 |
| FR-IN-10 | Disconnect and data deletion | P1 (ships with the first integration) |

---

## 4. Business rules and state transitions

### 4.1 Rules

| ID | Rule |
|---|---|
| **BR-01 One running timer per user** | A user has at most one running timer **globally** (across all workspaces), enforced by `active_timers.user_id` as primary key. Rationale: a person cannot do two things at once; it also prevents double counting across workspaces. |
| **BR-02 Start while running** | `onRunning = "fail"` (API default) → 409 `TIMER_ALREADY_RUNNING`. `onRunning = "switch"` (UI default) → stop old at *T* and start new at *T* in one transaction. |
| **BR-03 Concurrent requests** | (a) All mutating timer/entry/timesheet endpoints accept an `Idempotency-Key` (UUID); keys are stored per user for 24 h with the response; replay returns the stored response; same key with a different payload → 422 `IDEMPOTENCY_KEY_REUSED`. (b) A user's writes that affect time ranges are serialized with a transaction-scoped advisory lock on the user id. (c) Updates use optimistic concurrency (`version`); there is no silent last-write-wins. (d) Double-clicks are also suppressed client-side (button disabled while pending), but correctness never relies on the client. |
| **BR-04 Overlaps** | Two timed entries of the same user overlap when `a.start < b.end AND b.start < a.end`. **Manual create/edit: rejected** (409 `OVERLAP`) under the default workspace policy `reject`. **Timer stops, auto-stops and imports: saved and flagged** (`has_overlap`), because the user is not present to correct them synchronously. Under policy `flag`, manual edits are also saved and flagged. Flagged overlaps **require review**: the week cannot be submitted until each flagged entry is edited to remove the overlap or acknowledged with a note (≥ 5 chars), which the approver sees. Duration-only entries never overlap. |
| **BR-05 Duplicate submissions** | One timesheet per (workspace, user, week_start) (unique). Submitting an already `submitted` week with the same `version` returns 200 with the current state (idempotent, no new event, no new notification). Submitting with a stale `version` returns 409. Approve/reject on a non-`submitted` timesheet returns 409 `INVALID_STATE_TRANSITION`. |
| **BR-06 Missing end times** | Entries always have an end (or are duration-only). Running timers longer than 24 h are auto-stopped at `started_at + max_timer_hours` and flagged `auto_stopped` + `needs_review`. Imported records missing an end are imported as duration-only if a duration exists, otherwise rejected in the import preview. |
| **BR-07 Duration limits** | Timed entries: 1 s ≤ duration ≤ 24 h. Daily total per user (sum of entries with that local date) ≤ 24 h. |
| **BR-08 Future time** | `end_at` ≤ server now + 5 min (clock skew). No future-dated duration entries. |
| **BR-09 Editability by timesheet state** | `open`, `rejected` → owner (and admin with reason) may create/edit/delete. `submitted` → read-only; owner must withdraw. `approved` → read-only; requires reopen (FR-AP-06). Timer stops into a locked week are allowed and flagged `needs_review` (FR-TM-02 AC4). |
| **BR-10 Editing others' entries** | Managers never edit others' entries (they comment/reject). Admins may edit others' entries in editable weeks with a mandatory reason; the owner is notified; revision records `actor ≠ owner`. |
| **BR-11 Archived projects** | No new timers or entries; cannot move an entry *into* an archived project. Existing entries remain editable in other fields while their week is editable. A running timer on a project that gets archived keeps running and can be stopped normally. Archived projects remain in reports. |
| **BR-12 Archived tasks** | Same as BR-11 at task level. A task must belong to the entry's project (enforced by composite FK). |
| **BR-13 Rounding** | Durations are **stored exactly in seconds**. Rounding is a **report/export-time** transformation configured per workspace: mode `none` (default) / `up` / `nearest` / `down`, increment 1, 5, 6, 10, 15 or 30 min. Rounding is applied **per entry**, then summed (so summary = sum of detail). Exports include both unrounded and rounded columns. Approvals always show unrounded time. |
| **BR-14 Billable** | `billable` is a per-entry boolean defaulting from `project.billable_default` at creation; later changes to the project default do not modify existing entries. Billable hours = Σ rounded duration of billable entries. Money amounts are out of MVP (FR-RP-07). |
| **BR-15 Deactivation** | See FR-WS-07. Deactivated members' data remains in reports and exports. |
| **BR-16 Approver resolution** | Effective approver = assigned approver if active and has `manager`/`admin`; else any workspace admin. **Self-approval is prohibited**, except: when the submitter is the *only* active admin and has no other approver, they may approve their own week; the event is stored with `self_approved = true` and shown in reports. |
| **BR-17 Timesheet creation** | Timesheets are created lazily (on first view, entry write, or submit) with `INSERT … ON CONFLICT DO NOTHING`. An entry belongs to the timesheet of its owner, workspace and the week containing its `local_date`. |
| **BR-18 Submission guard for running timers** | A week cannot be submitted while the user's running timer started within that week (in that workspace). |
| **BR-19 Soft delete** | Entries, projects and tasks use soft delete or archive; hard deletes only via retention jobs or workspace deletion. |
| **BR-20 Authorization freshness** | Role and membership checks read the database on every request; session data is never trusted for roles. |
| **BR-21 External data is advisory** | Imported or suggested data never changes approved time without passing through the same entry rules and timesheet states. Commits/PRs are never converted to time without explicit user confirmation. |

### 4.2 Timesheet state machine

```mermaid
stateDiagram-v2
    [*] --> open: created lazily
    open --> submitted: submit (owner)
    open --> approved: submit when approvals disabled (auto_approve)
    submitted --> open: withdraw (owner)
    submitted --> approved: approve (effective approver, not owner*)
    submitted --> rejected: reject + comment (effective approver)
    rejected --> submitted: resubmit (owner)
    approved --> open: reopen + reason (admin or approving manager)
```

\* except the sole-admin case in BR-16.

| Action | From → To | Who | Guards | Side effects |
|---|---|---|---|---|
| submit | open → submitted | owner | no blocking issues (FR-TS-03); version match | event + totals snapshot; notify approver |
| submit (approvals off) | open → approved | owner | same | `auto_approve` event |
| withdraw | submitted → open | owner | not yet decided | event; clear approver notification |
| approve | submitted → approved | effective approver (≠ owner, BR-16) | version match | event + snapshot hash; notify owner; (Advanced) enqueue external push |
| reject | submitted → rejected | effective approver | comment 5–2,000 chars | event; notify owner |
| resubmit | rejected → submitted | owner | no blocking issues | event; diff vs last submission available to approver |
| reopen | approved → open | admin, or the approving manager | reason required | event; notify owner and approver; audit |
| edit entries | — | owner / admin | status ∈ {open, rejected} | revision row |

### 4.3 Timer state

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> running: start
    running --> running: edit / switch (old stopped, new started at T)
    running --> idle: stop (entry created)
    running --> idle: discard (no entry)
    running --> idle: auto-stop > 24h (entry flagged needs_review)
```

### 4.4 Entry flags

| Flag | Set when | Cleared when | Blocks submit |
|---|---|---|---|
| `has_overlap` | overlap detected under flag path | overlap removed by edit/delete | Yes, unless acknowledged |
| `overlap_ack_note` | user acknowledges | entry edited such that overlap is gone | — |
| `auto_stopped` | auto-stop job | never (historical marker) | No |
| `needs_review` | auto-stop; stop into locked week; import conflicts | user confirms or edits | Yes |

---

## 5. Time rules

| ID | Rule |
|---|---|
| **TR-01 UTC storage** | All instants are stored as `timestamptz` and handled as UTC in application code. The database session time zone is set to `UTC`. |
| **TR-02 Time zones are IANA names** | Users and workspaces store IANA zones (e.g. `Europe/Berlin`), validated against the runtime's `Intl.supportedValuesOf('timeZone')`. Never store fixed offsets as a zone. |
| **TR-03 Which zone applies** | The **user's** zone determines an entry's local date, display, and which week it belongs to. The **workspace** zone determines reminder scheduling, the default zone for new members, and report day boundaries when an admin chooses "workspace time" in reports (default: each entry's own local date). |
| **TR-04 Zone snapshot** | Each entry stores `time_zone` (the user's zone at creation) and `local_date`. Changing the profile zone later does not move existing entries between days or weeks. Editing an entry's times re-derives `local_date` using the entry's stored zone unless the user explicitly changes it. |
| **TR-05 Local date** | `local_date = date(start_at at time zone entry.time_zone)` for timed entries; user-provided for duration-only entries. |
| **TR-06 Duration** | `duration_seconds = floor(extract(epoch from end_at - start_at))`, i.e. **real elapsed time** in UTC. Wall-clock arithmetic is never used. A 01:00–03:00 local entry on a spring-forward night is 1 h; on a fall-back night 3 h. |
| **TR-07 DST input handling** | Manual entries are entered in local wall time. Nonexistent local times (spring-forward gap) are rejected with a message. Ambiguous local times (fall-back repeat) default to the **earlier** offset, and the UI offers to choose the later one; the chosen offset is shown in the entry. |
| **TR-08 Week boundaries** | Week start day is a workspace setting (ISO 1 = Monday default … 7 = Sunday). `week_start(local_date)` = the most recent configured start day ≤ `local_date`. Weeks are identified by their start date. Changing the workspace week start applies only to weeks with no submitted/approved timesheets; otherwise the change is rejected with a list of affected users [D-06]. |
| **TR-09 Entries spanning midnight** | An entry is attributed **entirely to the local date of its start** (and therefore to that week), including entries crossing the week boundary (e.g. Sun 23:00 → Mon 01:00 belongs to the earlier week). Daily totals in the UI show a "continues past midnight" marker. Splitting at midnight is a later option [D-04]. |
| **TR-10 Report calculations** | Reports filter by `local_date` range (inclusive), group in SQL by `local_date`, ISO week (`week_start`), month, project, task, member. Sums are computed in seconds as `bigint`; rounding (BR-13) is applied per entry in SQL before summing; hours are displayed as `seconds / 3600` with 2 decimals or `h:mm`. |
| **TR-11 Running timer display** | Elapsed time = `client_now − started_at` corrected by a server clock offset measured on each timer fetch (`serverNow` in responses). The client never accumulates ticks. |
| **TR-12 Server time is authoritative** | Timer start/stop instants come from the database (`now()` in the transaction), not the client, unless an explicit user-chosen time is provided and validated. |
| **TR-13 Library** | Use a maintained IANA-aware library (`@date-fns/tz` or Luxon) behind a single `lib/time` module; adopt the `Temporal` API when it is available in the runtime without flags **[A]**. Property-based tests cover DST transitions for at least `America/New_York`, `Europe/Berlin`, `Australia/Lord_Howe` (30-min DST), `Asia/Kolkata` (no DST, +05:30), `Pacific/Chatham` (+12:45). |

---

## 6. Data model

### 6.1 Entity overview

```mermaid
erDiagram
    users ||--o{ memberships : has
    workspaces ||--o{ memberships : has
    memberships ||--o{ memberships : "approver of"
    workspaces ||--o{ invitations : issues
    workspaces ||--o{ projects : owns
    projects ||--o{ tasks : has
    users ||--o| active_timers : runs
    workspaces ||--o{ time_entries : scopes
    users ||--o{ time_entries : records
    projects ||--o{ time_entries : categorizes
    tasks ||--o{ time_entries : categorizes
    timesheets ||--o{ time_entries : groups
    users ||--o{ timesheets : owns
    timesheets ||--o{ approval_events : history
    time_entries ||--o{ time_entry_revisions : history
    timesheets ||--o{ review_comments : has
    workspaces ||--o{ audit_log : records
    users ||--o{ accounts : "auth links"
    users ||--o{ sessions : "auth sessions"
```

### 6.2 Tables (MVP)

Conventions: primary keys are UUIDv7 (`uuid`, time-ordered, generated in app) unless noted; all tables have `created_at timestamptz not null default now()`; tenant tables carry `workspace_id uuid not null`; `version integer not null default 1` for optimistic concurrency where edited by users. Enumerations are PostgreSQL enums or `text` with `CHECK` (Drizzle `pgEnum`).

**users**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| email | citext | unique, not null |
| email_verified | timestamptz | Auth.js |
| name | text | |
| image | text | |
| time_zone | text | not null default `'UTC'`, valid IANA |
| hour_format | text | `'decimal' \| 'hhmm'` default `'hhmm'` |
| deleted_at | timestamptz | account deletion |

**accounts, sessions, verification_tokens** — Auth.js Drizzle adapter schema for PostgreSQL **[V]** (sessions table required for database sessions; verification tokens for magic links).

**workspaces**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| slug | text | unique, `^[a-z0-9-]{3,40}$` |
| name | text | not null |
| kind | enum(`personal`,`team`) | |
| time_zone | text | not null |
| week_start | smallint | 1–7, default 1 |
| approvals_required | boolean | default true (team), false (personal) |
| overlap_policy | enum(`reject`,`flag`) | default `reject` |
| rounding_mode | enum(`none`,`up`,`nearest`,`down`) | default `none` |
| rounding_minutes | smallint | in (1,5,6,10,15,30) |
| max_timer_hours | smallint | 1–24, default 10 |
| reminder_weekday / reminder_hour | smallint | default 5 / 16 |
| members_can_manage_projects | boolean | default false |
| deleted_at | timestamptz | soft delete |
| version | int | |

**memberships**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| workspace_id | uuid | FK workspaces |
| user_id | uuid | FK users |
| roles | text[] | `CHECK (roles <@ '{member,manager,admin}' AND 'member' = ANY(roles))` |
| approver_membership_id | uuid | nullable; composite FK `(workspace_id, approver_membership_id)` → `memberships(workspace_id, id)`; `CHECK (approver_membership_id <> id)` |
| status | enum(`active`,`deactivated`) | |
| deactivated_at | timestamptz | |
| version | int | |
| | | `UNIQUE (workspace_id, user_id)`; `UNIQUE (workspace_id, id)` (target for composite FKs); index `(user_id) WHERE status='active'` |

**invitations**: id, workspace_id, email (citext), roles text[], approver_membership_id, token_hash (bytea, unique), invited_by, expires_at, accepted_at, revoked_at. Partial unique `(workspace_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL`.

**projects**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK; `UNIQUE (workspace_id, id)` |
| workspace_id | uuid | FK |
| name | text | `UNIQUE (workspace_id, lower(name)) WHERE archived_at IS NULL` |
| code | text | nullable; `UNIQUE (workspace_id, code)` |
| color | text | palette key |
| client_name | text | nullable |
| billable_default | boolean | default false |
| task_required | boolean | default false |
| visibility | enum(`all`,`restricted`) | default `all` |
| archived_at | timestamptz | |
| version | int | |

**project_members** (P1): project_id, membership_id, workspace_id; PK (project_id, membership_id); composite FKs within workspace.

**tasks**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK; `UNIQUE (project_id, id)` |
| workspace_id | uuid | |
| project_id | uuid | composite FK `(workspace_id, project_id)` → `projects(workspace_id, id)` |
| name | text | `UNIQUE (project_id, lower(name)) WHERE archived_at IS NULL` |
| external_ref | text | e.g. `PAY-123`; index `(workspace_id, external_ref)` |
| archived_at | timestamptz | |
| version | int | |

**active_timers**
| Column | Type | Constraints / notes |
|---|---|---|
| user_id | uuid | **PK** (BR-01) |
| workspace_id | uuid | composite FK to memberships `(workspace_id, user_id)` via unique |
| project_id | uuid | composite FK `(workspace_id, project_id)` |
| task_id | uuid | nullable; composite FK `(project_id, task_id)` → `tasks(project_id, id)` |
| description | text | ≤ 2,000 |
| billable | boolean | |
| started_at | timestamptz | not null, default `now()` |
| time_zone | text | snapshot of user zone |
| client_request_id | uuid | idempotency of start |
| version | int | |

**time_entries**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| workspace_id | uuid | |
| user_id | uuid | |
| project_id | uuid | composite FK `(workspace_id, project_id)` |
| task_id | uuid | nullable; composite FK `(project_id, task_id)` |
| timesheet_id | uuid | composite FK `(workspace_id, timesheet_id)`; derived by BR-17 |
| description | text | ≤ 2,000 |
| start_at / end_at | timestamptz | both null (duration-only) or both set: `CHECK ((start_at IS NULL) = (end_at IS NULL))`, `CHECK (end_at > start_at)` |
| duration_seconds | integer | `CHECK (duration_seconds BETWEEN 1 AND 86400)`; equals `end_at - start_at` for timed entries (enforced in service + check via generated validation trigger) |
| local_date | date | not null |
| time_zone | text | not null |
| billable | boolean | not null |
| source | enum(`timer`,`manual`,`grid`,`import`,`integration`) | |
| source_ref | uuid | nullable → import item / connection (Advanced) |
| has_overlap | boolean | default false |
| overlap_ack_note | text | nullable |
| auto_stopped | boolean | default false |
| needs_review | boolean | default false |
| created_by | uuid | actor (owner or admin) |
| deleted_at | timestamptz | soft delete |
| version | int | |

Indexes:
- `(workspace_id, user_id, local_date) WHERE deleted_at IS NULL` — timesheet and "my week" queries.
- `(workspace_id, project_id, local_date) WHERE deleted_at IS NULL` — project reports.
- `(timesheet_id) WHERE deleted_at IS NULL`.
- GiST `(user_id, tstzrange(start_at, end_at, '[)')) WHERE deleted_at IS NULL AND start_at IS NOT NULL` (requires `btree_gist`) — overlap queries. **Not** an exclusion constraint, because policy `flag` permits overlaps.
- `(workspace_id, local_date)` BRIN optional once > 5 M rows **[A]**.

**timesheets**
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK; `UNIQUE (workspace_id, id)` |
| workspace_id, user_id | uuid | `UNIQUE (workspace_id, user_id, week_start)` (BR-05) |
| week_start | date | |
| status | enum(`open`,`submitted`,`approved`,`rejected`) | |
| submitted_at, decided_at | timestamptz | |
| decided_by | uuid | |
| self_approved | boolean | BR-16 |
| version | int | |
| | | index `(workspace_id, status, week_start)`; index `(workspace_id, user_id, week_start desc)` |

**approval_events** (immutable): id, workspace_id, timesheet_id, action enum(`submit`,`withdraw`,`approve`,`reject`,`reopen`,`auto_approve`), from_status, to_status, actor_user_id, comment, total_seconds, billable_seconds, entries_hash (sha256 of sorted entry ids+versions), created_at. Index `(timesheet_id, created_at)`.

**review_comments** (P1): id, workspace_id, timesheet_id, time_entry_id nullable, author_user_id, body, created_at.

**time_entry_revisions** (immutable, append-only): id (bigint identity), workspace_id, time_entry_id, revision int, action enum(`create`,`update`,`delete`,`restore`), actor_user_id, changes jsonb (`{field: [before, after]}`), reason, request_id, created_at. `UNIQUE (time_entry_id, revision)`.

**audit_log** (append-only): id bigint identity, workspace_id (nullable for global), actor_user_id, action text (e.g. `member.role_changed`), target_type, target_id, metadata jsonb (no secrets, no descriptions), request_id, ip_hash (HMAC, not raw IP), created_at. Index `(workspace_id, created_at desc)`.

**notification_preferences**: user_id, workspace_id, type, channel(`email`,`in_app`), enabled; PK of the four keys.
**notifications** (P1): id, user_id, workspace_id, type, payload jsonb, read_at, created_at.
**reminder_deliveries**: id, workspace_id, user_id, type, period_key (e.g. `2026-W51`), sent_at; `UNIQUE (workspace_id, user_id, type, period_key)`.
**idempotency_keys**: user_id, key uuid, route, request_hash, response_status, response_body jsonb, created_at; PK (user_id, key); purged after 24 h.

### 6.3 Tables (Advanced, M5)

| Table | Key fields | Notes |
|---|---|---|
| integration_connections | id, workspace_id, user_id (null = workspace-level), provider enum(`jira`,`github`,`gitlab`,`clockify`,`toggl`), external_account_id, base_url, scopes text[], access_token_enc, refresh_token_enc, token_expires_at, status(`active`,`error`,`revoked`), last_error, last_synced_at, version | Tokens encrypted with AES-256-GCM using a key from env (`INTEGRATION_ENC_KEY`, rotated via key id prefix). `UNIQUE (workspace_id, user_id, provider, external_account_id)` |
| external_project_mappings | id, workspace_id, connection_id, project_id, external_project_key | which Jira/GitLab project maps to which local project |
| external_links | id, workspace_id, time_entry_id, connection_id, provider, external_id, external_parent (issue key / project path), last_pushed_hash, status(`synced`,`pending`,`failed`,`orphaned`), last_error | `UNIQUE (connection_id, external_id)`; `UNIQUE (time_entry_id, connection_id)` |
| sync_runs | id, connection_id, kind(`push`,`pull`,`import`,`suggest`), status, started_at, finished_at, cursor, counts jsonb, error | |
| import_batches | id, workspace_id, user_id, source(`csv`,`clockify`,`toggl`,`jira`,`gitlab`), status(`previewing`,`committed`,`discarded`), stats jsonb, expires_at | Staging expires after 7 days |
| import_items | id, batch_id, external_id, raw jsonb (minimized), mapped jsonb, decision(`pending`,`accept`,`skip`,`duplicate`,`invalid`), reason, created_entry_id | `UNIQUE (batch_id, external_id)` |
| activity_suggestions | id, workspace_id, user_id, connection_id, kind(`commit`,`pull_request`,`review`), external_id, repo, title, occurred_at, suggested_start, suggested_end, suggested_task_id, status(`pending`,`accepted`,`dismissed`,`expired`), expires_at | `UNIQUE (connection_id, kind, external_id)`; purged 30 days after creation if not accepted |

### 6.4 Workspace boundaries (multi-tenancy)

1. **Every tenant row carries `workspace_id`**, and every cross-table reference uses a **composite foreign key including `workspace_id`** (e.g. `(workspace_id, project_id) → projects(workspace_id, id)`). The database itself rejects an entry pointing to another workspace's project.
2. **Server modules receive a `WorkspaceContext`** (`{ userId, workspaceId, membershipId, roles }`) produced by a single `requireMembership(slug)` function that loads the membership from the database. Repository functions take the context as the first argument and always add `workspace_id = ctx.workspaceId` to queries; there is no unscoped repository export for tenant tables (lint rule bans importing raw tables outside `server/*/repo.ts`).
3. **Lookups by id use `(workspace_id, id)`**; a miss returns 404 even if the id exists in another workspace.
4. **Tests**: a shared integration test suite creates two workspaces and asserts that each API/action returns 404 or empty results for the other workspace's ids (runs in CI for every new endpoint).
5. **Row-Level Security** in PostgreSQL is a defense-in-depth option for later [D-09]; not required for MVP given (1)–(4).
6. The only cross-workspace reads are the user's own active timer and own overlap checks (BR-01, FR-TE-05) — both scoped by `user_id = session user`.

### 6.5 Concurrency and consistency

| Operation | Mechanism |
|---|---|
| Timer start | Tx: `pg_advisory_xact_lock(user_key)` → `SELECT … FROM active_timers WHERE user_id = $u FOR UPDATE`. If none: `INSERT`. If one exists with same `client_request_id`: return it (idempotent). Else if `switch`: create entry from old (`end_at = now()`), delete old, insert new with `started_at = now()` (same `now()` — transaction timestamp). Else 409. Unique PK guarantees correctness even if the lock were bypassed. |
| Timer stop | Tx: advisory lock → `DELETE FROM active_timers WHERE user_id = $u AND version = $v RETURNING *` → upsert timesheet (BR-17) → overlap check (flag path) → `INSERT time_entries` → revision row → store idempotency response. 0 rows deleted → check idempotency table → 200 replay or 409. |
| Entry create/edit/delete | Tx: advisory lock → lock timesheet row(s) `FOR SHARE` (both weeks if moving) and verify editable → overlap check via GiST → `UPDATE … WHERE id = $id AND workspace_id = $w AND version = $v` → revision. |
| Timesheet transition | Tx: `SELECT … FROM timesheets WHERE id = $id FOR UPDATE` → verify status/version/guards → update → event. Entry writes take `FOR SHARE` on the same row, so submit and edits serialize. |
| Lock ordering | Always: user advisory lock → timesheet rows (ascending week_start) → entries. Prevents deadlocks. |
| Isolation | `READ COMMITTED` + explicit locks; serialization failures/deadlocks (`40001`, `40P01`) retried up to 3 times with jitter in a single `withTransaction` helper. |
| Reminders / cron | Unique `reminder_deliveries` row inserted *before* sending; on conflict skip. Cron handler is idempotent and safe to run concurrently. |
| Driver | The Postgres driver must support interactive transactions on Vercel (e.g. node-postgres `Pool` with Neon's pooled connection string, or Neon serverless driver in WebSocket `Pool` mode; the HTTP mode does not support interactive transactions) **[A — verify in M1 spike]**. |

---

## 7. Architecture, UX and API

### 7.1 Architecture overview

![Architecture diagram](docs/architecture.png)

A **modular monolith** deployed as a single Next.js application on Vercel with one PostgreSQL database. Modules communicate through typed function calls, not HTTP. Integrations and the durable job service are added in M5 only.

```text
app/                         # Next.js App Router (UI + transport only)
  (auth)/sign-in/
  invite/[token]/
  w/[slug]/timer|timesheet/[week]|approvals|reports|projects|admin/...
  api/v1/...                 # route handlers (explicit HTTP API)
  api/auth/[...nextauth]/    # Auth.js
  api/cron/[job]/            # Vercel Cron targets
  api/health/
server/                      # business logic — the only place that touches the DB
  auth/        session → user; requireUser(), requireMembership()
  workspaces/  workspaces, memberships, invitations, settings
  catalog/     projects, tasks
  tracking/    timer, entries, overlaps, revisions
  timesheets/  timesheets, approvals, comments
  reporting/   report queries, rounding, CSV streaming
  notify/      email templates, reminders, preferences, in-app
  admin/       audit log, exports, deletion jobs
  integrations/  (M5) connections, providers/{jira,github,gitlab,clockify,toggl}, imports, suggestions
  shared/      db client, withTransaction, errors, idempotency, logger, ids
lib/           # isomorphic: zod schemas, time utilities, formatting, permissions table
components/    # shadcn/ui primitives + app components
db/            # drizzle schema (per module), migrations/, seed.ts
tests/         # unit, integration (real Postgres), e2e (Playwright)
```

**Module rules**
- Each server module exposes a `service.ts` (use cases taking `WorkspaceContext` + Zod-validated input) and keeps `repo.ts` private. Cross-module calls go through services only (e.g. `timesheets` asks `tracking` for entry totals).
- Server actions and route handlers are thin adapters: authenticate → parse with the same Zod schema → call service → map `AppError` to response. No business logic in `app/`.
- ESLint `no-restricted-imports` (or `eslint-plugin-boundaries`) enforces: `app → server/*/service`, `server/A → server/B/service`, never `server/A → server/B/repo`.
- Errors: `AppError(code, httpStatus, details)`; unknown errors are logged with request id and mapped to 500 `INTERNAL` without leaking messages.

### 7.2 Key screens and navigation

| Route | Screen | Roles | Key elements |
|---|---|---|---|
| `/sign-in` | Sign in | public | GitHub button; (P1) email link |
| `/invite/{token}` | Accept invite | public→auth | workspace name, roles, accept |
| `/w/{slug}` → `/w/{slug}/timer` | **Today / Timer** (home) | all | timer bar (project/task combobox, description, billable, start/stop), today's entries, recent "continue" list, manual entry button, long-timer banner |
| `/w/{slug}/timesheet/{weekStart}` | **Week** | all | grid totals, entries by day, warnings/blocking panel, submit/withdraw, status timeline, rejection comment |
| `/w/{slug}/approvals` | **Approval queue** | manager, admin | table of submitted weeks, filters, bulk approve (P1) |
| `/w/{slug}/approvals/{timesheetId}` | **Review** | manager, admin | read-only week, changed-since-rejection highlights, approve / reject dialog |
| `/w/{slug}/reports` | **Reports** | all (scoped) | filter bar, group-by, summary table, detail tab, export CSV |
| `/w/{slug}/projects` | Projects & tasks | all (read), manager/admin (write) | list, archive toggle, project drawer with tasks |
| `/w/{slug}/admin/members` | Members | admin | invite dialog, roles, approver, deactivate |
| `/w/{slug}/admin/settings` | Workspace settings | admin | settings form (FR-AD-01) |
| `/w/{slug}/admin/audit` | Audit log (P1) | admin | filters, table |
| `/w/{slug}/admin/integrations` | Integrations (Advanced) | admin / user | connections, mappings, sync status |
| `/w/{slug}/imports/{batchId}` | Import review (Advanced) | owner | preview table with accept/skip/duplicate |
| `/settings/profile`, `/settings/notifications` | Personal settings | all | time zone, hour format, email prefs |

**Navigation:** desktop left sidebar (Timer, Week, Approvals*, Reports, Projects, Admin*) with workspace switcher at the top; mobile bottom tab bar (Timer, Week, Approvals*, More). *Shown only when the user's roles permit; server still enforces. A compact **global timer bar** sits in the header on every page.

### 7.3 Loading, empty and error states

| Situation | Behavior |
|---|---|
| Route loading | `loading.tsx` skeletons that match final layout (no layout shift > 0.1 CLS). |
| Mutations | Buttons show pending state and are disabled; timer start/stop is **optimistic** with rollback and a toast on failure. |
| Validation errors | Zod errors mapped to fields; focus moves to the first invalid field; summary announced via `aria-live="assertive"`. |
| Conflicts (409) | `VERSION_CONFLICT`: dialog with "reload" and changed fields. `OVERLAP`: list conflicting entries with links. `TIMER_ALREADY_RUNNING`: offer "switch". |
| Not found / forbidden | `not-found.tsx` for 404 (including cross-workspace). Generic "you don't have access" only when the user is a member lacking a role. |
| Unexpected errors | Segment `error.tsx` boundary with "Try again" (calls `reset()`), request id shown for support; reported to Sentry. |
| Offline | Banner "You're offline — changes are paused"; mutation buttons disabled; timer display keeps counting from `started_at`. |
| Empty states | First-run checklist (create project → start timer → view week); empty reports explain filters. |
| Session expiry | API returns 401; client redirects to sign-in with callback; unsaved form values kept in `sessionStorage`. |

### 7.4 Accessibility expectations

- Conform to **WCAG 2.2 Level AA** (NFR-A11Y-01).
- All functionality keyboard-operable; visible focus (`focus-visible` ring ≥ 3:1 contrast); logical tab order; skip-to-content link.
- shadcn/ui (Radix primitives) for dialogs, menus, comboboxes; no custom ARIA where a native element works.
- Running timer: the visual clock updates every second but is `aria-hidden`; a separate polite live region announces only state changes ("Timer started for Project X").
- Color is never the sole signal (status badges include text/icons); project colors chosen from a palette meeting 3:1 against background; text 4.5:1.
- Target size ≥ 24×24 CSS px (WCAG 2.2 SC 2.5.8); primary mobile actions ≥ 44×44.
- Respect `prefers-reduced-motion` and `prefers-color-scheme` (light/dark theme).
- Charts have table alternatives; durations have `aria-label` like "1 hour 30 minutes".
- Automated `@axe-core/playwright` scans on every key screen in CI (zero serious/critical violations) plus a manual screen-reader pass (NVDA + Firefox, VoiceOver + Safari) before each release.

### 7.5 API conventions

- Base path `/api/v1`. JSON only. Auth via Auth.js session cookie (MVP); personal API tokens later (FR-AD-08).
- Mutating requests require same-origin (`Origin` check) and accept `Idempotency-Key`.
- Timestamps ISO 8601 UTC with `Z`; local dates `YYYY-MM-DD`; durations in integer seconds.
- Responses include `serverNow` where timers are involved.
- Error envelope:

```json
{ "error": { "code": "OVERLAP", "message": "Entry overlaps 1 other entry.", "details": { "conflicts": [{ "id": "…", "startAt": "…", "endAt": "…" }] }, "requestId": "req_01J…" } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | No/invalid session |
| `FORBIDDEN` | 403 | Member lacks role |
| `NOT_FOUND` | 404 | Missing or other workspace |
| `VALIDATION_FAILED` | 422 | Zod failure; `details.fieldErrors` |
| `PROJECT_ARCHIVED`, `TASK_ARCHIVED`, `LAST_ADMIN`, `WORKSPACE_PERSONAL`, `IDEMPOTENCY_KEY_REUSED` | 422 | Business validation |
| `TIMER_ALREADY_RUNNING`, `TIMER_NOT_RUNNING`, `VERSION_CONFLICT`, `OVERLAP`, `TIMESHEET_LOCKED`, `INVALID_STATE_TRANSITION`, `SUBMIT_BLOCKED` | 409 | State conflict |
| `RATE_LIMITED` | 429 | With `Retry-After` |
| `INTERNAL` | 500 | Unexpected |

### 7.6 Representative API contracts

Server actions call the same services; these HTTP endpoints exist for the timer widget, tests, future CLI/API tokens, exports, cron and webhooks.

| Method & path | Purpose | Req |
|---|---|---|
| `GET /api/v1/me/timer` | Current running timer (any workspace) | FR-TM-06 |
| `POST /api/v1/workspaces/{wid}/timer/start` | Start / switch | FR-TM-01/03 |
| `POST /api/v1/me/timer/stop` | Stop | FR-TM-02 |
| `PATCH /api/v1/me/timer` | Edit running timer | FR-TM-04 |
| `DELETE /api/v1/me/timer` | Discard | FR-TM-05 |
| `GET /api/v1/workspaces/{wid}/time-entries?from&to&userId&cursor` | List | FR-TE-* |
| `POST /api/v1/workspaces/{wid}/time-entries` | Create manual / duration | FR-TE-01/02 |
| `PATCH /api/v1/workspaces/{wid}/time-entries/{id}` | Edit | FR-TE-03 |
| `DELETE /api/v1/workspaces/{wid}/time-entries/{id}` | Soft delete | FR-TE-04 |
| `GET /api/v1/workspaces/{wid}/time-entries/{id}/revisions` | History | FR-TE-06 |
| `GET /api/v1/workspaces/{wid}/timesheets?week=YYYY-MM-DD&userId` | Week view data | FR-TS-01 |
| `POST /api/v1/workspaces/{wid}/timesheets/{id}/submit` · `/withdraw` · `/approve` · `/reject` · `/reopen` | Transitions | FR-TS-04/05, FR-AP-03/04/06 |
| `GET /api/v1/workspaces/{wid}/approvals?status=submitted` | Queue | FR-AP-01 |
| `GET /api/v1/workspaces/{wid}/reports/summary` · `/reports/detailed` | Reports | FR-RP-01/02 |
| `GET /api/v1/workspaces/{wid}/exports/time-entries.csv?…` | CSV stream | FR-EX-01 |
| `POST /api/cron/reminders` · `/api/cron/auto-stop` · `/api/cron/retention` | Scheduled jobs (Bearer `CRON_SECRET`) | FR-RM-01, FR-TM-07 |
| `GET /api/health` | Liveness + DB ping | NFR-OPS-03 |
| `POST /api/v1/workspaces/{wid}/imports` · `GET …/imports/{bid}` · `POST …/imports/{bid}/commit` | Import staging (Advanced) | FR-IN-07/08/09 |
| `POST /api/webhooks/github` | GitHub App webhooks (Advanced, signature verified) | FR-IN-04 |
| `GET/POST/PUT /api/inngest` | Durable jobs endpoint (Advanced) | FR-IN-01 |

**Start timer**

```http
POST /api/v1/workspaces/7b1e…/timer/start
Idempotency-Key: 4f0c2c5e-…
Content-Type: application/json

{ "projectId": "0193…", "taskId": "0193…", "description": "Fix flaky login test", "billable": false, "onRunning": "switch" }
```

`201 Created`
```json
{ "timer": { "workspaceId": "7b1e…", "projectId": "0193…", "taskId": "0193…", "description": "Fix flaky login test", "billable": false, "startedAt": "2026-12-21T09:02:11.418Z", "version": 1 },
  "stoppedEntry": { "id": "0193…", "durationSeconds": 2710, "hasOverlap": false } ,
  "serverNow": "2026-12-21T09:02:11.418Z" }
```
`stoppedEntry` is present only when a running timer was switched. Errors: 401, 404 (project not in workspace), 409 `TIMER_ALREADY_RUNNING` (`onRunning:"fail"`), 422 `PROJECT_ARCHIVED` / `TASK_ARCHIVED` / `VALIDATION_FAILED` / `IDEMPOTENCY_KEY_REUSED`.

**Stop timer**

```http
POST /api/v1/me/timer/stop
Idempotency-Key: 9a7d…
{ "expectedVersion": 3, "stopAt": null }
```
`200 OK` → `{ "entry": { "id", "startAt", "endAt", "durationSeconds", "localDate", "timesheetId", "hasOverlap", "needsReview" }, "serverNow" }`
Errors: 409 `TIMER_NOT_RUNNING`, 409 `VERSION_CONFLICT` (timer edited elsewhere), 422 (`stopAt` before start or in future).

**Create manual entry**

```http
POST /api/v1/workspaces/{wid}/time-entries
{ "projectId": "…", "taskId": null, "description": "Code review", "billable": true,
  "localDate": "2026-12-18", "startLocal": "14:00", "endLocal": "15:30", "timeZone": "Europe/Berlin",
  "ambiguousOffset": "earlier" }
```
`201` → `{ "entry": {…}, "warnings": [] }`. Errors: 409 `OVERLAP` (policy reject) with conflicts, 409 `TIMESHEET_LOCKED`, 422 (`DST_NONEXISTENT_TIME`, duration bounds, archived project).

**Submit / reject**

```http
POST /api/v1/workspaces/{wid}/timesheets/{id}/submit
{ "expectedVersion": 4 }
```
`200` → `{ "timesheet": { "id", "status": "submitted", "version": 5, "totalSeconds": 140400 } }`. Errors: 409 `SUBMIT_BLOCKED` with `details.blockers: [{type:"overlap"|"needs_review"|"running_timer", entryIds}]`, 409 `VERSION_CONFLICT`, 409 `INVALID_STATE_TRANSITION`.

```http
POST /api/v1/workspaces/{wid}/timesheets/{id}/reject
{ "expectedVersion": 5, "comment": "Thursday has 0h but you were on the release — please add it.", "entryComments": [] }
```
`200` → status `rejected`. Errors: 403 (not approver / own timesheet), 409, 422 (comment length).

**Summary report**

`GET /api/v1/workspaces/{wid}/reports/summary?from=2026-12-01&to=2026-12-31&groupBy=project,member&billable=all&status=any`
`200` →
```json
{ "rounding": { "mode": "nearest", "minutes": 15 },
  "rows": [ { "project": { "id": "…", "name": "Payments" }, "member": { "id": "…", "name": "Ana" },
              "seconds": 72000, "roundedSeconds": 72900, "billableSeconds": 54000, "entries": 31 } ],
  "totals": { "seconds": 288000, "roundedSeconds": 289800, "billableSeconds": 180000 } }
```
Errors: 422 (range > 366 days, unknown groupBy), 403 when filtering by a user outside scope returns **empty** for managers (no leak) — FR-RP-04.

---

## 8. Technology stack, local setup and deployment

### 8.1 Stack choices, roles and tradeoffs

| Choice | Role | Why | Tradeoffs / mitigations |
|---|---|---|---|
| **TypeScript** (strict) | Single language across UI, server, schemas, tests | End-to-end types (Drizzle → services → Zod → UI) catch contract drift | Build-time cost; keep `strict`, `noUncheckedIndexedAccess`. Next.js requires TS ≥ 5.1 **[V]** |
| **Node.js** LTS | Runtime for Next.js server, tests, scripts | Next.js requires Node ≥ 20.9 **[V]**; use the current Active LTS line and pin via `.nvmrc`/`engines` | Serverless cold starts on Vercel; keep server bundles small |
| **Next.js App Router + React** | UI, routing, server components, server actions, route handlers | One deployable; RSC reduces client JS; colocated loading/error boundaries. Default `create-next-app` setup includes TS, Tailwind, ESLint, App Router, Turbopack **[V]** | Framework churn (e.g. `middleware.ts` → `proxy.ts` in v16 **[V]**); caching semantics must be explicit: mark user-specific data dynamic; avoid relying on implicit caching |
| **Tailwind CSS + shadcn/ui** | Styling and accessible primitives (Radix) | Copy-in components we own; consistent tokens; good a11y defaults | Components are vendored → we maintain updates; enforce design tokens via Tailwind config |
| **Server actions** | Form mutations from the UI | Progressive enhancement, no hand-written fetch for forms, typed | Not a public API; harder to call from tests/CLI → hence route handlers for explicit endpoints. Always re-check auth inside actions |
| **Route handlers** | Explicit HTTP API (`/api/v1`), CSV streaming, cron, webhooks, Auth.js | Stable contracts, testable with HTTP, needed for streaming and third parties | Two transports → both must call the same service functions (enforced by lint boundaries) |
| **Shared server modules** | Business logic | Keeps rules in one place; transports stay thin | Discipline needed; module boundaries linted |
| **PostgreSQL** | System of record | Transactions, row locks, advisory locks, range types + GiST for overlaps, partial unique indexes | Need connection pooling on serverless (Neon pooler) |
| **Drizzle ORM + Drizzle Kit** | Typed SQL, schema in TS, versioned SQL migrations | SQL-close (easy to express locks, ranges, CTEs); migrations are plain SQL committed to git | Some features (GiST on `tstzrange`, `btree_gist`, check constraints) need hand-edited SQL migrations — allowed and reviewed |
| **Auth.js (next-auth v5)** | OAuth sign-in, sessions; Drizzle adapter **[V]** | Mature provider catalog (GitHub, GitLab, Resend, …) **[V]** | Project now part of Better Auth **[V]** → isolate (C-1, D-01); v5 still on `@beta` tag **[V]** |
| **Zod** | Input schemas shared by forms, actions, handlers, imports | One schema → client and server validation, typed parse | Runtime cost negligible; keep schemas in `lib/schemas` |
| **Vitest** | Unit + integration tests (real Postgres) | Fast, TS-native | Integration tests need DB isolation: one schema per worker or transaction rollback per test |
| **Playwright** | Browser flows, a11y scans | Cross-browser, reliable auto-waits, traces | Slower; keep E2E to critical paths (~15 specs) |
| **GitHub Actions** | CI: typecheck, lint, unit, integration (Postgres service container), E2E, migration check | Native to repo; free minutes for small teams | Flaky E2E → retries=1 with traces; cache pnpm store |
| **pnpm** | Package manager | Fast, strict dependency graph, lockfile | Use `corepack` to pin version |
| **Docker Compose** | Local PostgreSQL (and Mailpit for email in M4) | Parity with prod Postgres major version | Docker required on dev machines |
| **Vercel** | Hosting, preview deployments per PR, cron | Zero-ops for Next.js; previews for review | Cron precision/plan limits (C-5) **[V]**; function duration limits for long jobs → Inngest in M5 |
| **Neon** | Managed Postgres, branching for previews | Serverless Postgres with branch-per-preview workflow, pooled connections | Cold start latency on scale-to-zero (disable for prod **[A]**); verify PITR window for chosen plan **[A]** |
| **Resend** (C-3) | Transactional email | Simple API; Auth.js provider exists **[V]** | Domain verification (SPF/DKIM) needed before launch |
| **Sentry** (C-4) | Error tracking, performance traces | Groups errors, release tracking, alerts | Must scrub PII (entry descriptions, emails) |

**Version policy:** no versions are pinned in this document beyond verified minimums (Node ≥ 20.9, TypeScript ≥ 5.1). At M1 the developer installs current stable versions, commits the lockfile, and records actual versions in `docs/adr/0001-stack.md`. Renovate/Dependabot keeps them current.

**Initial sign-in provider:** **GitHub OAuth** (AS-8). Rationale: target users have GitHub; no password storage; minimal scopes. Email magic link follows in MVP+ (FR-WS-10) for non-GitHub users. Sign-in OAuth app is **separate** from the GitHub App used for integrations in M5 (different permissions and consent).

**Session strategy:** database sessions via the Drizzle adapter (revocable on sign-out/deactivation). `proxy.ts` performs only a cheap cookie-presence redirect; every server action/handler calls `requireUser()`/`requireMembership()`.

**Durable job service (M5 only): Inngest.** Why: it serves functions from a Next.js App Router route (`serve` handler exporting `GET, POST, PUT`) on Vercel **[V]**, provides step-level retries, scheduled (cron) triggers and event-driven functions **[V]** without operating Redis or workers, and its Vercel integration syncs on each deploy and sets signing/event keys **[V]**. Rate limits from Jira/GitHub (429 + `Retry-After`) map naturally onto step retries and sleeps. Alternatives considered: `pg-boss` (Postgres-backed, no new vendor, but needs an always-on worker process — not available on Vercel), Trigger.dev (similar model; comparable choice), Upstash QStash (simpler HTTP queue, fewer workflow primitives). Requirement: Vercel Deployment Protection must be bypassed for Inngest via "Protection Bypass for Automation" (Pro) or disabled for production **[V]**. Before M5, scheduled work uses Vercel Cron → idempotent route handlers.

### 8.2 Local development path

Prerequisites: Node (≥ 20.9; use current LTS), `corepack enable` (pnpm), Docker Desktop, Git, a GitHub OAuth App for local sign-in.

1. `git clone …; cd time-tracker; corepack enable; pnpm install`
2. `cp .env.example .env.local` and set:
   - `DATABASE_URL=postgres://app:app@localhost:5432/time_tracker`
   - `DATABASE_URL_TEST=postgres://app:app@localhost:5432/time_tracker_test`
   - `AUTH_SECRET=` (generate with `npx auth secret` **[V]**)
   - `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` — from a GitHub OAuth App with callback `http://localhost:3000/api/auth/callback/github`
   - `AUTH_DEV_LOGIN=true` — enables a **development-only** credentials provider that signs in as seeded users (`dev-admin@example.test`, `dev-manager@…`, `dev-member@…`). Guarded by `NODE_ENV !== 'production'` **and** the env flag; build fails if enabled in production.
   - `CRON_SECRET=local-cron-secret`, `EMAIL_FROM`, `RESEND_API_KEY` (optional locally; Mailpit SMTP used instead in M4)
3. `docker compose up -d` — starts `postgres` (same major version as Neon prod) on 5432 with a healthcheck, and (M4+) `mailpit` on 8025.
4. `pnpm db:migrate` (Drizzle Kit migrate) → `pnpm db:seed` (demo workspace, 3 users with each role, 4 projects, 3 weeks of entries including a DST week and an overlap).
5. `pnpm dev` → http://localhost:3000.
6. Tests: `pnpm test` (unit), `pnpm test:int` (uses `DATABASE_URL_TEST`, migrates, isolates per worker), `pnpm e2e` (Playwright; uses dev login).
7. Cron locally: `curl -X POST -H "Authorization: Bearer local-cron-secret" localhost:3000/api/cron/reminders`.

Scripts: `db:generate` (Drizzle Kit generate SQL from schema), `db:migrate`, `db:check` (CI drift check), `db:studio`, `db:seed`, `typecheck`, `lint`, `format`.

### 8.3 Deployment path

1. **Neon**: create project with `main` branch (production). Enable the pooled connection string for the app (`DATABASE_URL`) and a direct (unpooled) string for migrations (`DATABASE_URL_UNPOOLED`). Disable scale-to-zero on production compute if latency targets require it **[A]**.
2. **Vercel**: import repo; framework preset Next.js; set env vars per environment (Production, Preview). Use the Neon–Vercel integration to create a **Neon branch per preview deployment** **[A — verify integration behavior at M1]**.
3. **GitHub OAuth apps**: one per environment (prod callback `https://{domain}/api/auth/callback/github`; previews use a shared "preview" app and `AUTH_TRUST_HOST` / redirect proxy per Auth.js deployment docs **[A]** — or disable GitHub sign-in on previews and use seeded dev login against the preview DB branch only).
4. **Migrations**: run in CI on merge to `main` via `pnpm db:migrate` against `DATABASE_URL_UNPOOLED` **before** promoting the Vercel production deployment. Migrations must be backward compatible with the previous app version (expand → migrate → contract).
5. **Cron**: `vercel.json` crons → `/api/cron/*` with `CRON_SECRET` (Pro plan for hourly; see C-5).
6. **Email**: verify sending domain (SPF, DKIM, DMARC) in Resend.
7. **Observability**: Sentry DSN, release tagging with commit SHA; Vercel log drain (optional); uptime check on `/api/health`.
8. **Promotion**: PR → preview deploy + CI green → merge → migrate → production deploy → smoke E2E against production (read-only checks) → done. Rollback: Vercel "instant rollback" to previous deployment (schema is backward compatible).

---

## 9. Nonfunctional requirements and operations

Assumptions behind targets: AS-7 scale; users mostly in EU/US; Vercel region colocated with the Neon region; measured on production with real user monitoring (Vercel Speed Insights or Sentry) and server metrics **[A]**.

### 9.1 Performance

| ID | Requirement | Target |
|---|---|---|
| NFR-PERF-01 | Timer start/stop/switch server latency | p95 ≤ 300 ms, p99 ≤ 800 ms (excluding cold starts) |
| NFR-PERF-02 | Entry create/edit server latency | p95 ≤ 400 ms |
| NFR-PERF-03 | Week view (≤ 200 entries) server render | p95 ≤ 600 ms |
| NFR-PERF-04 | Summary report, 1 year, 25 users (~60k entries) | p95 ≤ 1.5 s |
| NFR-PERF-05 | CSV export of 100k rows | first byte ≤ 2 s; completes ≤ 30 s; memory bounded (streaming) |
| NFR-PERF-06 | Core Web Vitals (75th percentile, mobile) | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 |
| NFR-PERF-07 | Client JS for Timer page | ≤ 200 KB gzipped first load |
| NFR-PERF-08 | Optimistic UI feedback for timer actions | ≤ 100 ms visual response |

### 9.2 Reliability and data integrity

| ID | Requirement | Target |
|---|---|---|
| NFR-REL-01 | Availability of core flows (sign-in, timer, entries, submit, approve) | 99.5% monthly (≈ 3.6 h downtime budget) **[A — bounded by Vercel + Neon SLAs]** |
| NFR-REL-02 | No lost time: a confirmed start (2xx) is always recoverable as a running timer or entry | 0 violations; verified by concurrency tests (100 parallel start/stop requests per user produce exactly consistent state) |
| NFR-REL-03 | No duplicate effects from retries | Idempotency keys on all mutating timer/entry/timesheet endpoints |
| NFR-REL-04 | Recovery Point Objective | ≤ 1 h via Neon point-in-time restore **[A — confirm plan's history window]**; plus daily logical backups |
| NFR-REL-05 | Recovery Time Objective | ≤ 4 h for full database restore; ≤ 15 min for app rollback |
| NFR-REL-06 | Backup restore drill | Quarterly, documented, with row-count and checksum verification |
| NFR-REL-07 | Graceful degradation | Email/integration outages never block timer, entries, submit or approve |

### 9.3 Accessibility

| ID | Requirement | Target |
|---|---|---|
| NFR-A11Y-01 | Standard | WCAG 2.2 AA |
| NFR-A11Y-02 | Automated checks | 0 serious/critical axe violations on all key screens in CI |
| NFR-A11Y-03 | Manual audit | Keyboard-only + 2 screen readers before MVP and each major release |
| NFR-A11Y-04 | Zoom/reflow | Usable at 400% zoom / 320 CSS px width without horizontal scroll (except data tables, which scroll within a region) |

### 9.4 Security, privacy and data retention

| ID | Requirement |
|---|---|
| NFR-SEC-01 | OWASP Top 10 controls: server-side authorization on every action (BR-20), Zod validation at all boundaries, parameterized SQL (Drizzle), CSRF protection (Auth.js + same-origin checks on route handlers; server actions' built-in origin check), CSP with nonces, `HttpOnly; Secure; SameSite=Lax` cookies. |
| NFR-SEC-02 | Secrets only in environment variables; integration tokens encrypted at rest (AES-256-GCM) with key rotation support; never logged. |
| NFR-SEC-03 | Rate limiting: 60 mutating requests/min/user and 10 sign-in attempts/min/IP (Postgres-backed token bucket or Vercel Firewall rules) **[A]**. |
| NFR-SEC-04 | Dependency scanning (Dependabot/Renovate + `pnpm audit` in CI); secret scanning enabled on the repo. |
| NFR-SEC-05 | Invitation and unsubscribe tokens: 256-bit random, stored hashed, single use, expiring. |
| NFR-SEC-06 | Audit log records: sign-in, membership/role/approver changes, settings changes, admin edits of others' entries, timesheet transitions, exports, integration connect/disconnect, deletions. Append-only (no UPDATE/DELETE grants for the app role on audit tables) **[A — implemented via a separate DB role in M6A]**. |
| NFR-SEC-07 | CSV injection protection (FR-EX-03). |
| NFR-PRIV-01 | No surveillance data is collected (AS-5). Product analytics are aggregate and exclude descriptions. |
| NFR-PRIV-02 | Logs and Sentry events exclude entry descriptions, comments and emails (scrubbing rules + tests). |

**Data retention**

| Data | Retention |
|---|---|
| Time entries, timesheets, approval events, revisions | While the workspace exists (default indefinitely); admin-configurable minimum 3 years for compliance **[D-08]** |
| Soft-deleted entries | Purged 30 days after deletion (revision metadata retained) |
| Deleted workspaces | Hard-deleted 30 days after deletion request |
| Audit log | 2 years, then purged |
| Sessions | 30-day rolling; expired sessions purged daily |
| Idempotency keys | 24 h |
| Import staging (`import_batches/items`) | 7 days after creation or 24 h after commit/discard |
| Activity suggestions (GitHub) | 30 days if not accepted; dismissed ones deleted after 7 days |
| Application logs | 30 days (provider default or log drain config) |
| Backups | Daily logical backups kept 35 days; monthly kept 12 months **[A]** |

### 9.5 Operations

| ID | Requirement |
|---|---|
| NFR-OPS-01 | **Structured logs** (JSON via `pino`) with `requestId`, `userId` (hashed), `workspaceId`, route, latency, outcome; request id propagated to responses (`x-request-id`) and Sentry. |
| NFR-OPS-02 | **Error monitoring**: Sentry with release tracking; alert on new error types and on error rate > 1% over 5 min for `/api/v1/me/timer*`. |
| NFR-OPS-03 | **Health and uptime**: `/api/health` (app + `SELECT 1`), external uptime check every 1 min, alert after 2 consecutive failures. |
| NFR-OPS-04 | **Metrics/SLOs**: p95 latency and error rate for timer and submit endpoints; cron job success (each job writes a heartbeat row; alert if missing for 2 intervals). |
| NFR-OPS-05 | **Backups**: Neon PITR + daily `pg_dump` (custom format) via scheduled GitHub Actions workflow to encrypted object storage in a separate account/region **[A]**; restore runbook in `docs/runbooks/restore.md`. |
| NFR-OPS-06 | **Migrations**: forward-only, backward-compatible; `drizzle-kit check` in CI; production migrations only via CI. |
| NFR-OPS-07 | **Runbooks**: restore DB, rotate secrets (AUTH_SECRET, OAuth, encryption key), disable an integration, incident response, data export/deletion requests. |
| NFR-OPS-08 | **Environments**: local, preview (per PR, Neon branch), production. Seed data never runs in production. |
| NFR-OPS-09 | **Cost guardrails**: monthly budget alerts on Vercel/Neon/Resend/Sentry. |

---

## 10. Advanced integrations (Release: Advanced)

### 10.1 Principles

1. **Optional and isolated.** Core features never depend on an integration. Provider code lives in `server/integrations/providers/{name}` behind a common interface (`connect`, `refresh`, `pull`, `push`, `disconnect`). Provider outages produce sync errors, not app errors (NFR-REL-07).
2. **Human review before anything counts.** Imports land in a staging area (`import_batches/items`) and become entries only after the user accepts them. GitHub/GitLab activity is shown as **suggestions**, labelled "Activity is not evidence of hours worked", and never creates time automatically.
3. **Our approval is the source of truth for pushes.** Outbound sync (Jira, GitLab) pushes **approved** entries by default (setting: on approval | on submit | manual).
4. **Idempotent and traceable.** Every external object maps to an `external_links` or `import_items` row with a unique external id; re-runs update instead of duplicating.
5. **Least privilege.** Request the minimal scopes; store tokens encrypted; per-user connections for personal data, workspace connections only where required.
6. **Respect provider limits.** Honor `429`/`Retry-After`, exponential backoff with jitter, max 4 retries per step, per-connection concurrency of 1–2 requests.
7. **Durable jobs.** All sync work runs in Inngest functions (§8.1) with steps per page/batch; status visible in **Admin → Integrations** and per-user **Settings → Connections**.

### 10.2 Common integration UX

- **Connect** (OAuth or API key) → **Map** (external project ↔ local project; issue key pattern → task) → **Preview** (first sync shows what will happen) → **Run** → **Review** (imports/suggestions) → **Monitor** (last run, next run, errors, "retry now").
- Each synced entry shows a provider badge and a link to the external item; edit/delete of a pushed entry shows "will update in Jira on next approval".

### 10.3 Jira Cloud worklogs (first priority) — FR-IN-02, FR-IN-03

| Aspect | Specification |
|---|---|
| User value | Developers stop double-entering time in Jira; managers see Jira issue-level actuals that match approved timesheets. |
| Auth | Atlassian OAuth 2.0 (3LO) per user (each worklog authored by the real person). Classic scopes **`read:jira-work`** (read worklogs/issues) and **`write:jira-work`** (add/update/delete worklogs) **[V]**, plus `read:jira-user` and `offline_access` (refresh tokens) **[A — confirm in Atlassian scopes page]**. Granular alternatives exist (e.g. `write:issue-worklog:jira`) **[V]**. |
| Account permissions | In Jira: **Browse projects** and **Work on issues** to add worklogs; **Edit own worklogs** / **Delete own worklogs** to update/delete; issue-level security where configured. **Time tracking must be enabled** in Jira or worklog operations error **[V]**. |
| Data mapping (push) | Task `external_ref` (issue key, e.g. `PAY-123`) → `POST /rest/api/3/issue/{issueIdOrKey}/worklog` **[V]** with `started` = entry `start_at` rendered with offset (`2026-12-18T14:00:00.000+0100`), `timeSpentSeconds` = entry duration (rounded per workspace setting, min 60 s) **[V field]**, `comment` = description as Atlassian Document Format paragraph **[V]**; worklog entity property `timeTracker.entryId` set via `properties` **[V field]** for back-reference. Duration-only entries use `started` = local date 09:00 in entry zone **[D-11]**. Query param `notifyUsers=false` **[V]** to avoid spam. |
| Data mapping (pull) | `GET /rest/api/3/worklog/updated?since=` and `/worklog/deleted?since=` (pages of ≤ 1,000 ids; excludes the last minute) **[V]** → `POST /rest/api/3/worklog/list` (≤ 1,000 ids) **[V]** filtered to the connected user's `accountId` → staging items. Issue picker uses Jira search to attach issue keys to tasks. |
| Direction | **Push** (primary): local → Jira on approval. **Pull** (optional): Jira → local drafts for worklogs created directly in Jira; never auto-accepted. |
| Provider limits | OAuth apps are subject to **points-based hourly quotas** (Global Pool 65,000 points/hour shared across all tenants by default), **burst per-endpoint limits** (e.g. POST default steady-state on the order of 25–100 rps per tenant), and **per-issue write limits (20 writes / 2 s, 100 writes / 30 s)**; all return `429` with `Retry-After` and `RateLimit-Reason` **[V]**. Enforcement of the points-based model began 2 March 2026 **[V]**. Free-plan Jira tenants have lower burst limits **[V]**. Design: ≤ 2 concurrent requests per tenant, sequential writes per issue, honor `Retry-After`. |
| Plan restrictions | Works on all Jira Cloud plans that allow time tracking; Jira Data Center/Server out of scope (different auth/API) **[A]**. |
| Duplicate handling | `external_links (time_entry_id, connection_id)` unique → push is update (`PUT …/worklog/{id}`) if a link exists, create otherwise; content hash (`last_pushed_hash`) skips no-op updates; before creating, look up existing worklogs on the issue by our entity property to recover from "created but response lost" failures. Pulled worklogs whose property `timeTracker.entryId` matches a local entry are recognized as our own and ignored. |
| Edits/deletes | Reopen + re-approve → update remote worklog. Local delete after push → remote delete on next approval of that week (or immediately if the week is reopened and the entry is deleted, with confirmation). Remote deletion detected via `/worklog/deleted` → link marked `orphaned` and user notified; local entry unchanged. |
| Failure recovery | Per-entry status `pending/synced/failed` with last error; automatic retries with backoff; `401` → refresh token once, then mark connection `error` and notify user to reconnect; `403/404` (no permission / issue moved) → item `failed`, user can remap issue key; "Retry failed" button. |
| User review | Push preview before first sync and a "Jira sync" column in the week view; pulled worklogs appear in **Import review** with accept/skip. |
| Disconnect | See §10.9. |

### 10.4 GitHub activity suggestions — FR-IN-04

| Aspect | Specification |
|---|---|
| User value | Helps developers reconstruct a forgotten afternoon by showing their own commits, PRs and reviews on a timeline next to their week. **Suggestions only — never proof of hours.** |
| Auth | **GitHub App** (separate from the sign-in OAuth app) installed on the org/repos by an org owner; per-user **user access token** to attribute activity to the signed-in user. Repository permissions (read-only): **Metadata**, **Contents** (commits), **Pull requests** **[A — confirm exact permission names when registering the app]**. No write permissions. |
| Data collected | Commit SHA, repo, author date, first line of message; PR number, title, created/merged times; review submitted times. **No diffs, file contents or full messages stored.** |
| Data mapping | Activity clustered into sessions (events within 45 min gap) → suggested entry: start = first event − 15 min (configurable 0–60), end = last event + 15 min, task = issue key parsed from branch/PR title (`[A-Z]+-\d+`) mapped via tasks' `external_ref`, description = PR title. Shown as ghost blocks in the week view with "Add as entry" (opens prefilled form the user edits). |
| Direction | Read-only, GitHub → suggestions. |
| Provider limits | Installation tokens: 5,000 requests/hour (+50 per repo and per user above 20, max 12,500; 15,000 for Enterprise Cloud orgs); user tokens share the user's 5,000/hour budget; secondary limits: ≤ 100 concurrent requests, ≤ 900 points/min per REST endpoint, content-creation limits (not applicable — read-only) **[V]**. Exceeding returns 403/429; wait for `retry-after` or `x-ratelimit-reset`, else ≥ 1 min with exponential backoff **[V]**. |
| Plan restrictions | Works for public and private repos where the app is installed; org policies may require owner approval of the app **[A]**. |
| Freshness | Webhooks (`push`, `pull_request`, `pull_request_review`) verified with the webhook secret (HMAC SHA-256) enqueue suggestion refresh; nightly backfill for the last 7 days as a fallback. |
| Duplicate handling | `activity_suggestions UNIQUE (connection_id, kind, external_id)`; accepted suggestion stores the created entry id; overlapping existing entries suppress suggestions for that interval. |
| Failure recovery | Webhook delivery failures recovered by the nightly backfill; token revoked → connection `error`, suggestions hidden. |
| User review | Always: suggestions are invisible to managers and never included in reports; only accepted (user-confirmed) entries count. |

### 10.5 GitLab time logs — FR-IN-05, FR-IN-06

| Aspect | Specification |
|---|---|
| User value | Teams on GitLab get approved time reflected in issue/MR "time spent" without manual `/spend`. |
| Auth | GitLab OAuth application per user (supports GitLab.com and self-managed base URL). Scope **`api`** for push (write) or **`read_api`** for import-only **[A — scope names per GitLab OAuth docs]**. |
| Account permissions | To add time spent: **Planner, Reporter, Developer, Maintainer or Owner** role on the project; to delete a timelog: author or **Maintainer/Owner** **[V]**. |
| Data mapping (push) | Preferred: GraphQL `timelogCreate` mutation with `spentAt`, `timeSpent`, `summary`, `issuableId` so the date is correct **[A — verify mutation fields]**. REST `POST /projects/:id/issues/:issue_iid/add_spent_time` accepts only `duration` (e.g. `3h30m`) and `summary` **[V]** — it records the spend at the current time, so it is used only as a fallback for same-day entries. Summary includes marker `[tt:{entryId}]` for back-reference. Task `external_ref` like `group/project#123` or `!45` for MRs. |
| Data mapping (pull) | GraphQL `timelogs` query filtered by user and date range **[V — documented query]** → staging items. |
| Direction | Push approved entries (primary); optional pull as drafts. |
| Provider limits | GitLab.com applies per-user/IP API rate limits returning 429 **[A — check current GitLab.com limits page]**; self-managed limits are admin-configured. Totals per item cannot exceed 4 years; subtractions cannot go below 0 **[V]**. |
| Duplicate handling | `external_links` keyed by timelog global id; REST fallback does not return a timelog id → after push, query timelogs for the issue and match on the `[tt:…]` marker to record the id. GitLab's own commit-message time tracking (`@1h30m`) can create entries in parallel **[V]** — pulled timelogs with commit-derived summaries are flagged for the user to skip. |
| Edits/deletes | Timelogs are immutable in practice; update = delete (`timelogDelete` GraphQL **[V]**) + create; requires author or Maintainer. |
| Failure recovery | Same pattern as Jira; self-managed TLS/URL errors surface in connection status. |
| User review | Push preview; import review for pulls. |

### 10.6 Clockify import — FR-IN-07

| Aspect | Specification |
|---|---|
| User value | Teams migrating from Clockify bring history (projects, tasks, entries) without retyping. |
| Auth | User-supplied API key sent as `X-Api-Key` **[V]** (stored encrypted, deleted after import unless "keep syncing" is chosen). Workspaces on a subdomain need a workspace-specific key **[V]**; regional base URLs (EU `euc1`, USA `use2`, UK `euw2`, AU `apse2`) must be selectable **[V]**. |
| Data mapping | Clockify workspace → our workspace (user chooses); project → project (name, billable, client name), task → task, time entry → time entry (`start`, `end`, `description`, `billable`, `projectId`, `taskId`); tags → description suffix until FR-PT-05; running entries (no end) are skipped. |
| Direction | One-time import, optional incremental pull (daily) for a transition period ≤ 90 days. No write-back. |
| Provider limits | API-key rate limits by plan, counted per workspace: **FREE 30 requests/hour**, BASIC/STANDARD/PRO 20 requests/second, ENTERPRISE 50 requests/second **[V]**. Pagination via `page`/`pageSize` with a `Last-Page` header **[V]**. Because the free plan allows only 30 requests/hour, large free-plan imports are slow → offer **CSV import** (FR-IN-09) of a Clockify detailed report as the recommended path. |
| Plan restrictions | Webhooks are plan-limited (3 on FREE) **[V]** — not used; polling only. |
| Duplicate handling | `import_items UNIQUE (batch_id, external_id)` + cross-batch check on `(source, external_id)` → `duplicate`; fuzzy check (same user, same start/end ±60 s, same project) flags likely duplicates of manually entered time. |
| Failure recovery | Batch resumable from last page cursor; partial batches remain in `previewing`. |
| User review | Full preview table with mapping summary, counts, conflicts (overlaps, archived projects, missing end) before commit; committed entries go to `open` weeks only — entries in submitted/approved weeks are listed as "needs reopen" and skipped by default. |

### 10.7 Toggl Track import — FR-IN-08

| Aspect | Specification |
|---|---|
| User value | Same as Clockify for teams leaving Toggl. |
| Auth | Toggl Track API v9 with the user's API token via HTTP Basic auth (`{token}:api_token`) **[A — official docs page could not be retrieved during verification]**. |
| Data mapping | Workspace → workspace; projects (name, billable, client) → projects; tasks (paid plans) → tasks; time entries (`start`, `stop`, `duration`, `description`, `billable`, `project_id`, `task_id`, `tags`) → entries. Negative `duration` indicates a running entry → skipped **[A]**. |
| Direction | One-time import + optional transition pull; no write-back. |
| Provider limits | Toggl applies per-plan hourly API quotas and per-second throttling, returning `402`/`429` when exceeded **[A — verify current limits before building]**. Prefer the Reports API / CSV export for large histories. |
| Plan restrictions | Tasks and some billable features are paid-plan only **[A]**. |
| Duplicate handling / recovery / review | Same pipeline as Clockify (shared import engine). |

### 10.8 Generic CSV import — FR-IN-09

Upload CSV (≤ 20 MB) → column mapping UI (date, start, end, duration, project, task, description, billable, email for admins importing for others) → Zod validation per row → preview with errors → commit. Dedup key: hash of (user, start/end or date+duration, project, description). Admin imports on behalf of others create entries with `created_by = admin` and notify owners.

### 10.9 Disconnection and data deletion — FR-IN-10

| Step | Behavior |
|---|---|
| Disconnect action | Available to the connection owner and workspace admins (for workspace-level connections). Confirmation dialog lists consequences. |
| Credentials | Tokens revoked at the provider where an API exists (Atlassian, GitHub, GitLab OAuth revoke) and **deleted from our database immediately**; API keys (Clockify/Toggl) deleted immediately. |
| Jobs | Scheduled syncs cancelled; in-flight jobs check connection status at each step and stop. |
| Local data | Entries already accepted remain (they are the user's time records) with source badge retained. Pending suggestions, staging import items and raw payloads are deleted within 24 h. `external_links` retained (status `disconnected`) for audit unless the user selects "also remove link history". |
| Remote data | Worklogs/timelogs already pushed to Jira/GitLab **are not deleted** on disconnect. Before disconnecting, the user may choose "delete worklogs created by Time Tracker" (requires a valid token; runs as a job; best effort with report). |
| Provider-side uninstall | GitHub App uninstall webhook / Atlassian app revocation → connection marked `revoked` and the same cleanup runs. |
| Account/workspace deletion | Implies disconnect of all connections first. |

---

## 11. Example flows

### 11.1 Starting a timer (with a running timer, UI "switch")

```mermaid
sequenceDiagram
    actor Dev
    participant UI as Timer bar (client)
    participant SA as startTimer server action
    participant TR as tracking.service
    participant DB as PostgreSQL
    Dev->>UI: Choose "Payments / PAY-123", press Start
    UI->>UI: Optimistic: show new timer at 00:00, disable button
    UI->>SA: {projectId, taskId, description, onRunning:"switch", idemKey}
    SA->>SA: requireMembership(slug); Zod parse
    SA->>TR: start(ctx, input)
    TR->>DB: BEGIN; pg_advisory_xact_lock(user)
    TR->>DB: SELECT active_timers WHERE user_id FOR UPDATE
    alt running timer exists
        TR->>DB: INSERT time_entries (old, end_at = now()); overlap check (flag path); revision
        TR->>DB: DELETE old active_timer
    end
    TR->>DB: INSERT active_timers (started_at = now()); store idempotency response
    TR->>DB: COMMIT
    TR-->>SA: {timer, stoppedEntry?}
    SA-->>UI: 201 + serverNow
    UI->>UI: Reconcile clock offset; BroadcastChannel notify other tabs
    Note over UI,DB: Failure: 409/422/network → rollback optimistic state, toast with reason, keep form values
```

### 11.2 Submitting a week

1. Developer opens `/w/acme/timesheet/2026-12-14`. Server loads (or lazily creates) the timesheet and entries; shows totals 38.5 h, one warning (Wednesday 0 h) and one blocker (entry flagged `has_overlap`).
2. Developer edits the overlapping entry (end 15:30 → 15:00); server re-checks overlap under the user lock; flags clear on both entries.
3. Developer presses **Submit**. Server: lock timesheet `FOR UPDATE` → status `open`, version matches, no blockers, no running timer started this week → status `submitted`, `approval_events(submit, total=138600 s, entries_hash)`, notify approver (in-app now; email digest if enabled).
4. A second click (or a retried request) with the same version returns 200 with the same state; no second event (BR-05).
5. Failure cases: blocker appears concurrently (e.g. auto-stop job) → 409 `SUBMIT_BLOCKED` listing it; approver unassigned → falls back to admins (BR-16).

### 11.3 Rejecting a timesheet

```mermaid
sequenceDiagram
    actor Mgr as Manager
    participant UI as Review screen
    participant TS as timesheets.service
    participant DB as PostgreSQL
    actor Dev
    Mgr->>UI: Open submitted week of Dev
    Mgr->>UI: Reject, comment "Thursday missing release work"
    UI->>TS: reject(ctx, {timesheetId, expectedVersion: 5, comment})
    TS->>DB: SELECT timesheet FOR UPDATE
    TS->>TS: assert status=submitted, version=5, ctx is effective approver, ctx.user ≠ owner, comment 5..2000
    TS->>DB: UPDATE status=rejected, version=6; INSERT approval_events(reject, comment)
    TS-->>UI: 200
    TS--)Dev: Notification + email "Week of 14 Dec needs changes"
    Dev->>Dev: Edits entries (allowed in rejected), resubmits
    Note over Mgr: Next review highlights entries changed since rejection (revisions after reject event)
    Note over TS: Failures: Dev withdrew meanwhile → 409 VERSION_CONFLICT; manager is not approver → 403
```

### 11.4 Importing an external worklog (Jira pull)

1. Developer has a Jira connection; the daily Inngest function `jira.pullWorklogs` runs: `GET /worklog/updated?since={cursor}` → ids → `POST /worklog/list` → keep only worklogs where `author.accountId` = the user's account and with no `timeTracker.entryId` property (not ours).
2. For each: map issue key → task via `external_ref` (or mark "unmapped"), `started` + `timeSpentSeconds` → start/end in the user's zone; insert into `import_items` (`UNIQUE(batch_id, external_id)`; cross-batch duplicate check). Cursor saved only after the page is stored (resumable).
3. On `429`, the step sleeps for `Retry-After` and retries (max 4); on `401`, refresh token once then mark connection `error`.
4. Developer sees "3 Jira worklogs to review" → Import review screen: each row shows mapping, overlap conflicts and target week status. They accept 2, skip 1.
5. Commit: each accepted item goes through the normal entry service (overlap → flagged, locked week → skipped with "needs reopen"), `source = integration`, `source_ref = import_item.id`, and an `external_links` row so the worklog is never imported twice or pushed back as a new worklog.

---

## 12. Acceptance checklist and open decisions

### 12.1 MVP acceptance checklist

- [ ] A new user signs in with GitHub and gets a personal workspace; a team workspace can be created and members invited/accepted (FR-WS-01…09).
- [ ] Roles enforce the §2.2 matrix server-side; cross-workspace ids return 404 (automated tenant-isolation suite passes).
- [ ] Projects/tasks can be created, edited, archived, restored; archived ones cannot receive time (FR-PT-01…03, BR-11/12).
- [ ] Only one running timer per user under 100 concurrent start requests; switch produces no gap/overlap; stop is idempotent (FR-TM-01…07, BR-01…03).
- [ ] Manual entries reject overlaps by default; timer/import overlaps are flagged and block submit until resolved/acknowledged (BR-04).
- [ ] DST test suite passes for the five zones in TR-13; entries crossing midnight/week boundaries are attributed to the start date (TR-09).
- [ ] Every entry change creates a revision; history visible to owner, approver, admin (FR-TE-06).
- [ ] Week submit/withdraw/approve/reject(with comment)/reopen work per §4.2 with correct actors; locked weeks reject edits (FR-TS-*, FR-AP-*).
- [ ] Summary totals equal the sum of detailed rows for random filters (property test); rounding/billable per BR-13/14.
- [ ] CSV export streams 100k rows, opens correctly in Excel and LibreOffice, and neutralizes formula injection (FR-EX-01/03).
- [ ] Weekly reminder sends at most once per user per week; opt-out works (FR-RM-01/04).
- [ ] Workspace settings and last-admin protection work (FR-AD-01/02).
- [ ] NFR targets measured on production-like data: PERF-01…06, A11Y-01…04 (axe clean), REL-02/03.
- [ ] Backups configured and one restore drill completed; monitoring alerts tested; runbooks written (NFR-OPS-*).
- [ ] Local setup from clean clone to running app in ≤ 30 min following §8.2.

### 12.2 Open decisions (with recommended defaults)

| ID | Decision | Options | **Recommended default** |
|---|---|---|---|
| D-01 | Auth library given Auth.js joining Better Auth | Stay on Auth.js v5 · Migrate to Better Auth now | **Stay on Auth.js v5 for MVP**, isolated in `server/auth`; re-evaluate before Advanced release |
| D-02 | Initial sign-in providers | GitHub only · GitHub + magic link · Google too | **GitHub in MVP; magic link in MVP+** |
| D-03 | Overlap scope | Per workspace · Across all of a user's workspaces | **Across workspaces** (same person, same clock) |
| D-04 | Entries crossing midnight | Attribute to start date · Split at midnight | **Attribute to start date**; split option later |
| D-05 | Who manages projects | Managers+admins · Everyone | **Managers+admins**, setting to allow members |
| D-06 | Changing week start with existing submitted weeks | Block · Allow with migration | **Block** with affected-user list |
| D-07 | Personal → team workspace conversion | Allowed · Not allowed | **Allowed** (one-way), approvals switch to required |
| D-08 | Retention on account deletion | Delete all entries · Pseudonymize | **Pseudonymize** in team workspaces; delete in personal workspaces |
| D-09 | PostgreSQL RLS | Now · Later | **Later** (composite FKs + scoped repos + tests now) |
| D-10 | SSO/SAML | Build · Defer | **Defer** to enterprise phase |
| D-11 | Jira push time for duration-only entries | 09:00 local · 00:00 local | **09:00 local** of the entry date |
| D-12 | Jira push trigger | On approval · On submit · Manual | **On approval** |
| D-13 | Overlap policy default | reject · flag | **reject** for manual; flag for system sources |
| D-14 | Default max timer hours before auto-stop target | 8 · 10 · 12 | **10 h** (auto-stop job fires at 24 h) |
| D-15 | Rounding default | none · 15 min nearest | **none** (exact) |
| D-16 | Vercel plan | Hobby · Pro | **Pro** for production (hourly cron, deployment protection bypass) |

---

## 13. References

Verified on 2026-12-21 unless marked otherwise.

| Topic | Source |
|---|---|
| Next.js installation, Node ≥ 20.9, TS ≥ 5.1, defaults | https://nextjs.org/docs/app/getting-started/installation |
| Auth.js installation (`next-auth@beta`, `AUTH_SECRET`, `proxy.ts` in Next.js 16), project joined Better Auth | https://authjs.dev/getting-started/installation |
| Auth.js Drizzle adapter | https://authjs.dev/getting-started/adapters/drizzle |
| Vercel Cron Jobs usage & limits (Hobby once/day; legacy → Schedules) | https://vercel.com/docs/cron-jobs/usage-and-pricing |
| Inngest on Vercel (`serve` in App Router, `maxDuration`, deployment protection bypass) | https://www.inngest.com/docs/deploy/vercel |
| Jira Cloud REST v3 issue worklogs (endpoints, scopes, permissions) | https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-worklogs/ |
| Jira Cloud rate limiting (points, burst, per-issue, enforcement date) | https://developer.atlassian.com/cloud/jira/platform/rate-limiting/ |
| GitHub REST API rate limits | https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api |
| GitLab Issues API time tracking (`add_spent_time`) | https://docs.gitlab.com/api/issues/ |
| GitLab time tracking (roles, timelogs, commit-message time) | https://docs.gitlab.com/user/project/time_tracking/ |
| Clockify API (auth, rate limits, regions, webhooks, pagination) | https://docs.clockify.me/ |
| Toggl Track API v9 | https://engineering.toggl.com/docs/ — **not retrievable during verification; all Toggl specifics are [A]** |
| Drizzle ORM / Kit | https://orm.drizzle.team/docs/overview **[A — not re-verified]** |
| WCAG 2.2 | https://www.w3.org/TR/WCAG22/ **[A — not re-verified]** |
