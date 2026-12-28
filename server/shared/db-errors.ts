import "server-only";

export interface PgErrorDetails {
  code?: string;
  constraint?: string;
}

/**
 * Unwrap a PostgreSQL / Drizzle error chain up to 4 levels deep to extract
 * the SQLSTATE code (e.g. "23505") and constraint name.
 */
export function getPgError(err: unknown): PgErrorDetails | null {
  let current: unknown = err;
  for (let i = 0; i < 4 && typeof current === "object" && current !== null; i++) {
    const obj = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof obj.code === "string") {
      return {
        code: obj.code,
        constraint: typeof obj.constraint === "string" ? obj.constraint : undefined,
      };
    }
    current = obj.cause;
  }
  return null;
}

export function isUniqueViolation(err: unknown): boolean {
  return getPgError(err)?.code === "23505";
}
