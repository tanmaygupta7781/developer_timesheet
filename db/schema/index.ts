/**
 * Drizzle schema barrel export — Basic Phase 1 (11 tables across 6 files).
 *
 * Files:
 *   1. auth.ts        -> users (Email + Password hash)
 *   2. workspaces.ts  -> workspaces, memberships
 *   3. catalog.ts     -> projects, tasks
 *   4. timesheets.ts  -> timesheets, approval_events
 *   5. tracking.ts    -> active_timers, time_entries
 *   6. holidays.ts    -> holidays, day_entry_overrides
 */
export * from "./auth";
export * from "./workspaces";
export * from "./catalog";
export * from "./timesheets";
export * from "./tracking";
export * from "./holidays";
