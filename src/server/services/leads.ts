import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { leads } from "@/server/db/schema";
import type { LeadRow } from "@/lib/leads";

export type { LeadRow };

export async function listLeads(
  orgId: string,
  propertyId?: string,
): Promise<LeadRow[]> {
  const rows = await db
    .select({
      id: leads.id,
      name: leads.name,
      phone: leads.phone,
      source: leads.source,
      expectedDoj: leads.expectedDoj,
      note: leads.note,
      status: leads.status,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .where(
      and(
        eq(leads.orgId, orgId),
        propertyId ? eq(leads.propertyId, propertyId) : undefined,
      ),
    )
    .orderBy(desc(leads.createdAt));

  return rows.map((r) => ({
    ...r,
    createdAt:
      r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));
}
