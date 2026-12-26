import { NextResponse } from "next/server";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { getSessionContext } from "@/server/context";
import { db } from "@/server/db";
import { beds, properties, rooms, tenancies, tenants } from "@/server/db/schema";

export async function GET(req: Request) {
  const ctx = await getSessionContext();
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ tenants: [], rooms: [] });

  const like = `%${q}%`;

  const tenantRows = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      phone: tenants.phone,
      roomName: rooms.name,
      propertyName: properties.name,
    })
    .from(tenants)
    .innerJoin(tenancies, eq(tenancies.tenantId, tenants.id))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .where(
      and(
        eq(tenants.orgId, ctx.orgId),
        or(ilike(tenants.name, like), ilike(tenants.phone, like)),
      ),
    )
    .limit(6);

  const roomRows = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      propertyName: properties.name,
      occupied: sql<number>`count(${tenancies.id})::int`,
      capacity: rooms.sharingType,
    })
    .from(rooms)
    .innerJoin(properties, eq(properties.id, rooms.propertyId))
    .leftJoin(beds, eq(beds.roomId, rooms.id))
    .leftJoin(
      tenancies,
      and(eq(tenancies.bedId, beds.id), eq(tenancies.status, "active")),
    )
    .where(and(eq(rooms.orgId, ctx.orgId), ilike(rooms.name, like)))
    .groupBy(rooms.id, properties.name)
    .limit(6);

  return NextResponse.json({
    tenants: tenantRows,
    rooms: roomRows,
  });
}
