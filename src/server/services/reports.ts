import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { beds, properties, rooms, tenancies, tenants } from "@/server/db/schema";
import { listCollections, listDues, getMoneySummary } from "./collections";
import { listExpenses, getExpenseTotalThisMonth } from "./expenses";
import { getOccupancySummary } from "./inventory";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate, monthBounds } from "@/lib/dates";

export type ReportType =
  | "dues"
  | "collections"
  | "expenses"
  | "tenants"
  | "summary";

export const REPORT_META: Record<
  ReportType,
  { label: string; description: string; pdf: boolean }
> = {
  dues: { label: "Dues", description: "Every tenant with outstanding dues", pdf: true },
  collections: { label: "Collections", description: "All payments received", pdf: true },
  expenses: { label: "Expenses", description: "Property expenses by category", pdf: false },
  tenants: { label: "Tenants", description: "Active tenant register", pdf: false },
  summary: { label: "Monthly summary", description: "Per-property collections, dues & occupancy", pdf: false },
};

export type ReportTable = { title: string; headers: string[]; rows: string[][] };

export async function buildReport(
  orgId: string,
  type: ReportType,
  opts: { propertyId?: string; today: string },
): Promise<ReportTable> {
  switch (type) {
    case "dues": {
      const dues = await listDues(orgId, { propertyId: opts.propertyId });
      return {
        title: "Dues report",
        headers: ["Tenant", "Property", "Room", "Bed", "Since", "Outstanding"],
        rows: dues.map((d) => [
          d.name, d.propertyName, d.roomName, d.bedLabel,
          formatDisplayDate(d.oldestDueDate), formatPaise(d.outstandingPaise),
        ]),
      };
    }
    case "collections": {
      const cols = await listCollections(orgId, { propertyId: opts.propertyId });
      return {
        title: "Collections report",
        headers: ["Date", "Tenant", "Property", "Room", "Mode", "Amount", "Status"],
        rows: cols.map((c) => [
          formatDisplayDate(c.receivedAt.slice(0, 10)), c.tenantName, c.propertyName,
          c.roomName, (c.paymentMode ?? "").replace("_", " "),
          formatPaise(c.amountPaise), c.voided ? "Voided" : "Valid",
        ]),
      };
    }
    case "expenses": {
      const exp = await listExpenses(orgId, { propertyId: opts.propertyId });
      return {
        title: "Expenses report",
        headers: ["Date", "Category", "Description", "Vendor", "Paid by", "Amount"],
        rows: exp.map((e) => [
          formatDisplayDate(e.expenseDate), e.category, e.description ?? "",
          e.vendor ?? "", e.paidBy ?? "", formatPaise(e.amountPaise),
        ]),
      };
    }
    case "tenants": {
      const rows = await db
        .select({
          name: tenants.name, phone: tenants.phone,
          propertyName: properties.name, roomName: rooms.name, bedLabel: beds.label,
          rentPaise: tenancies.rentPaise, doj: tenancies.doj,
          status: tenancies.status, kyc: tenants.kycStatus,
        })
        .from(tenancies)
        .innerJoin(tenants, eq(tenants.id, tenancies.tenantId))
        .innerJoin(beds, eq(beds.id, tenancies.bedId))
        .innerJoin(rooms, eq(rooms.id, beds.roomId))
        .innerJoin(properties, eq(properties.id, tenancies.propertyId))
        .where(and(eq(tenancies.orgId, orgId), eq(tenancies.status, "active"), opts.propertyId ? eq(tenancies.propertyId, opts.propertyId) : undefined))
        .orderBy(desc(tenancies.createdAt));
      return {
        title: "Tenant register",
        headers: ["Name", "Phone", "Property", "Room", "Bed", "Rent", "Joined", "KYC"],
        rows: rows.map((r) => [
          r.name, r.phone, r.propertyName, r.roomName, r.bedLabel,
          formatPaise(r.rentPaise), formatDisplayDate(r.doj), r.kyc,
        ]),
      };
    }
    case "summary": {
      const props = opts.propertyId
        ? await db.select({ id: properties.id, name: properties.name }).from(properties).where(eq(properties.id, opts.propertyId))
        : await db.select({ id: properties.id, name: properties.name }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.isActive, true)));
      const monthStart = monthBounds(opts.today).start;
      const rows: string[][] = [];
      for (const p of props) {
        const [occ, money, expTotal] = await Promise.all([
          getOccupancySummary(orgId, p.id),
          getMoneySummary(orgId, { propertyId: p.id, monthStartISO: monthStart }),
          getExpenseTotalThisMonth(orgId, monthStart, p.id),
        ]);
        rows.push([
          p.name,
          `${occ.occupancyRate ?? 0}%`,
          `${occ.occupied}/${occ.total - occ.disabled}`,
          formatPaise(money.collectedThisMonthPaise),
          formatPaise(money.totalOutstandingPaise),
          formatPaise(expTotal),
          formatPaise(money.collectedThisMonthPaise - expTotal),
        ]);
      }
      return {
        title: "Monthly summary",
        headers: ["Property", "Occupancy", "Beds", "Collected", "Pending dues", "Expenses", "Net"],
        rows,
      };
    }
  }
}

export function toCsv(table: ReportTable): string {
  const esc = (v: string) => {
    // strip ₹ and commas from money for spreadsheet-friendliness
    const cleaned = v.replace(/₹/g, "").trim();
    if (/[",\n]/.test(cleaned)) return `"${cleaned.replace(/"/g, '""')}"`;
    return cleaned;
  };
  const lines = [table.headers.map(esc).join(",")];
  for (const row of table.rows) lines.push(row.map(esc).join(","));
  return lines.join("\n");
}
