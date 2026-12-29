import { NextResponse, type NextRequest } from "next/server";
import Papa from "papaparse";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";
import { AppError } from "@/server/shared/errors";
import {
  getReportExportRows,
  parseReportFilters,
} from "@/server/reporting/service";

/**
 * Prevent Excel / Google Sheets CSV formula injection by prefixing cells
 * beginning with =, +, -, @, tab, or carriage return with a single quote.
 */
function sanitizeCsvCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawSlug = sp.get("slug")?.trim() || DEFAULT_WORKSPACE_SLUG;
    const ctx = await requireMembership(rawSlug);

    const filters = parseReportFilters({
      from: sp.get("from"),
      to: sp.get("to"),
      preset: sp.get("preset"),
      projectId: sp.get("projectId"),
      userId: sp.get("userId"),
      billable: sp.get("billable"),
      status: sp.get("status"),
      view: "detailed",
      page: "1",
    });

    const rows = await getReportExportRows(ctx, filters);
    const sanitizedRows = rows.map((row) => ({
      Date: sanitizeCsvCell(row.Date),
      Member: sanitizeCsvCell(row.Member),
      Email: sanitizeCsvCell(row.Email),
      Project: sanitizeCsvCell(row.Project),
      Task: sanitizeCsvCell(row.Task),
      Description: sanitizeCsvCell(row.Description),
      Hours: row.Hours,
      "Decimal Hours": row.DecimalHours,
      Billable: row.Billable,
      Source: sanitizeCsvCell(row.Source),
      Status: sanitizeCsvCell(row.Status),
    }));

    const csvBody = Papa.unparse(sanitizedRows, {
      columns: [
        "Date",
        "Member",
        "Email",
        "Project",
        "Task",
        "Description",
        "Hours",
        "Decimal Hours",
        "Billable",
        "Source",
        "Status",
      ],
      newline: "\r\n",
    });

    // Prefix UTF-8 BOM so Microsoft Excel detects Unicode properly
    const csvWithBom = `\uFEFF${csvBody}`;
    const safeSlug = ctx.workspaceSlug.replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = `timesheet-report_${safeSlug}_${filters.from}_${filters.to}.csv`;

    return new NextResponse(csvWithBom, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: err.httpStatus });
    }
    console.error("[reports export error]", err);
    return NextResponse.json(
      { error: "Unable to export report right now." },
      { status: 500 }
    );
  }
}
