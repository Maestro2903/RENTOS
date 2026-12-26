import { daysBetweenInclusive } from "@/lib/dates";
import { paise, type Paise } from "@/lib/money";

export type CurrentRentCharge = {
  chargeId: string;
  periodStart: string;
  periodEnd: string;
  amountPaise: number;
  outstandingPaise: number;
};

export type SettlementInput = {
  leaveDate: string;
  totalOutstandingPaise: number;
  depositHeldPaise: number;
  currentRentCharge?: CurrentRentCharge | null;
};

export type SettlementLine = { label: string; paise: number; kind: "credit" | "debit" };

export type Settlement = {
  /** Pro-rata credit for unused days of the current rent period. */
  proratedCreditPaise: Paise;
  /** Waiver to apply against the current rent charge's outstanding. */
  rentWaiverPaise: Paise;
  waiverChargeId: string | null;
  /** Dues remaining after the waiver. */
  outstandingAfterWaiverPaise: Paise;
  /** Deposit consumed to clear remaining dues. */
  depositAdjustPaise: Paise;
  /** What the tenant still owes after deposit is applied. */
  collectFromTenantPaise: Paise;
  /** What the owner refunds the tenant (deposit left + prorated surplus). */
  refundToTenantPaise: Paise;
  lines: SettlementLine[];
};

/**
 * Compute a move-out settlement. Pure — the caller realizes it as ledger
 * operations (waiver + deposit adjustments + refund) inside a transaction.
 *
 * Logic:
 *  1. Pro-rate the current rent period: credit unused days after leaveDate.
 *  2. Waive that credit against the current rent charge's outstanding
 *     balance (can't waive already-paid money; that surplus is refunded).
 *  3. Clear remaining dues from the deposit.
 *  4. Refund the leftover deposit plus any prorated surplus.
 */
export function computeSettlement(input: SettlementInput): Settlement {
  let proratedCredit = 0;
  const rc = input.currentRentCharge;
  if (rc && input.leaveDate < rc.periodEnd) {
    const totalDays = daysBetweenInclusive(rc.periodStart, rc.periodEnd);
    // unused days are those strictly after the leave date
    const firstUnused = addOneDay(input.leaveDate);
    const unusedDays =
      firstUnused > rc.periodEnd
        ? 0
        : daysBetweenInclusive(firstUnused, rc.periodEnd);
    if (unusedDays > 0 && totalDays > 0) {
      proratedCredit = Math.round((rc.amountPaise * unusedDays) / totalDays);
    }
  }

  const rentWaiver = rc ? Math.min(proratedCredit, rc.outstandingPaise) : 0;
  const proratedSurplus = proratedCredit - rentWaiver;

  const outstandingAfterWaiver = Math.max(
    0,
    input.totalOutstandingPaise - rentWaiver,
  );

  const depositAdjust = Math.min(
    outstandingAfterWaiver,
    input.depositHeldPaise,
  );
  const collectFromTenant = outstandingAfterWaiver - depositAdjust;
  const depositRemaining = input.depositHeldPaise - depositAdjust;
  const refundToTenant = depositRemaining + proratedSurplus;

  const lines: SettlementLine[] = [];
  if (input.totalOutstandingPaise > 0)
    lines.push({
      label: "Outstanding dues",
      paise: input.totalOutstandingPaise,
      kind: "debit",
    });
  if (proratedCredit > 0)
    lines.push({
      label: "Pro-rata rent credit (unused days)",
      paise: proratedCredit,
      kind: "credit",
    });
  if (input.depositHeldPaise > 0)
    lines.push({
      label: "Security deposit held",
      paise: input.depositHeldPaise,
      kind: "credit",
    });

  return {
    proratedCreditPaise: paise(proratedCredit),
    rentWaiverPaise: paise(rentWaiver),
    waiverChargeId: rentWaiver > 0 ? (rc?.chargeId ?? null) : null,
    outstandingAfterWaiverPaise: paise(outstandingAfterWaiver),
    depositAdjustPaise: paise(depositAdjust),
    collectFromTenantPaise: paise(collectFromTenant),
    refundToTenantPaise: paise(refundToTenant),
    lines,
  };
}

function addOneDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1, 12));
  return dt.toISOString().slice(0, 10);
}
