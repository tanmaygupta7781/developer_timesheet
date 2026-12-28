export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_FAILED"
  | "PROJECT_ARCHIVED"
  | "TASK_ARCHIVED"
  | "LAST_ADMIN"
  | "TIMER_ALREADY_RUNNING"
  | "TIMER_NOT_RUNNING"
  | "VERSION_CONFLICT"
  | "OVERLAP"
  | "DATE_LOCKED"
  | "TIMESHEET_LOCKED"
  | "INVALID_STATE_TRANSITION"
  | "SUBMIT_BLOCKED"
  | "RATE_LIMITED"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    public readonly httpStatus: number,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }
}
