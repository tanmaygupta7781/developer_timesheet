import { NextResponse } from "next/server";

export async function GET() {
  // TODO (DB dev): Add a lightweight `SELECT 1` ping once PostgreSQL is connected.
  return NextResponse.json({
    status: "ok",
    database: "pending-setup",
    timestamp: new Date().toISOString(),
  });
}
