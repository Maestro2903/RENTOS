import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  meters,
  meterReadings,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import { postCharge } from "@/server/services/ledger";
import { computeMeterBill } from "./compute";

export type MeterRow = {
  id: string;
  name: string;
  scope: string;
  utilityType: string;
  billingMethod: string;
  costPerUnitPaise: number;
  flatAmountPaise: number;
  lastReading: number;
  roomName: string | null;
  tenantName: string | null;
};

export async function listMeters(
  orgId: string,
  propertyId: string,
): Promise<MeterRow[]> {
  const rows = await db
    .select({
      id: meters.id,
      name: meters.name,
      scope: meters.scope,
      utilityType: meters.utilityType,
      billingMethod: meters.billingMethod,
      costPerUnitPaise: meters.costPerUnitPaise,
      flatAmountPaise: meters.flatAmountPaise,
      lastReading: meters.lastReading,
      roomName: rooms.name,
      tenantName: tenants.name,
    })
    .from(meters)
    .leftJoin(rooms, eq(rooms.id, meters.roomId))
    .leftJoin(tenancies, eq(tenancies.id, meters.tenancyId))
    .leftJoin(tenants, eq(tenants.id, tenancies.tenantId))
    .where(and(eq(meters.orgId, orgId), eq(meters.propertyId, propertyId)))
    .orderBy(desc(meters.createdAt));
  return rows;
}

/** Active tenancies that a meter's bill should be split across. */
async function meterOccupants(meter: {
  scope: string;
  propertyId: string;
  roomId: string | null;
  tenancyId: string | null;
}): Promise<{ tenancyId: string; tenantId: string }[]> {
  if (meter.scope === "tenant" && meter.tenancyId) {
    const [tc] = await db
      .select({ tenancyId: tenancies.id, tenantId: tenancies.tenantId })
      .from(tenancies)
      .where(eq(tenancies.id, meter.tenancyId));
    return tc ? [tc] : [];
  }
  if (meter.scope === "room" && meter.roomId) {
    return db
      .select({ tenancyId: tenancies.id, tenantId: tenancies.tenantId })
      .from(tenancies)
      .innerJoin(beds, eq(beds.id, tenancies.bedId))
      .where(and(eq(beds.roomId, meter.roomId), eq(tenancies.status, "active")));
  }
  // property scope
  return db
    .select({ tenancyId: tenancies.id, tenantId: tenancies.tenantId })
    .from(tenancies)
    .where(
      and(
        eq(tenancies.propertyId, meter.propertyId),
        eq(tenancies.status, "active"),
      ),
    );
}

export type RecordReadingResult = {
  unitsConsumed: number;
  totalPaise: number;
  occupants: number;
};

/**
 * Record a meter reading: compute the bill, split it across the meter's
 * occupants, and post a utility charge to each. Updates the meter's
 * lastReading. All in one transaction.
 */
export async function recordMeterReading(input: {
  orgId: string;
  meterId: string;
  currentReading: number;
  readingDate: string;
  dueDate: string;
  membershipId?: string;
}): Promise<RecordReadingResult> {
  const [meter] = await db
    .select()
    .from(meters)
    .where(and(eq(meters.id, input.meterId), eq(meters.orgId, input.orgId)));
  if (!meter) throw new Error("Meter not found");

  // Guard against baseline corruption: a unit reading below the last one
  // would post no charge yet silently move the baseline, over-billing the
  // next reading. Reject it and let the owner correct the value.
  if (
    meter.billingMethod === "unit" &&
    input.currentReading < meter.lastReading
  ) {
    throw new Error(
      `Reading (${input.currentReading}) can't be below the last reading (${meter.lastReading})`,
    );
  }

  const occupants = await meterOccupants(meter);

  // No one to bill → don't advance the baseline or write a phantom reading.
  if (occupants.length === 0) {
    throw new Error("No active occupants to bill for this meter");
  }

  const bill = computeMeterBill({
    billingMethod: meter.billingMethod as "unit" | "flat",
    previousReading: meter.lastReading,
    currentReading: input.currentReading,
    costPerUnitPaise: meter.costPerUnitPaise,
    flatAmountPaise: meter.flatAmountPaise,
    occupantCount: occupants.length,
  });

  const chargeType =
    meter.utilityType === "water" ? "utility_water" : "utility_electricity";
  const desc =
    meter.billingMethod === "unit"
      ? `${meter.name} — ${bill.unitsConsumed} units`
      : `${meter.name}`;

  await db.transaction(async (tx) => {
    const chargeIds: string[] = [];
    if (bill.totalPaise > 0 && occupants.length > 0) {
      for (let i = 0; i < occupants.length; i++) {
        const share = bill.shares[i];
        if (!share || share <= 0) continue;
        const id = await postCharge(
          {
            orgId: input.orgId,
            tenancyId: occupants[i].tenancyId,
            tenantId: occupants[i].tenantId,
            propertyId: meter.propertyId,
            chargeType,
            description: desc,
            amountPaise: share,
            dueDate: input.dueDate,
            source: "utility",
            // Include the reading value so a genuine second reading on the
            // same day still bills, while an exact double-click (same
            // reading) is idempotently deduped.
            sourceKey: `meter:${input.meterId}:${input.readingDate}:${input.currentReading}`,
            createdByMembershipId: input.membershipId,
          },
          tx,
        );
        if (id) chargeIds.push(id);
      }
    }

    await tx.insert(meterReadings).values({
      orgId: input.orgId,
      meterId: input.meterId,
      previousReading: meter.lastReading,
      currentReading: input.currentReading,
      unitsConsumed: bill.unitsConsumed,
      amountPaise: bill.totalPaise,
      readingDate: input.readingDate,
      dueDate: input.dueDate,
      splitCount: occupants.length,
      chargeIds,
      createdByMembershipId: input.membershipId,
    });

    if (meter.billingMethod === "unit") {
      await tx
        .update(meters)
        .set({ lastReading: input.currentReading, updatedAt: new Date() })
        .where(eq(meters.id, input.meterId));
    }
  });

  return {
    unitsConsumed: bill.unitsConsumed,
    totalPaise: bill.totalPaise,
    occupants: occupants.length,
  };
}

export async function listMeterReadings(orgId: string, meterId: string) {
  return db
    .select()
    .from(meterReadings)
    .where(
      and(eq(meterReadings.orgId, orgId), eq(meterReadings.meterId, meterId)),
    )
    .orderBy(desc(meterReadings.createdAt))
    .limit(12);
}

/** Rooms that can host a meter (for the add-meter picker). */
export async function listRoomsForMeter(orgId: string, propertyId: string) {
  return db
    .select({ id: rooms.id, name: rooms.name })
    .from(rooms)
    .where(and(eq(rooms.orgId, orgId), eq(rooms.propertyId, propertyId)))
    .orderBy(rooms.name);
}
