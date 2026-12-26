import type { Paise } from "@/lib/money";
import { paise } from "@/lib/money";

export type OpenCharge = {
  chargeId: string;
  chargeType: string;
  dueDate: string; // ISO date
  createdAt: string; // ISO timestamp — tiebreaker
  outstandingPaise: number;
};

export type Allocation = {
  chargeId: string;
  amountPaise: Paise;
};

export type AllocationResult = {
  allocations: Allocation[];
  /** Amount left unallocated — becomes tenant advance credit. */
  remainderPaise: Paise;
};

/**
 * FIFO ordering for auto-allocation: oldest due first, then oldest created;
 * at equal date, settle rent-family charges before fines so paying tenants
 * clear principal first (fines can then be waived cleanly).
 */
const TYPE_PRIORITY: Record<string, number> = {
  rent: 0,
  security_deposit: 0,
  joining_fee: 0,
  booking_token: 0,
  utility_electricity: 1,
  utility_water: 1,
  maintenance: 1,
  eviction_charge: 1,
  other: 1,
  late_fine: 2,
};

export function orderChargesFifo(charges: OpenCharge[]): OpenCharge[] {
  return [...charges].sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    const pa = TYPE_PRIORITY[a.chargeType] ?? 1;
    const pb = TYPE_PRIORITY[b.chargeType] ?? 1;
    if (pa !== pb) return pa - pb;
    return a.createdAt < b.createdAt ? -1 : 1;
  });
}

/**
 * Allocate `amountPaise` across the given open charges.
 *
 * - `explicit`: settle the provided charges in the order given (oldest
 *   first within the selection is the caller's responsibility to pre-sort;
 *   we honour array order).
 * - `auto`: FIFO across all open charges.
 *
 * Pure and deterministic. Never allocates more than a charge's outstanding
 * balance, nor more than the payment amount. Any leftover is returned as
 * remainder (advance credit).
 */
export function allocatePayment(
  amountPaise: number,
  charges: OpenCharge[],
  strategy: "auto" | "explicit" = "auto",
): AllocationResult {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error(`payment amount must be a positive integer paise`);
  }
  const ordered =
    strategy === "auto" ? orderChargesFifo(charges) : [...charges];

  const allocations: Allocation[] = [];
  let remaining = amountPaise;

  for (const charge of ordered) {
    if (remaining <= 0) break;
    if (charge.outstandingPaise <= 0) continue;
    const take = Math.min(remaining, charge.outstandingPaise);
    allocations.push({ chargeId: charge.chargeId, amountPaise: paise(take) });
    remaining -= take;
  }

  return { allocations, remainderPaise: paise(remaining) };
}

/**
 * Allocate a non-payment transaction (discount / waiver / deposit
 * adjustment) that must be FULLY consumed by the target charges. Throws if
 * the charges cannot absorb the whole amount — these transactions are never
 * allowed to create advance credit.
 */
export function allocateFull(
  amountPaise: number,
  charges: OpenCharge[],
  strategy: "auto" | "explicit" = "explicit",
): Allocation[] {
  const { allocations, remainderPaise } = allocatePayment(
    amountPaise,
    charges,
    strategy,
  );
  if (remainderPaise > 0) {
    throw new Error(
      `cannot fully allocate ${amountPaise} paise: ${remainderPaise} left over`,
    );
  }
  return allocations;
}
