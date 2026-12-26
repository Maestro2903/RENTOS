import { formatDisplayDate } from "@/lib/dates";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { tenancies, tenants, tickets } from "@/server/db/schema";

export type AttentionItem = {
  kind: "urgent_complaint" | "under_notice" | "unverified_kyc";
  label: string;
  href: string;
};

/** "Needs attention" list for the dashboard — the owner's to-do surface. */
export async function getNeedsAttention(
  orgId: string,
  propertyId?: string,
): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];

  const urgent = await db
    .select({ id: tickets.id, title: tickets.title, tenantId: tickets.tenantId })
    .from(tickets)
    .where(
      and(
        eq(tickets.orgId, orgId),
        eq(tickets.priority, "urgent"),
        inArray(tickets.status, ["open", "in_progress"]),
        propertyId ? eq(tickets.propertyId, propertyId) : undefined,
      ),
    )
    .limit(5);
  for (const t of urgent) {
    items.push({
      kind: "urgent_complaint",
      label: `Urgent complaint: ${t.title}`,
      href: "/app/complaints",
    });
  }

  const notice = await db
    .select({
      tenantId: tenancies.tenantId,
      name: tenants.name,
      leave: tenancies.expectedLeaveDate,
    })
    .from(tenancies)
    .innerJoin(tenants, eq(tenants.id, tenancies.tenantId))
    .where(
      and(
        eq(tenancies.orgId, orgId),
        eq(tenancies.status, "active"),
        sql`${tenancies.noticeDate} is not null`,
        propertyId ? eq(tenancies.propertyId, propertyId) : undefined,
      ),
    )
    .limit(5);
  for (const n of notice) {
    items.push({
      kind: "under_notice",
      label: `${n.name} is under notice${n.leave ? ` and leaves on ${formatDisplayDate(n.leave)}` : ""}`,
      href: `/app/tenants/${n.tenantId}`,
    });
  }

  const unverified = await db
    .select({
      tenantId: tenants.id,
      name: tenants.name,
    })
    .from(tenants)
    .innerJoin(tenancies, eq(tenancies.tenantId, tenants.id))
    .where(
      and(
        eq(tenants.orgId, orgId),
        eq(tenants.kycStatus, "pending"),
        eq(tenancies.status, "active"),
        propertyId ? eq(tenancies.propertyId, propertyId) : undefined,
      ),
    )
    .limit(5);
  for (const u of unverified) {
    items.push({
      kind: "unverified_kyc",
      label: `${u.name}'s KYC is awaiting review`,
      href: `/app/tenants/${u.tenantId}`,
    });
  }

  return items;
}
