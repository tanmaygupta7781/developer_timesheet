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
