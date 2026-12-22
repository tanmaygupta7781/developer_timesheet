/**
 * Drizzle schema barrel export.
 *
 * The PostgreSQL dev should add modular schema files here (per Requirements.md §6 & §7.1):
 *   - db/schema/auth.ts        (users, accounts, sessions, verification_tokens)
 *   - db/schema/workspaces.ts  (workspaces, memberships)
 *   - db/schema/catalog.ts     (projects, tasks)
 *   - db/schema/tracking.ts    (active_timers, time_entries)
 *   - db/schema/timesheets.ts  (timesheets, approval_events)
 *
 * Then re-export them from this file:
 *   export * from "./auth";
 *   ...
 */
export {};
