import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import {
  charges,
  ledgerTransactions,
  chargeAllocations,
  propertySettings,
  tenancies,
} from "@/server/db/schema";
import { postCharge } from "@/server/services/ledger";
import {
  addDays,
  daysBetweenInclusive,
  todayIST,
} from "@/lib/dates";
import {
  firstRentPeriod,
  isPeriodDue,
  nextRentPeriod,
  type RentCycleType,
} from "./cycles";

export type PostRentResult = {
  tenanciesProcessed: number;
  rentChargesPosted: number;
  lateFinesPosted: number;
};

/**
 * Post any due rent for one tenancy, catching up across multiple missed
 * periods. Idempotent: each period has a deterministic sourceKey, so a
 * re-run inserts nothing new. Returns count of new rent charges.
 */
export async function postDueRentForTenancy(
  tenancy: {
    id: string;
    orgId: string;
    tenantId: string;
    propertyId: string;
    rentPaise: number;
    rentCycleType: RentCycleType;
    doj: string;
  },
  asOf: string,
): Promise<number> {
  if (tenancy.rentPaise <= 0) return 0;

  // Find the latest posted rent period for this tenancy.
  const [last] = await db
    .select({ periodEnd: charges.periodEnd })
    .from(charges)
    .where(
      and(
        eq(charges.tenancyId, tenancy.id),
        eq(charges.chargeType, "rent"),
        isNull(charges.voidedAt),
      ),
    )
    .orderBy(desc(charges.periodEnd))
    .limit(1);

  let posted = 0;
  let lastEnd = last?.periodEnd ?? null;

  // If no rent yet, start from the first period at DOJ.
  if (!lastEnd) {
    const first = firstRentPeriod(
      tenancy.doj,
      tenancy.rentCycleType,
      tenancy.rentPaise,
    );
    if (isPeriodDue(first.periodStart, asOf)) {
      const id = await postCharge({
        orgId: tenancy.orgId,
        tenancyId: tenancy.id,
        tenantId: tenancy.tenantId,
        propertyId: tenancy.propertyId,
        chargeType: "rent",
        description: first.prorated ? "Rent (pro-rated)" : "Rent",
        amountPaise: first.amountPaise,
        dueDate: first.periodStart,
        periodStart: first.periodStart,
        periodEnd: first.periodEnd,
        source: "rent_engine",
        sourceKey: first.sourceKey,
      });
      if (id) posted++;
      lastEnd = first.periodEnd;
    } else {
      return 0;
    }
  }

  // Roll forward while the next period has started.
  // Cap iterations to avoid runaway on bad data.
  for (let guard = 0; guard < 36 && lastEnd; guard++) {
    const next = nextRentPeriod(
      lastEnd,
      tenancy.rentCycleType,
      tenancy.rentPaise,
      tenancy.doj,
    );
    if (!isPeriodDue(next.periodStart, asOf)) break;
    const id = await postCharge({
      orgId: tenancy.orgId,
      tenancyId: tenancy.id,
      tenantId: tenancy.tenantId,
      propertyId: tenancy.propertyId,
      chargeType: "rent",
      description: "Rent",
      amountPaise: next.amountPaise,
      dueDate: next.periodStart,
      periodStart: next.periodStart,
      periodEnd: next.periodEnd,
      source: "rent_engine",
      sourceKey: next.sourceKey,
    });
    if (id) posted++;
    lastEnd = next.periodEnd;
  }

  return posted;
}

/** Post due rent for every active tenancy in an org (or one property). */
export async function postDueRent(
  orgId: string,
  opts: { propertyId?: string; asOf?: string } = {},
): Promise<{ tenanciesProcessed: number; rentChargesPosted: number }> {
  const asOf = opts.asOf ?? todayIST();
  const active = await db
    .select({
      id: tenancies.id,
      orgId: tenancies.orgId,
      tenantId: tenancies.tenantId,
      propertyId: tenancies.propertyId,
      rentPaise: tenancies.rentPaise,
      rentCycleType: tenancies.rentCycleType,
      doj: tenancies.doj,
    })
    .from(tenancies)
    .where(
      and(
        eq(tenancies.orgId, orgId),
        eq(tenancies.status, "active"),
        opts.propertyId ? eq(tenancies.propertyId, opts.propertyId) : undefined,
      ),
    );

  let rentChargesPosted = 0;
  for (const t of active) {
    rentChargesPosted += await postDueRentForTenancy(
      {
        ...t,
        rentCycleType:
          t.rentCycleType === "doj_anniversary"
            ? "doj_anniversary"
            : "month_start",
      },
      asOf,
    );
  }
  return { tenanciesProcessed: active.length, rentChargesPosted };
}

/**
 * Post daily late fines for overdue charges. For each open charge past
 * (dueDate + grace) whose tenancy has fines enabled, one fine charge per
 * elapsed overdue day, each with a deterministic sourceKey → idempotent.
 */
export async function postLateFines(
  orgId: string,
  opts: { propertyId?: string; asOf?: string } = {},
): Promise<number> {
  const asOf = opts.asOf ?? todayIST();

  // Candidate open charges (rent + utilities + maintenance) with balances.
  const rows = await db
    .select({
      chargeId: charges.id,
      tenancyId: charges.tenancyId,
      tenantId: charges.tenantId,
      propertyId: charges.propertyId,
      dueDate: charges.dueDate,
      amountPaise: charges.amountPaise,
      settled: sql<number>`coalesce(sum(
        case when ${ledgerTransactions.voidedAt} is null
             then ${chargeAllocations.amountPaise} else 0 end),0)::bigint`,
      lateFineEnabled: tenancies.lateFineEnabled,
      tenancyStatus: tenancies.status,
      gracePeriodDays: propertySettings.gracePeriodDays,
      finePerDay: propertySettings.lateFinePaisePerDay,
      finesOn: propertySettings.lateFineEnabled,
    })
    .from(charges)
    .innerJoin(tenancies, eq(tenancies.id, charges.tenancyId))
    .innerJoin(
      propertySettings,
      eq(propertySettings.propertyId, charges.propertyId),
    )
    .leftJoin(chargeAllocations, eq(chargeAllocations.chargeId, charges.id))
    .leftJoin(
      ledgerTransactions,
      eq(ledgerTransactions.id, chargeAllocations.txnId),
    )
    .where(
      and(
        eq(charges.orgId, orgId),
        isNull(charges.voidedAt),
        inArray(charges.chargeType, [
          "rent",
          "utility_electricity",
          "utility_water",
          "maintenance",
        ]),
        opts.propertyId ? eq(charges.propertyId, opts.propertyId) : undefined,
      ),
    )
    .groupBy(
      charges.id,
      tenancies.lateFineEnabled,
      tenancies.status,
      propertySettings.gracePeriodDays,
      propertySettings.lateFinePaisePerDay,
      propertySettings.lateFineEnabled,
    );

  let posted = 0;
  for (const r of rows) {
    if (!r.finesOn || !r.lateFineEnabled || r.finePerDay <= 0) continue;
    if (r.tenancyStatus !== "active") continue;
    const outstanding = r.amountPaise - Number(r.settled);
    if (outstanding <= 0) continue;

    const graceEnd = addDays(r.dueDate, r.gracePeriodDays);
    // Overdue days = days elapsed after grace, capped at asOf.
    if (isPeriodDue(asOf, graceEnd)) continue; // still within grace
    const overdueDays = daysBetweenInclusive(addDays(graceEnd, 1), asOf);
    if (overdueDays <= 0) continue;

    // Post one fine per overdue day (idempotent per (charge,date)).
    for (let d = 1; d <= overdueDays; d++) {
      const fineDate = addDays(graceEnd, d);
      const id = await postCharge({
        orgId,
        tenancyId: r.tenancyId,
        tenantId: r.tenantId,
        propertyId: r.propertyId,
        chargeType: "late_fine",
        description: "Automatic late fine",
        amountPaise: r.finePerDay,
        dueDate: fineDate,
        source: "late_fine_engine",
        sourceKey: `fine:${r.chargeId}:${fineDate}`,
      });
      if (id) posted++;
    }
  }
  return posted;
}

/** Run both engines for an org — used by the cron endpoint and the button. */
export async function runRentEngine(
  orgId: string,
  opts: { propertyId?: string; asOf?: string } = {},
): Promise<PostRentResult> {
  const rent = await postDueRent(orgId, opts);
  const lateFinesPosted = await postLateFines(orgId, opts);
  return {
    tenanciesProcessed: rent.tenanciesProcessed,
    rentChargesPosted: rent.rentChargesPosted,
    lateFinesPosted,
  };
}
