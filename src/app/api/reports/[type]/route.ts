import { NextResponse } from "next/server";
import { getSessionContext } from "@/server/context";
import {
  buildReport,
  toCsv,
  type ReportType,
} from "@/server/services/reports";
import { todayIST } from "@/lib/dates";

const VALID: ReportType[] = [
  "dues",
  "collections",
  "expenses",
  "tenants",
  "summary",
];

export async function GET(
  req: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  const { type } = await params;
  if (!VALID.includes(type as ReportType)) {
    return new NextResponse("Unknown report", { status: 404 });
  }
  const ctx = await getSessionContext();
  const url = new URL(req.url);
  const propertyId = url.searchParams.get("propertyId") ?? undefined;
  const format = url.searchParams.get("format") ?? "csv";

  const table = await buildReport(ctx.orgId, type as ReportType, {
    propertyId,
    today: todayIST(),
  });

  if (format === "pdf") {
    const { renderReportPdf } = await import(
      "@/server/services/reports/pdf"
    );
    const pdf = await renderReportPdf(table);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${type}-report.pdf"`,
      },
    });
  }

  const csv = toCsv(table);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type}-report.csv"`,
    },
  });
}
