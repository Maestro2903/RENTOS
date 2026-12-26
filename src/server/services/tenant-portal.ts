import { desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { properties, tenancies } from "@/server/db/schema";
import { getTenancyBalance } from "@/server/services/ledger";
import { getOpenChargesForTenancy, type OpenChargeRow } from "@/server/services/dues";
import { getPassbook, type PassbookEntry } from "@/server/services/tenants";

export type TenantHome = {
  tenantName: string;
  propertyName: string;
  roomBed: string;
  rentPaise: number;
  balance: { outstandingPaise: number; advancePaise: number; depositHeldPaise: number };
  openCharges: OpenChargeRow[];
  passbook: PassbookEntry[];
  tenancyStatus: string;
  tenancyId: string;
  noticeDate: string | null;
  expectedLeaveDate: string | null;
};

export async function getTenantHome(
  orgId: string,
  tenantId: string,
): Promise<TenantHome | null> {
  const [tc] = await db
    .select({
      id: tenancies.id,
      status: tenancies.status,
      rentPaise: tenancies.rentPaise,
      noticeDate: tenancies.noticeDate,
      expectedLeaveDate: tenancies.expectedLeaveDate,
      propertyName: properties.name,
    })
    .from(tenancies)
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .where(eq(tenancies.tenantId, tenantId))
    .orderBy(desc(tenancies.createdAt))
    .limit(1);
  if (!tc) return null;

  const [balance, openCharges, passbook] = await Promise.all([
    getTenancyBalance(tc.id),
    getOpenChargesForTenancy(tc.id),
    getPassbook(tc.id),
  ]);

  // room/bed label
  const { beds, rooms } = await import("@/server/db/schema");
  const [loc] = await db
    .select({ roomName: rooms.name, bedLabel: beds.label })
    .from(tenancies)
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .where(eq(tenancies.id, tc.id));

  return {
    tenantName: "",
    propertyName: tc.propertyName,
    roomBed: loc ? `Room ${loc.roomName} · Bed ${loc.bedLabel}` : "",
    rentPaise: tc.rentPaise,
    balance,
    openCharges,
    passbook,
    tenancyStatus: tc.status,
    tenancyId: tc.id,
    noticeDate: tc.noticeDate,
    expectedLeaveDate: tc.expectedLeaveDate,
  };
}
