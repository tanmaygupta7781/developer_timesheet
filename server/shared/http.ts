import { NextResponse } from "next/server";
import { AppError } from "./errors";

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
