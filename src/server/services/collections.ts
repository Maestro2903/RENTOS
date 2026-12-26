import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  charges,
  chargeAllocations,
  ledgerTransactions,
  properties,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";

export type DueTenant = {
  tenantId: string;
  tenancyId: string;
  name: string;
  phone: string;
  roomName: string;
  bedLabel: string;
  propertyName: string;
  outstandingPaise: number;
  oldestDueDate: string;
  breakdown: { chargeType: string; paise: number }[];
};

/** Tenants with outstanding dues, grouped, for the Dues screen. */
export async function listDues(
  orgId: string,
  opts: { propertyId?: string } = {},
): Promise<DueTenant[]> {
  const rows = await db
    .select({
      tenantId: tenants.id,
      tenancyId: tenancies.id,
      name: tenants.name,
      phone: tenants.phone,
      roomName: rooms.name,
      bedLabel: beds.label,
      propertyName: properties.name,
      chargeType: charges.chargeType,
      dueDate: charges.dueDate,
      amountPaise: charges.amountPaise,
      settled: sql<number>`coalesce(sum(
        case when ${ledgerTransactions.voidedAt} is null
             then ${chargeAllocations.amountPaise} else 0 end),0)::bigint`,
    })
    .from(charges)
    .innerJoin(tenancies, eq(tenancies.id, charges.tenancyId))
    .innerJoin(tenants, eq(tenants.id, charges.tenantId))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, charges.propertyId))
    .leftJoin(chargeAllocations, eq(chargeAllocations.chargeId, charges.id))
    .leftJoin(
      ledgerTransactions,
      eq(ledgerTransactions.id, chargeAllocations.txnId),
    )
    .where(
      and(
        eq(charges.orgId, orgId),
        isNull(charges.voidedAt),
        inArray(tenancies.status, ["active", "booking"]),
        opts.propertyId ? eq(charges.propertyId, opts.propertyId) : undefined,
      ),
    )
    .groupBy(
      tenants.id,
      tenancies.id,
      rooms.name,
      beds.label,
      properties.name,
      charges.id,
    );

  const byTenancy = new Map<string, DueTenant>();
  for (const r of rows) {
    const outstanding = r.amountPaise - Number(r.settled);
    if (outstanding <= 0) continue;
    let d = byTenancy.get(r.tenancyId);
    if (!d) {
      d = {
        tenantId: r.tenantId,
        tenancyId: r.tenancyId,
        name: r.name,
        phone: r.phone,
        roomName: r.roomName,
        bedLabel: r.bedLabel,
        propertyName: r.propertyName,
        outstandingPaise: 0,
        oldestDueDate: r.dueDate,
        breakdown: [],
      };
      byTenancy.set(r.tenancyId, d);
    }
    d.outstandingPaise += outstanding;
    if (r.dueDate < d.oldestDueDate) d.oldestDueDate = r.dueDate;
    const b = d.breakdown.find((x) => x.chargeType === r.chargeType);
    if (b) b.paise += outstanding;
    else d.breakdown.push({ chargeType: r.chargeType, paise: outstanding });
  }

  return [...byTenancy.values()].sort((a, b) =>
    a.oldestDueDate < b.oldestDueDate ? -1 : 1,
  );
}

export type CollectionRow = {
  txnId: string;
  tenantId: string;
  tenantName: string;
  roomName: string;
  propertyName: string;
  amountPaise: number;
  paymentMode: string | null;
  receivedAt: string;
  voided: boolean;
  referenceNote: string | null;
};

export async function listCollections(
  orgId: string,
  opts: { propertyId?: string; from?: string; to?: string } = {},
): Promise<CollectionRow[]> {
  const rows = await db
    .select({
      txnId: ledgerTransactions.id,
      tenantId: ledgerTransactions.tenantId,
      tenantName: tenants.name,
      roomName: rooms.name,
      propertyName: properties.name,
      amountPaise: ledgerTransactions.amountPaise,
      paymentMode: ledgerTransactions.paymentMode,
      receivedAt: ledgerTransactions.receivedAt,
      voidedAt: ledgerTransactions.voidedAt,
      referenceNote: ledgerTransactions.referenceNote,
    })
    .from(ledgerTransactions)
    .innerJoin(tenants, eq(tenants.id, ledgerTransactions.tenantId))
    .innerJoin(tenancies, eq(tenancies.id, ledgerTransactions.tenancyId))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .where(
      and(
        eq(ledgerTransactions.orgId, orgId),
        eq(ledgerTransactions.txnType, "payment"),
        opts.propertyId
          ? eq(tenancies.propertyId, opts.propertyId)
          : undefined,
        opts.from
          ? gte(ledgerTransactions.receivedAt, new Date(opts.from))
          : undefined,
        opts.to
          ? lte(ledgerTransactions.receivedAt, new Date(`${opts.to}T23:59:59`))
          : undefined,
      ),
    )
    .orderBy(desc(ledgerTransactions.receivedAt));

  return rows.map((r) => ({
    txnId: r.txnId,
    tenantId: r.tenantId,
    tenantName: r.tenantName,
    roomName: r.roomName,
    propertyName: r.propertyName,
    amountPaise: r.amountPaise,
    paymentMode: r.paymentMode,
    receivedAt:
      r.receivedAt instanceof Date
        ? r.receivedAt.toISOString()
        : String(r.receivedAt),
    voided: r.voidedAt != null,
    referenceNote: r.referenceNote,
  }));
}

export type MoneySummary = {
  collectedThisMonthPaise: number;
  totalOutstandingPaise: number;
};

export async function getMoneySummary(
  orgId: string,
  opts: { propertyId?: string; monthStartISO: string },
): Promise<MoneySummary> {
  const dues = await listDues(orgId, opts);
  const totalOutstandingPaise = dues.reduce(
    (s, d) => s + d.outstandingPaise,
    0,
  );

  const [collected] = await db
    .select({
      total: sql<number>`coalesce(sum(${ledgerTransactions.amountPaise}),0)::bigint`,
    })
    .from(ledgerTransactions)
    .innerJoin(tenancies, eq(tenancies.id, ledgerTransactions.tenancyId))
    .where(
      and(
        eq(ledgerTransactions.orgId, orgId),
        eq(ledgerTransactions.txnType, "payment"),
        isNull(ledgerTransactions.voidedAt),
        gte(ledgerTransactions.receivedAt, new Date(opts.monthStartISO)),
        opts.propertyId
          ? eq(tenancies.propertyId, opts.propertyId)
          : undefined,
      ),
    );

  return {
    collectedThisMonthPaise: Number(collected?.total ?? 0),
    totalOutstandingPaise,
  };
}
