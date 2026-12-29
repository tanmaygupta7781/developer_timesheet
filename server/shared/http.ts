import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError } from "@/server/shared/errors";

const uuidSchema = z.string().uuid();

export function parseUuidParam(value: string, label = "ID"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError("VALIDATION_FAILED", 400, `Invalid ${label}.`);
  }
  return parsed.data;
}

export async function parseJsonBody<T = Record<string, unknown>>(
  req: Request
): Promise<T> {
  try {
    const data = (await req.json()) as unknown;
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Request body must be a JSON object."
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("VALIDATION_FAILED", 400, "Invalid JSON request body.");
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.httpStatus }
    );
  }

  console.error("Unhandled API error:", err);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong. Please try again." } },
    { status: 500 }
  );
}

export async function apiResponse<T>(
  operation: () => Promise<T>,
  successStatus = 200
): Promise<NextResponse> {
  try {
    return NextResponse.json(await operation(), { status: successStatus });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  return parseJsonBody<unknown>(request);
}