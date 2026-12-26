import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { bedStatusView } from "@/server/db/views";
import {
  beds,
  floors,
  properties,
  propertySettings,
  rooms,
  type BedStatus,
} from "@/server/db/schema";

export async function listProperties(orgId: string) {
  return db
    .select({
      id: properties.id,
      name: properties.name,
      propertyType: properties.propertyType,
      city: properties.city,
    })
    .from(properties)
    .where(and(eq(properties.orgId, orgId), eq(properties.isActive, true)))
    .orderBy(asc(properties.createdAt));
}

export type BedWithStatus = {
  id: string;
  label: string;
  monthlyRentPaise: number | null;
  isDisabled: boolean;
  status: BedStatus;
  activeTenancyId: string | null;
  activeTenantId: string | null;
};

export type RoomNode = {
  id: string;
  name: string;
  sharingType: number;
  hasAc: boolean;
  monthlyRentPaise: number;
  depositPaise: number;
  beds: BedWithStatus[];
};

export type FloorNode = {
  id: string;
  name: string;
  sortOrder: number;
  rooms: RoomNode[];
};

export async function getInventoryTree(
  orgId: string,
  propertyId: string,
): Promise<FloorNode[]> {
  const rows = await db
    .select({
      floorId: floors.id,
      floorName: floors.name,
      floorSort: floors.sortOrder,
      roomId: rooms.id,
      roomName: rooms.name,
      sharingType: rooms.sharingType,
      hasAc: rooms.hasAc,
      roomRent: rooms.monthlyRentPaise,
      roomDeposit: rooms.depositPaise,
      bedId: beds.id,
      bedLabel: beds.label,
      bedRent: beds.monthlyRentPaise,
      bedDisabled: beds.isDisabled,
      bedStatus: bedStatusView.status,
      activeTenancyId: bedStatusView.activeTenancyId,
      activeTenantId: bedStatusView.activeTenantId,
    })
    .from(floors)
    .leftJoin(rooms, eq(rooms.floorId, floors.id))
    .leftJoin(beds, eq(beds.roomId, rooms.id))
    .leftJoin(bedStatusView, eq(bedStatusView.bedId, beds.id))
    .where(and(eq(floors.orgId, orgId), eq(floors.propertyId, propertyId)))
    .orderBy(asc(floors.sortOrder), asc(rooms.name), asc(beds.label));

  const floorMap = new Map<string, FloorNode>();
  for (const r of rows) {
    let floor = floorMap.get(r.floorId);
    if (!floor) {
      floor = {
        id: r.floorId,
        name: r.floorName,
        sortOrder: r.floorSort,
        rooms: [],
      };
      floorMap.set(r.floorId, floor);
    }
    if (!r.roomId) continue;
    let room = floor.rooms.find((rm) => rm.id === r.roomId);
    if (!room) {
      room = {
        id: r.roomId,
        name: r.roomName!,
        sharingType: r.sharingType!,
        hasAc: r.hasAc!,
        monthlyRentPaise: r.roomRent!,
        depositPaise: r.roomDeposit!,
        beds: [],
      };
      floor.rooms.push(room);
    }
    if (!r.bedId) continue;
    room.beds.push({
      id: r.bedId,
      label: r.bedLabel!,
      monthlyRentPaise: r.bedRent,
      isDisabled: r.bedDisabled!,
      status: r.bedStatus ?? "vacant",
      activeTenancyId: r.activeTenancyId,
      activeTenantId: r.activeTenantId,
    });
  }
  return [...floorMap.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

export type OccupancySummary = {
  total: number;
  occupied: number;
  vacant: number;
  booked: number;
  underNotice: number;
  underNoticeWithBooking: number;
  disabled: number;
  /** occupied + under notice, as % of non-disabled beds */
  occupancyRate: number | null;
};

export async function getOccupancySummary(
  orgId: string,
  propertyId?: string,
): Promise<OccupancySummary> {
  const rows = await db
    .select({
      status: bedStatusView.status,
      count: sql<number>`count(*)::int`,
    })
    .from(bedStatusView)
    .where(
      and(
        eq(bedStatusView.orgId, orgId),
        propertyId ? eq(bedStatusView.propertyId, propertyId) : undefined,
      ),
    )
    .groupBy(bedStatusView.status);

  const get = (s: BedStatus) => rows.find((r) => r.status === s)?.count ?? 0;
  const summary: OccupancySummary = {
    occupied: get("occupied"),
    vacant: get("vacant"),
    booked: get("booked"),
    underNotice: get("under_notice"),
    underNoticeWithBooking: get("under_notice_with_booking"),
    disabled: get("disabled"),
    total: rows.reduce((a, r) => a + r.count, 0),
    occupancyRate: null,
  };
  const rentable = summary.total - summary.disabled;
  if (rentable > 0) {
    summary.occupancyRate = Math.round(
      ((summary.occupied + summary.underNotice + summary.underNoticeWithBooking) /
        rentable) *
        100,
    );
  }
  return summary;
}

export async function getPropertySettings(orgId: string, propertyId: string) {
  const [settings] = await db
    .select()
    .from(propertySettings)
    .where(
      and(
        eq(propertySettings.orgId, orgId),
        eq(propertySettings.propertyId, propertyId),
      ),
    )
    .limit(1);
  return settings ?? null;
}
