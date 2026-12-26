import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { chargeAllocations, charges, ledgerTransactions } from "@/server/db/schema";

export type OpenChargeRow = {
  chargeId: string;
  chargeType: string;
  description: string;
  dueDate: string;
  periodStart: string | null;
  periodEnd: string | null;
  amountPaise: number;
  settledPaise: number;
  outstandingPaise: number;
};

/** Open (non-voided, not-fully-settled) charges for a tenancy, oldest first. */
export async function getOpenChargesForTenancy(
  tenancyId: string,
): Promise<OpenChargeRow[]> {
  const rows = await db
    .select({
      chargeId: charges.id,
      chargeType: charges.chargeType,
      description: charges.description,
      dueDate: charges.dueDate,
      periodStart: charges.periodStart,
      periodEnd: charges.periodEnd,
      amountPaise: charges.amountPaise,
      settled: sql<number>`coalesce(sum(
        case when ${ledgerTransactions.voidedAt} is null
             then ${chargeAllocations.amountPaise} else 0 end
      ),0)::bigint`,
    })
    .from(charges)
    .leftJoin(chargeAllocations, eq(chargeAllocations.chargeId, charges.id))
    .leftJoin(
      ledgerTransactions,
      eq(ledgerTransactions.id, chargeAllocations.txnId),
    )
    .where(and(eq(charges.tenancyId, tenancyId), isNull(charges.voidedAt)))
    .groupBy(charges.id)
    .orderBy(charges.dueDate, charges.createdAt);

  return rows
    .map((r) => ({
      chargeId: r.chargeId,
      chargeType: r.chargeType,
      description: r.description,
      dueDate: r.dueDate,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      amountPaise: r.amountPaise,
      settledPaise: Number(r.settled),
      outstandingPaise: r.amountPaise - Number(r.settled),
    }))
    .filter((c) => c.outstandingPaise > 0);
}
