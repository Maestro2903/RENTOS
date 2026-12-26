import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type Db } from "@/server/db";
import {
  chargeAllocations,
  charges,
  ledgerTransactions,
} from "@/server/db/schema";
import { paise, type Paise } from "@/lib/money";
import { allocateFull, allocatePayment, type OpenCharge } from "./allocate";

type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Advisory lock over a tenancy so concurrent ledger writes serialize. */
async function withTenancyLock<T>(
  tx: Tx,
  tenancyId: string,
  fn: () => Promise<T>,
): Promise<T> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${tenancyId})::bigint)`,
  );
  return fn();
}

export type TenancyBalance = {
  outstandingPaise: number;
  advancePaise: number;
  depositHeldPaise: number;
};

/** All balances are derived from raw rows — never stored. */
export async function getTenancyBalance(
  tenancyId: string,
  runner: Tx = db,
): Promise<TenancyBalance> {
  const [row] = await runner.execute<{
    outstanding: string;
    advance: string;
    deposit_held: string;
  }>(sql`
    with live_charges as (
      select c.id, c.charge_type, c.amount_paise
      from charges c
      where c.tenancy_id = ${tenancyId} and c.voided_at is null
    ),
    live_txns as (
      select t.id, t.txn_type, t.amount_paise
      from ledger_transactions t
      where t.tenancy_id = ${tenancyId} and t.voided_at is null
    ),
    live_allocs as (
      select a.charge_id, a.txn_id, a.amount_paise
      from charge_allocations a
      join live_txns t on t.id = a.txn_id
      join live_charges c on c.id = a.charge_id
    ),
    charge_settled as (
      select c.id, c.charge_type, c.amount_paise,
             coalesce((select sum(la.amount_paise) from live_allocs la where la.charge_id = c.id), 0) as settled
      from live_charges c
    ),
    txn_allocated as (
      select t.id, t.txn_type, t.amount_paise,
             coalesce((select sum(la.amount_paise) from live_allocs la where la.txn_id = t.id), 0) as allocated
      from live_txns t
    )
    select
      coalesce((select sum(amount_paise - settled) from charge_settled), 0)::text as outstanding,
      coalesce((select sum(amount_paise - allocated) from txn_allocated where txn_type = 'payment'), 0)::text as advance,
      (
        coalesce((select sum(la.amount_paise) from live_allocs la
                  join charge_settled cs on cs.id = la.charge_id
                  where cs.charge_type = 'security_deposit'), 0)
        - coalesce((select sum(amount_paise) from live_txns where txn_type = 'deposit_adjustment'), 0)
        - coalesce((select sum(amount_paise) from live_txns where txn_type = 'refund'), 0)
      )::text as deposit_held
  `);

  return {
    outstandingPaise: Number(row?.outstanding ?? 0),
    advancePaise: Number(row?.advance ?? 0),
    depositHeldPaise: Number(row?.deposit_held ?? 0),
  };
}

async function loadOpenCharges(
  tenancyId: string,
  runner: Tx,
  onlyChargeIds?: string[],
): Promise<OpenCharge[]> {
  const rows = await runner
    .select({
      chargeId: charges.id,
      chargeType: charges.chargeType,
      dueDate: charges.dueDate,
      createdAt: charges.createdAt,
      amountPaise: charges.amountPaise,
      settled: sql<number>`coalesce(sum(
        case when ${ledgerTransactions.voidedAt} is null
             then ${chargeAllocations.amountPaise} else 0 end
      ), 0)::bigint`,
    })
    .from(charges)
    .leftJoin(chargeAllocations, eq(chargeAllocations.chargeId, charges.id))
    .leftJoin(
      ledgerTransactions,
      eq(ledgerTransactions.id, chargeAllocations.txnId),
    )
    .where(and(eq(charges.tenancyId, tenancyId), isNull(charges.voidedAt)))
    .groupBy(charges.id);

  return rows
    .filter((r) => !onlyChargeIds || onlyChargeIds.includes(r.chargeId))
    .map((r) => ({
      chargeId: r.chargeId,
      chargeType: r.chargeType,
      dueDate: r.dueDate,
      createdAt:
        r.createdAt instanceof Date
          ? r.createdAt.toISOString()
          : String(r.createdAt),
      outstandingPaise: r.amountPaise - Number(r.settled),
    }))
    .filter((c) => c.outstandingPaise > 0);
}

export type CreateChargeInput = {
  orgId: string;
  tenancyId: string;
  tenantId: string;
  propertyId: string;
  chargeType:
    | "rent"
    | "security_deposit"
    | "joining_fee"
    | "late_fine"
    | "booking_token"
    | "utility_electricity"
    | "utility_water"
    | "maintenance"
    | "eviction_charge"
    | "other";
  description: string;
  amountPaise: number;
  dueDate: string;
  periodStart?: string;
  periodEnd?: string;
  source?: string;
  sourceKey?: string;
  createdByMembershipId?: string;
};

/**
 * Post a charge and immediately consume any tenant advance credit against
 * it (FIFO). Idempotent when a sourceKey is supplied: a duplicate insert
 * hits the unique (tenancy, type, source_key) index and is skipped.
 * Returns the charge id, or null if it already existed.
 */
export async function postCharge(
  input: CreateChargeInput,
  runner: Tx = db,
): Promise<string | null> {
  return withTenancyLock(runner, input.tenancyId, async () => {
    const inserted = await runner
      .insert(charges)
      .values({
        orgId: input.orgId,
        tenancyId: input.tenancyId,
        tenantId: input.tenantId,
        propertyId: input.propertyId,
        chargeType: input.chargeType,
        description: input.description,
        amountPaise: input.amountPaise,
        dueDate: input.dueDate,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        source: input.source ?? "manual",
        sourceKey: input.sourceKey,
        createdByMembershipId: input.createdByMembershipId,
      })
      .onConflictDoNothing({
        target: [charges.tenancyId, charges.chargeType, charges.sourceKey],
      })
      .returning({ id: charges.id });

    const chargeId = inserted[0]?.id;
    if (!chargeId) return null; // already existed (idempotent)

    // Consume advance credit: find payment txns with unallocated remainder.
    await consumeAdvance(
      input.tenancyId,
      input.orgId,
      input.tenantId,
      chargeId,
      runner,
    );

    return chargeId;
  });
}

async function consumeAdvance(
  tenancyId: string,
  orgId: string,
  tenantId: string,
  chargeId: string,
  runner: Tx,
): Promise<void> {
  const [charge] = await runner
    .select({ amountPaise: charges.amountPaise })
    .from(charges)
    .where(eq(charges.id, chargeId));
  const [{ settled }] = await runner
    .select({
      settled: sql<number>`coalesce(sum(${chargeAllocations.amountPaise}),0)::bigint`,
    })
    .from(chargeAllocations)
    .innerJoin(
      ledgerTransactions,
      eq(ledgerTransactions.id, chargeAllocations.txnId),
    )
    .where(
      and(
        eq(chargeAllocations.chargeId, chargeId),
        isNull(ledgerTransactions.voidedAt),
      ),
    );
  let need = charge.amountPaise - Number(settled);
  if (need <= 0) return;

  const advances = await runner
    .select({
      txnId: ledgerTransactions.id,
      amountPaise: ledgerTransactions.amountPaise,
      allocated: sql<number>`coalesce(sum(${chargeAllocations.amountPaise}),0)::bigint`,
      createdAt: ledgerTransactions.createdAt,
    })
    .from(ledgerTransactions)
    .leftJoin(
      chargeAllocations,
      eq(chargeAllocations.txnId, ledgerTransactions.id),
    )
    .where(
      and(
        eq(ledgerTransactions.tenancyId, tenancyId),
        eq(ledgerTransactions.txnType, "payment"),
        isNull(ledgerTransactions.voidedAt),
      ),
    )
    .groupBy(ledgerTransactions.id)
    .orderBy(ledgerTransactions.createdAt);

  for (const adv of advances) {
    if (need <= 0) break;
    const free = adv.amountPaise - Number(adv.allocated);
    if (free <= 0) continue;
    const take = Math.min(free, need);
    await runner.insert(chargeAllocations).values({
      orgId,
      txnId: adv.txnId,
      chargeId,
      amountPaise: take,
    });
    need -= take;
  }
}

export type RecordPaymentInput = {
  orgId: string;
  tenancyId: string;
  tenantId: string;
  amountPaise: number;
  paymentMode: "razorpay" | "cash" | "upi_manual" | "bank_transfer" | "cheque";
  receivedAt?: Date;
  collectedByMembershipId?: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  utr?: string;
  referenceNote?: string;
  /** Restrict allocation to these charges; otherwise FIFO across all dues. */
  chargeIds?: string[];
};

export type RecordPaymentResult = {
  txnId: string;
  allocatedPaise: Paise;
  advancePaise: Paise;
};

/** Record a payment (manual or gateway) and allocate it against dues. */
export async function recordPayment(
  input: RecordPaymentInput,
  runner: Tx = db,
): Promise<RecordPaymentResult> {
  return withTenancyLock(runner, input.tenancyId, async () => {
    const openCharges = await loadOpenCharges(
      input.tenancyId,
      runner,
      input.chargeIds,
    );
    const { allocations, remainderPaise } = allocatePayment(
      input.amountPaise,
      openCharges,
      input.chargeIds ? "explicit" : "auto",
    );

    const [txn] = await runner
      .insert(ledgerTransactions)
      .values({
        orgId: input.orgId,
        tenancyId: input.tenancyId,
        tenantId: input.tenantId,
        txnType: "payment",
        amountPaise: input.amountPaise,
        paymentMode: input.paymentMode,
        receivedAt: input.receivedAt ?? new Date(),
        collectedByMembershipId: input.collectedByMembershipId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpayOrderId: input.razorpayOrderId,
        utr: input.utr,
        referenceNote: input.referenceNote,
      })
      .returning({ id: ledgerTransactions.id });

    if (allocations.length > 0) {
      await runner.insert(chargeAllocations).values(
        allocations.map((a) => ({
          orgId: input.orgId,
          txnId: txn.id,
          chargeId: a.chargeId,
          amountPaise: a.amountPaise,
        })),
      );
    }

    return {
      txnId: txn.id,
      allocatedPaise: paise(input.amountPaise - remainderPaise),
      advancePaise: remainderPaise,
    };
  });
}

export type NonPaymentTxnInput = {
  orgId: string;
  tenancyId: string;
  tenantId: string;
  txnType: "discount" | "waiver" | "deposit_adjustment";
  amountPaise: number;
  chargeIds: string[];
  collectedByMembershipId?: string;
  referenceNote?: string;
};

/**
 * Record a discount / waiver / deposit adjustment. These never create
 * advance credit — the amount must be fully absorbed by the target charges.
 */
export async function recordAdjustment(
  input: NonPaymentTxnInput,
  runner: Tx = db,
): Promise<string> {
  return withTenancyLock(runner, input.tenancyId, async () => {
    const openCharges = await loadOpenCharges(
      input.tenancyId,
      runner,
      input.chargeIds,
    );
    const allocations = allocateFull(
      input.amountPaise,
      openCharges,
      "explicit",
    );

    const [txn] = await runner
      .insert(ledgerTransactions)
      .values({
        orgId: input.orgId,
        tenancyId: input.tenancyId,
        tenantId: input.tenantId,
        txnType: input.txnType,
        amountPaise: input.amountPaise,
        collectedByMembershipId: input.collectedByMembershipId,
        referenceNote: input.referenceNote,
      })
      .returning({ id: ledgerTransactions.id });

    await runner.insert(chargeAllocations).values(
      allocations.map((a) => ({
        orgId: input.orgId,
        txnId: txn.id,
        chargeId: a.chargeId,
        amountPaise: a.amountPaise,
      })),
    );
    return txn.id;
  });
}

/**
 * Record a refund to the tenant (money out). Not allocated to charges;
 * reduces the derived deposit-held balance. Used by move-out settlement.
 */
export async function recordRefund(
  input: {
    orgId: string;
    tenancyId: string;
    tenantId: string;
    amountPaise: number;
    paymentMode?: "cash" | "upi_manual" | "bank_transfer" | "cheque";
    referenceNote?: string;
    collectedByMembershipId?: string;
  },
  runner: Tx = db,
): Promise<string> {
  return withTenancyLock(runner, input.tenancyId, async () => {
    const [txn] = await runner
      .insert(ledgerTransactions)
      .values({
        orgId: input.orgId,
        tenancyId: input.tenancyId,
        tenantId: input.tenantId,
        txnType: "refund",
        amountPaise: input.amountPaise,
        paymentMode: input.paymentMode ?? "bank_transfer",
        referenceNote: input.referenceNote,
        collectedByMembershipId: input.collectedByMembershipId,
      })
      .returning({ id: ledgerTransactions.id });
    return txn.id;
  });
}

/** Void a transaction (audit-preserving "delete"). */
export async function voidTransaction(
  orgId: string,
  txnId: string,
  reason: string,
  voidedByMembershipId?: string,
  runner: Tx = db,
): Promise<void> {
  await runner
    .update(ledgerTransactions)
    .set({
      voidedAt: new Date(),
      voidReason: reason,
      voidedByMembershipId,
    })
    .where(
      and(
        eq(ledgerTransactions.id, txnId),
        eq(ledgerTransactions.orgId, orgId),
        isNull(ledgerTransactions.voidedAt),
      ),
    );
}

/** Void a charge. */
export async function voidCharge(
  orgId: string,
  chargeId: string,
  reason: string,
  runner: Tx = db,
): Promise<void> {
  await runner
    .update(charges)
    .set({ voidedAt: new Date(), voidReason: reason })
    .where(
      and(
        eq(charges.id, chargeId),
        eq(charges.orgId, orgId),
        isNull(charges.voidedAt),
      ),
    );
}

export type BalanceByTenancy = Map<string, TenancyBalance>;

/** Batch balance query for lists (dues screen, tenant list). */
export async function getBalancesForTenancies(
  tenancyIds: string[],
  runner: Tx = db,
): Promise<BalanceByTenancy> {
  const result: BalanceByTenancy = new Map();
  if (tenancyIds.length === 0) return result;

  const rows = await runner.execute<{
    tenancy_id: string;
    outstanding: string;
    advance: string;
    deposit_held: string;
  }>(sql`
    with live_charges as (
      select c.id, c.tenancy_id, c.charge_type, c.amount_paise
      from charges c
      where c.tenancy_id in ${tenancyIds} and c.voided_at is null
    ),
    live_txns as (
      select t.id, t.tenancy_id, t.txn_type, t.amount_paise
      from ledger_transactions t
      where t.tenancy_id in ${tenancyIds} and t.voided_at is null
    ),
    live_allocs as (
      select a.charge_id, a.txn_id, a.amount_paise, lc.tenancy_id, lc.charge_type
      from charge_allocations a
      join live_txns t on t.id = a.txn_id
      join live_charges lc on lc.id = a.charge_id
    )
    select
      tid as tenancy_id,
      coalesce(outstanding, 0)::text as outstanding,
      coalesce(advance, 0)::text as advance,
      coalesce(deposit_held, 0)::text as deposit_held
    from (
      select t.tenancy_id as tid,
        (select sum(lc.amount_paise) - coalesce((select sum(la.amount_paise) from live_allocs la where la.tenancy_id = t.tenancy_id),0)
         from live_charges lc where lc.tenancy_id = t.tenancy_id) as outstanding,
        (select sum(lt.amount_paise) from live_txns lt where lt.tenancy_id = t.tenancy_id and lt.txn_type = 'payment')
         - coalesce((select sum(la.amount_paise) from live_allocs la
                     join live_txns lt2 on lt2.id = la.txn_id
                     where la.tenancy_id = t.tenancy_id and lt2.txn_type = 'payment'),0) as advance,
        coalesce((select sum(la.amount_paise) from live_allocs la where la.tenancy_id = t.tenancy_id and la.charge_type = 'security_deposit'),0)
         - coalesce((select sum(lt.amount_paise) from live_txns lt where lt.tenancy_id = t.tenancy_id and lt.txn_type = 'deposit_adjustment'),0)
         - coalesce((select sum(lt.amount_paise) from live_txns lt where lt.tenancy_id = t.tenancy_id and lt.txn_type = 'refund'),0) as deposit_held
      from (select distinct tenancy_id from live_charges
            union select distinct tenancy_id from live_txns) t
    ) sub
  `);

  for (const r of rows) {
    result.set(r.tenancy_id, {
      outstandingPaise: Number(r.outstanding),
      advancePaise: Number(r.advance),
      depositHeldPaise: Number(r.deposit_held),
    });
  }
  return result;
}

export { inArray };
