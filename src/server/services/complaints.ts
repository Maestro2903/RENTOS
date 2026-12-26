import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  properties,
  rooms,
  tenants,
  ticketAttachments,
  ticketEvents,
  tickets,
  tenancies,
} from "@/server/db/schema";

export type TicketListItem = {
  id: string;
  code: number;
  title: string;
  category: string;
  location: string;
  priority: "normal" | "urgent";
  status: "open" | "in_progress" | "resolved" | "rejected";
  tenantName: string | null;
  roomName: string | null;
  propertyName: string;
  assignedToName: string | null;
  rating: number | null;
  createdAt: string;
  attachmentKey: string | null;
};

export type TicketCounts = {
  total: number;
  open: number;
  inProgress: number;
  urgent: number;
  pendingRating: number;
};

export async function listTickets(
  orgId: string,
  opts: { propertyId?: string; tenantId?: string } = {},
): Promise<TicketListItem[]> {
  const rows = await db
    .select({
      id: tickets.id,
      code: tickets.code,
      title: tickets.title,
      category: tickets.category,
      location: tickets.location,
      priority: tickets.priority,
      status: tickets.status,
      tenantName: tenants.name,
      roomName: rooms.name,
      propertyName: properties.name,
      assignedToName: tickets.assignedToName,
      rating: tickets.rating,
      createdAt: tickets.createdAt,
      attachmentKey: sql<string | null>`(
        select ${ticketAttachments.storageKey} from ${ticketAttachments}
        where ${ticketAttachments.ticketId} = ${tickets.id} limit 1
      )`,
    })
    .from(tickets)
    .leftJoin(tenants, eq(tenants.id, tickets.tenantId))
    .leftJoin(rooms, eq(rooms.id, tickets.roomId))
    .innerJoin(properties, eq(properties.id, tickets.propertyId))
    .where(
      and(
        eq(tickets.orgId, orgId),
        opts.propertyId ? eq(tickets.propertyId, opts.propertyId) : undefined,
        opts.tenantId ? eq(tickets.tenantId, opts.tenantId) : undefined,
      ),
    )
    .orderBy(desc(tickets.createdAt));

  return rows.map((r) => ({
    ...r,
    createdAt:
      r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));
}

export async function getTicketCounts(
  orgId: string,
  propertyId?: string,
): Promise<TicketCounts> {
  const rows = await db
    .select({
      status: tickets.status,
      priority: tickets.priority,
      rating: tickets.rating,
    })
    .from(tickets)
    .where(
      and(
        eq(tickets.orgId, orgId),
        propertyId ? eq(tickets.propertyId, propertyId) : undefined,
      ),
    );

  return {
    total: rows.length,
    open: rows.filter((r) => r.status === "open").length,
    inProgress: rows.filter((r) => r.status === "in_progress").length,
    urgent: rows.filter(
      (r) =>
        r.priority === "urgent" &&
        (r.status === "open" || r.status === "in_progress"),
    ).length,
    pendingRating: rows.filter((r) => r.status === "resolved" && r.rating == null)
      .length,
  };
}

export async function getActiveComplaintsCount(
  orgId: string,
  propertyId?: string,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tickets)
    .where(
      and(
        eq(tickets.orgId, orgId),
        inArray(tickets.status, ["open", "in_progress"]),
        propertyId ? eq(tickets.propertyId, propertyId) : undefined,
      ),
    );
  return row?.n ?? 0;
}

export async function getTicketDetail(orgId: string, ticketId: string) {
  const [ticket] = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.orgId, orgId)));
  if (!ticket) return null;

  const events = await db
    .select()
    .from(ticketEvents)
    .where(eq(ticketEvents.ticketId, ticketId))
    .orderBy(ticketEvents.createdAt);

  const attachments = await db
    .select()
    .from(ticketAttachments)
    .where(eq(ticketAttachments.ticketId, ticketId));

  return { ticket, events, attachments };
}

/** Resolve the tenant's tenancy + property + room for raising a complaint. */
export async function getTenantContext(orgId: string, tenantId: string) {
  const [row] = await db
    .select({
      tenancyId: tenancies.id,
      propertyId: tenancies.propertyId,
      roomId: beds.roomId,
    })
    .from(tenancies)
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .where(and(eq(tenancies.tenantId, tenantId), eq(tenancies.orgId, orgId)))
    .orderBy(desc(tenancies.createdAt))
    .limit(1);
  return row ?? null;
}
