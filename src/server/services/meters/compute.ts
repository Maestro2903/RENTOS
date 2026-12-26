import { paise, splitPaise, type Paise } from "@/lib/money";

export type MeterBillInput = {
  billingMethod: "unit" | "flat";
  previousReading: number;
  currentReading: number;
  costPerUnitPaise: number;
  flatAmountPaise: number;
  occupantCount: number;
};

export type MeterBill = {
  unitsConsumed: number;
  totalPaise: Paise;
  /** Per-occupant shares that sum exactly to totalPaise. */
  shares: Paise[];
};

/**
 * Compute a meter bill and split it across occupants. Pure. For unit
 * billing the bill is (current − previous) × rate; for flat it's the flat
 * amount. The split uses largest-remainder so shares sum exactly to total.
 */
export function computeMeterBill(input: MeterBillInput): MeterBill {
  const units =
    input.billingMethod === "unit"
      ? Math.max(0, input.currentReading - input.previousReading)
      : 0;

  const totalPaise =
    input.billingMethod === "unit"
      ? paise(Math.round(units * input.costPerUnitPaise))
      : paise(input.flatAmountPaise);

  const count = Math.max(1, input.occupantCount);
  const shares = totalPaise > 0 ? splitPaise(totalPaise, count) : [];

  return { unitsConsumed: units, totalPaise, shares };
}
