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

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{1,12}$/, "Code must be 1–12 uppercase letters, numbers, _ or -")
    .optional()
    .or(z.literal("")),
  clientName: z.string().trim().max(80).optional().or(z.literal("")),
  billableDefault: z.boolean().default(false),
});

export const updateProjectSchema = createProjectSchema.extend({
  id: z.string().uuid(),
});

export const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(2, "Task name must be at least 2 characters").max(80),
  externalRef: z.string().trim().max(40).optional().or(z.literal("")),
});

export const updateTaskSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2, "Task name must be at least 2 characters").max(80),
  externalRef: z.string().trim().max(40).optional().or(z.literal("")),
});

export const rejectTimesheetSchema = z.object({
  timesheetId: z.string().uuid(),
  comment: z.string().trim().min(5, "Please explain what needs to be fixed").max(2000),
});

export const createMemberSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  roles: z.array(roleSchema).min(1),
  approverMembershipId: z.string().uuid().nullable().optional().or(z.literal("")),
  password: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(128),
});

export const updateMemberSchema = z.object({
  membershipId: z.string().uuid(),
  roles: z.array(roleSchema).min(1),
  approverMembershipId: z.string().uuid().nullable().optional().or(z.literal("")),
});

export const resetMemberPasswordSchema = z.object({
  userId: z.string().uuid(),
  password: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128),
});

export const createHolidaySchema = z.object({
  holidayDate: isoDateSchema,
  name: z.string().trim().min(2, "Holiday name must be at least 2 characters").max(80),
});

export const setDayOverridesSchema = z.object({
  overrideDate: isoDateSchema,
  userIds: z.array(z.string().uuid()),
  reason: z.string().trim().max(200).optional().or(z.literal("")),
});
