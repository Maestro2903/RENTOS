import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { charges, tenancies } from "@/server/db/schema";
import { getTenancyBalance } from "@/server/services/ledger";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import {
  computeSettlement,
  type Settlement,
} from "@/server/services/rent-engine/settlement";

/** Latest rent charge (the "current period") for pro-rata calc. */
async function currentRentCharge(tenancyId: string) {
  const rows = await getOpenChargesForTenancy(tenancyId);
  const rentRows = rows.filter((c) => c.chargeType === "rent");
  // fall back to the newest rent charge even if paid (for surplus refund)
  if (rentRows.length > 0) {
    const newest = rentRows.reduce((a, b) => (a.dueDate > b.dueDate ? a : b));
    return newest;
  }
  const [paidRent] = await db
    .select({
      chargeId: charges.id,
      periodStart: charges.periodStart,
      periodEnd: charges.periodEnd,
      amountPaise: charges.amountPaise,
    })
    .from(charges)
    .where(
      and(
        eq(charges.tenancyId, tenancyId),
        eq(charges.chargeType, "rent"),
        isNull(charges.voidedAt),
      ),
    )
    .orderBy(desc(charges.dueDate))
    .limit(1);
  if (!paidRent?.periodStart || !paidRent.periodEnd) return null;
  return {
    chargeId: paidRent.chargeId,
    chargeType: "rent",
    description: "Rent",
    dueDate: paidRent.periodStart,
    periodStart: paidRent.periodStart,
    periodEnd: paidRent.periodEnd,
    amountPaise: paidRent.amountPaise,
    settledPaise: paidRent.amountPaise,
    outstandingPaise: 0,
  };
}

export async function previewSettlement(
  tenancyId: string,
  leaveDate: string,
): Promise<Settlement> {
  const balance = await getTenancyBalance(tenancyId);
  const rent = await currentRentCharge(tenancyId);

  return computeSettlement({
    leaveDate,
    totalOutstandingPaise: balance.outstandingPaise,
    depositHeldPaise: balance.depositHeldPaise,
    currentRentCharge:
      rent && rent.periodStart && rent.periodEnd
        ? {
            chargeId: rent.chargeId,
            periodStart: rent.periodStart,
            periodEnd: rent.periodEnd,
            amountPaise: rent.amountPaise,
            outstandingPaise: rent.outstandingPaise,
          }
        : null,
  });
}

export type MoveOutTenancy = {
  id: string;
  orgId: string;
  tenantId: string;
  status: string;
  noticeDate: string | null;
  expectedLeaveDate: string | null;
};

export async function getTenancyForMoveOut(
  orgId: string,
  tenancyId: string,
): Promise<MoveOutTenancy | null> {
  const [tc] = await db
    .select({
      id: tenancies.id,
      orgId: tenancies.orgId,
      tenantId: tenancies.tenantId,
      status: tenancies.status,
      noticeDate: tenancies.noticeDate,
      expectedLeaveDate: tenancies.expectedLeaveDate,
    })
    .from(tenancies)
    .where(and(eq(tenancies.id, tenancyId), eq(tenancies.orgId, orgId)));
  return tc ?? null;
}
