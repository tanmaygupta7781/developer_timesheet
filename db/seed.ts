/**
 * Idempotent Phase 1 seed script for AndorTech (`pnpm.cmd run db:seed`).
 *
 * Seeds:
 *   - 1 workspace: AndorTech (`slug: "andortech"`)
 *   - 4 demo users (1 Admin, 1 Manager, 2 Members) using SEED_DEFAULT_PASSWORD from .env
 *   - 3 projects: Enabled Services, M2H, Prime Inventory Trace
 *   - 3 basic tasks in each project: Development, Meetings, Testing
 *   - Sample timesheets (open, submitted, approved) + time entries + approval_events
 *
 * Safe to re-run multiple times without creating duplicates.
 * Never run seed data in production.
 */
import "dotenv/config";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { normalizePgConnectionString } from "./connection-string";
import * as schema from "./schema";
import { DEFAULT_WORKSPACE_NAME, DEFAULT_WORKSPACE_SLUG } from "../lib/constants";
import { getWeekStartDate } from "../lib/time";
import { hashPassword } from "../server/auth/password";

const DEMO_USERS = [
  {
    email: "admin@andortech.test",
    name: "Alex Rivera",
    roles: ["member", "manager", "admin"],
    approverEmail: null,
  },
  {
    email: "manager@andortech.test",
    name: "John Miller",
    roles: ["member", "manager"],
    approverEmail: "admin@andortech.test",
  },
  {
    email: "member1@andortech.test",
    name: "Sara Patel",
    roles: ["member"],
    approverEmail: "manager@andortech.test",
  },
  {
    email: "member2@andortech.test",
    name: "Rohan Mehta",
    roles: ["member"],
    approverEmail: "manager@andortech.test",
  },
] as const;

const SEED_PROJECTS = [
  {
    name: "Enabled Services",
    code: "ENS",
    color: "blue",
    clientName: "AndorTech",
    billableDefault: true,
  },
  {
    name: "M2H",
    code: "M2H",
    color: "emerald",
    clientName: "AndorTech",
    billableDefault: true,
  },
  {
    name: "Prime Inventory Trace",
    code: "PIT",
    color: "purple",
    clientName: "AndorTech",
    billableDefault: true,
  },
] as const;

const SEED_TASKS = ["Development", "Meetings", "Testing"] as const;

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run db:seed in production!");
  }

  const dbUrl = normalizePgConnectionString(
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
  );
  if (!dbUrl) {
    throw new Error("DATABASE_URL is not set in .env");
  }

  const seedPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error("Set SEED_DEFAULT_PASSWORD (min 8 chars) in .env before seeding.");
  }

  const pool = new Pool({ connectionString: dbUrl });
  const db = drizzle(pool, { schema });

  try {
    console.log("Seeding AndorTech Phase 1 database...");

    // 1. Workspace
    await db
      .insert(schema.workspaces)
      .values({
        slug: DEFAULT_WORKSPACE_SLUG,
        name: DEFAULT_WORKSPACE_NAME,
        timeZone: "Asia/Kolkata",
        weekStart: 1,
        approvalsRequired: true,
        overlapPolicy: "reject",
      })
      .onConflictDoNothing({ target: schema.workspaces.slug });

    const [workspace] = await db
      .select()
      .from(schema.workspaces)
      .where(eq(schema.workspaces.slug, DEFAULT_WORKSPACE_SLUG))
      .limit(1);

    if (!workspace) {
      throw new Error("Failed to resolve AndorTech workspace.");
    }

    // 2. Users + Memberships
    const userIdByEmail = new Map<string, string>();
    const membershipIdByEmail = new Map<string, string>();

    for (const u of DEMO_USERS) {
      const email = u.email.toLowerCase();
      await db
        .insert(schema.users)
        .values({
          email,
          name: u.name,
          passwordHash: await hashPassword(seedPassword),
          timeZone: "Asia/Kolkata",
        })
        .onConflictDoNothing({ target: schema.users.email });

      const [user] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);

      if (!user) throw new Error(`Failed to resolve user ${email}`);
      userIdByEmail.set(email, user.id);

      await db
        .insert(schema.memberships)
        .values({
          workspaceId: workspace.id,
          userId: user.id,
          roles: [...u.roles],
          status: "active",
        })
        .onConflictDoNothing({
          target: [schema.memberships.workspaceId, schema.memberships.userId],
        });

      const [membership] = await db
        .select()
        .from(schema.memberships)
        .where(
          and(
            eq(schema.memberships.workspaceId, workspace.id),
            eq(schema.memberships.userId, user.id)
          )
        )
        .limit(1);

      if (!membership) throw new Error(`Failed to resolve membership for ${email}`);
      membershipIdByEmail.set(email, membership.id);
    }

    // Link approvers after all memberships exist
    for (const u of DEMO_USERS) {
      if (!u.approverEmail) continue;
      const membershipId = membershipIdByEmail.get(u.email);
      const approverMembershipId = membershipIdByEmail.get(u.approverEmail);
      if (membershipId && approverMembershipId) {
        await db
          .update(schema.memberships)
          .set({ approverMembershipId })
          .where(eq(schema.memberships.id, membershipId));
      }
    }

    // 3. Projects + Tasks
    const projectIdByName = new Map<string, string>();
    const taskIdByKey = new Map<string, string>();

    for (const p of SEED_PROJECTS) {
      let [project] = await db
        .select()
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.workspaceId, workspace.id),
            sql`lower(${schema.projects.name}) = lower(${p.name})`,
            isNull(schema.projects.archivedAt)
          )
        )
        .limit(1);

      if (!project) {
        [project] = await db
          .insert(schema.projects)
          .values({
            workspaceId: workspace.id,
            name: p.name,
            code: p.code,
            color: p.color,
            clientName: p.clientName,
            billableDefault: p.billableDefault,
          })
          .returning();
      }

      projectIdByName.set(p.name, project.id);

      for (const taskName of SEED_TASKS) {
        let [task] = await db
          .select()
          .from(schema.tasks)
          .where(
            and(
              eq(schema.tasks.projectId, project.id),
              sql`lower(${schema.tasks.name}) = lower(${taskName})`,
              isNull(schema.tasks.archivedAt)
            )
          )
          .limit(1);

        if (!task) {
          [task] = await db
            .insert(schema.tasks)
            .values({
              workspaceId: workspace.id,
              projectId: project.id,
              name: taskName,
            })
            .returning();
        }

        taskIdByKey.set(`${p.name}::${taskName}`, task.id);
      }
    }

    // 4. Sample timesheets + entries + approval_events (idempotent: only inserts entries when timesheet is empty)
    const thisWeek = getWeekStartDate(new Date(), 1);
    const lastWeek = addDays(thisWeek, -7);
    const twoWeeksAgo = addDays(thisWeek, -14);

    const managerId = userIdByEmail.get("manager@andortech.test")!;
    const member1Id = userIdByEmail.get("member1@andortech.test")!;
    const member2Id = userIdByEmail.get("member2@andortech.test")!;

    const ensId = projectIdByName.get("Enabled Services")!;
    const m2hId = projectIdByName.get("M2H")!;
    const pitId = projectIdByName.get("Prime Inventory Trace")!;

    async function ensureTimesheetWithEntries(opts: {
      userId: string;
      weekStart: string;
      status: "open" | "submitted" | "approved";
      decidedBy?: string;
      decisionComment?: string;
      entries: Array<{
        dayOffset: number;
        startHour: number;
        endHour: number;
        projectId: string;
        projectName: string;
        taskName: string;
        description: string;
        billable: boolean;
      }>;
    }) {
      await db
        .insert(schema.timesheets)
        .values({
          workspaceId: workspace.id,
          userId: opts.userId,
          weekStart: opts.weekStart,
          status: opts.status,
          submittedAt: opts.status !== "open" ? new Date() : null,
          decidedAt: opts.status === "approved" ? new Date() : null,
          decidedBy: opts.status === "approved" ? (opts.decidedBy ?? null) : null,
          decisionComment: opts.decisionComment ?? null,
        })
        .onConflictDoNothing({
          target: [
            schema.timesheets.workspaceId,
            schema.timesheets.userId,
            schema.timesheets.weekStart,
          ],
        });

      const [ts] = await db
        .select()
        .from(schema.timesheets)
        .where(
          and(
            eq(schema.timesheets.workspaceId, workspace.id),
            eq(schema.timesheets.userId, opts.userId),
            eq(schema.timesheets.weekStart, opts.weekStart)
          )
        )
        .limit(1);

      if (!ts) return;

      const existingEntries = await db
        .select({ id: schema.timeEntries.id })
        .from(schema.timeEntries)
        .where(eq(schema.timeEntries.timesheetId, ts.id))
        .limit(1);

      if (existingEntries.length > 0) return;

      let totalSeconds = 0;
      let billableSeconds = 0;

      for (const e of opts.entries) {
        const localDate = addDays(opts.weekStart, e.dayOffset);
        const startAt = new Date(`${localDate}T${String(e.startHour).padStart(2, "0")}:00:00+05:30`);
        const endAt = new Date(`${localDate}T${String(e.endHour).padStart(2, "0")}:00:00+05:30`);
        const durationSeconds = Math.floor((endAt.getTime() - startAt.getTime()) / 1000);
        totalSeconds += durationSeconds;
        if (e.billable) billableSeconds += durationSeconds;

        await db.insert(schema.timeEntries).values({
          workspaceId: workspace.id,
          userId: opts.userId,
          projectId: e.projectId,
          taskId: taskIdByKey.get(`${e.projectName}::${e.taskName}`) ?? null,
          timesheetId: ts.id,
          description: e.description,
          startAt,
          endAt,
          durationSeconds,
          localDate,
          timeZone: "Asia/Kolkata",
          billable: e.billable,
          source: "manual",
          createdBy: opts.userId,
        });
      }

      if (opts.status === "submitted" || opts.status === "approved") {
        await db.insert(schema.approvalEvents).values({
          workspaceId: workspace.id,
          timesheetId: ts.id,
          action: "submit",
          fromStatus: "open",
          toStatus: "submitted",
          actorUserId: opts.userId,
          totalSeconds,
          billableSeconds,
        });
      }

      if (opts.status === "approved" && opts.decidedBy) {
        await db.insert(schema.approvalEvents).values({
          workspaceId: workspace.id,
          timesheetId: ts.id,
          action: "approve",
          fromStatus: "submitted",
          toStatus: "approved",
          actorUserId: opts.decidedBy,
          comment: opts.decisionComment ?? "Looks good!",
          totalSeconds,
          billableSeconds,
        });
      }
    }

    // Open week for Sara (member1)
    await ensureTimesheetWithEntries({
      userId: member1Id,
      weekStart: thisWeek,
      status: "open",
      entries: [
        {
          dayOffset: 0,
          startHour: 9,
          endHour: 13,
          projectId: ensId,
          projectName: "Enabled Services",
          taskName: "Development",
          description: "API integration and validation setup",
          billable: true,
        },
        {
          dayOffset: 0,
          startHour: 14,
          endHour: 15,
          projectId: ensId,
          projectName: "Enabled Services",
          taskName: "Meetings",
          description: "Weekly sprint sync",
          billable: false,
        },
      ],
    });

    // Submitted week for Sara (waiting for Manager approval)
    await ensureTimesheetWithEntries({
      userId: member1Id,
      weekStart: lastWeek,
      status: "submitted",
      entries: [
        {
          dayOffset: 0,
          startHour: 9,
          endHour: 17,
          projectId: m2hId,
          projectName: "M2H",
          taskName: "Development",
          description: "Implemented core dashboard workflows",
          billable: true,
        },
        {
          dayOffset: 1,
          startHour: 10,
          endHour: 16,
          projectId: m2hId,
          projectName: "M2H",
          taskName: "Testing",
          description: "End-to-end smoke testing and bug fixes",
          billable: true,
        },
      ],
    });

    // Approved week for Rohan (member2)
    await ensureTimesheetWithEntries({
      userId: member2Id,
      weekStart: twoWeeksAgo,
      status: "approved",
      decidedBy: managerId,
      decisionComment: "Approved — clean summary.",
      entries: [
        {
          dayOffset: 0,
          startHour: 9,
          endHour: 17,
          projectId: pitId,
          projectName: "Prime Inventory Trace",
          taskName: "Development",
          description: "Inventory barcode tracking module",
          billable: true,
        },
        {
          dayOffset: 1,
          startHour: 11,
          endHour: 12,
          projectId: pitId,
          projectName: "Prime Inventory Trace",
          taskName: "Meetings",
          description: "Stakeholder demo and feedback review",
          billable: false,
        },
      ],
    });

    // 5. General public holidays (idempotent)
    const SEED_HOLIDAYS = [
      { holidayDate: "2026-01-01", name: "New Year's Day" },
      { holidayDate: "2026-01-26", name: "Republic Day" },
      { holidayDate: "2026-03-04", name: "Holi" },
      { holidayDate: "2026-04-03", name: "Good Friday" },
      { holidayDate: "2026-05-01", name: "Labour Day" },
      { holidayDate: "2026-08-15", name: "Independence Day" },
      { holidayDate: "2026-10-02", name: "Gandhi Jayanti" },
      { holidayDate: "2026-10-20", name: "Dussehra" },
      { holidayDate: "2026-11-09", name: "Diwali" },
      { holidayDate: "2026-12-25", name: "Christmas Day" },
      { holidayDate: "2027-01-01", name: "New Year's Day" },
    ] as const;

    for (const h of SEED_HOLIDAYS) {
      await db
        .insert(schema.holidays)
        .values({
          workspaceId: workspace.id,
          holidayDate: h.holidayDate,
          name: h.name,
        })
        .onConflictDoNothing({
          target: [schema.holidays.workspaceId, schema.holidays.holidayDate],
        });
    }

    console.log("Seed complete!");
    console.log("  Workspace:", DEFAULT_WORKSPACE_NAME, `(/w/${DEFAULT_WORKSPACE_SLUG})`);
    console.log("  Users:", DEMO_USERS.map((u) => u.email).join(", "));
    console.log("  Password: read from SEED_DEFAULT_PASSWORD in .env");
    console.log("  Projects:", SEED_PROJECTS.map((p) => p.name).join(", "));
    console.log("  Tasks per project:", SEED_TASKS.join(", "));
    console.log("  Holidays:", SEED_HOLIDAYS.map((h) => `${h.holidayDate} ${h.name}`).join(", "));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
