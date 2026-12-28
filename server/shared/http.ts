import { NextResponse } from "next/server";
import { AppError } from "@/server/shared/errors";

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
    if (error instanceof AppError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
            details: error.details,
          },
        },
        { status: error.httpStatus }
      );
    }
    throw error;
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AppError("VALIDATION_FAILED", 422, "Request body must contain valid JSON.");
    }
    throw error;
  }
}
