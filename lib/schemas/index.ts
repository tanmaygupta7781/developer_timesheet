import { z } from "zod";

export const roleSchema = z.enum(["member", "manager", "admin"]);

export const timesheetStatusSchema = z.enum([
  "open",
  "submitted",
  "approved",
  "rejected",
]);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected date in YYYY-MM-DD format");

export const calendarDateSchema = isoDateSchema.refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Expected a valid calendar date");

const offsetDateTimeSchema = z
  .string()
  .regex(/T.*(?:Z|[+-]\d{2}:\d{2})$/, "Expected an ISO timestamp with an offset")
  .refine((value) => Number.isFinite(Date.parse(value)), "Expected a valid timestamp");

const uuidSchema = z.string().uuid();

export const startTimerSchema = z.object({
  projectId: uuidSchema,
  taskId: uuidSchema.nullable().optional(),
  description: z.string().trim().max(2000).default(""),
  billable: z.boolean().optional(),
  onRunning: z.enum(["fail", "switch"]).default("fail"),
});

export const stopTimerSchema = z.object({
  expectedVersion: z.number().int().positive(),
  endAt: offsetDateTimeSchema.optional(),
});

export const updateActiveTimerSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    projectId: uuidSchema.optional(),
    taskId: uuidSchema.nullable().optional(),
    description: z.string().trim().max(2000).optional(),
    billable: z.boolean().optional(),
    startedAt: offsetDateTimeSchema.optional(),
  })
  .refine(
    ({ projectId, taskId, description, billable, startedAt }) =>
      projectId !== undefined ||
      taskId !== undefined ||
      description !== undefined ||
      billable !== undefined ||
      startedAt !== undefined,
    "At least one timer field must be updated"
  );

export const timerVersionSchema = z.object({
  expectedVersion: z.number().int().positive(),
});

export const timedEntrySchema = z.object({
  projectId: uuidSchema,
  taskId: uuidSchema.nullable().optional(),
  description: z.string().trim().max(2000).default(""),
  billable: z.boolean().default(false),
  startAt: offsetDateTimeSchema,
  endAt: offsetDateTimeSchema,
  timeZone: z.string().trim().min(1).max(100),
});

export const createManualEntrySchema = timedEntrySchema;

export const updateEntrySchema = z
  .object({
    entryId: uuidSchema,
    expectedVersion: z.number().int().positive(),
    changes: timedEntrySchema.partial(),
  })
  .refine(
    ({ changes }) => Object.keys(changes).length > 0,
    "At least one entry field must be updated"
  );

export const softDeleteEntrySchema = z.object({
  entryId: uuidSchema,
  expectedVersion: z.number().int().positive(),
});

export const acknowledgeOverlapSchema = z.object({
  entryId: uuidSchema,
  expectedVersion: z.number().int().positive(),
  note: z.string().trim().min(5).max(2000),
});

export const submitTimesheetSchema = z.object({
  timesheetId: uuidSchema,
  expectedVersion: z.number().int().positive(),
  confirmEmpty: z.boolean().default(false),
  weekStart: calendarDateSchema.optional(),
});

export const withdrawTimesheetSchema = z.object({
  timesheetId: uuidSchema,
  expectedVersion: z.number().int().positive(),
  weekStart: calendarDateSchema.optional(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_-]{1,12}$/)
    .optional()
    .or(z.literal("")),
  clientName: z.string().trim().max(80).optional(),
  billableDefault: z.boolean().default(false),
});

export const rejectTimesheetSchema = z.object({
  timesheetId: z.string().uuid(),
  comment: z.string().trim().min(5, "Please explain what needs to be fixed").max(2000),
});
