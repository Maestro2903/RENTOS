/**
 * All money in RentOS is integer paise (1 rupee = 100 paise), stored as
 * bigint in Postgres and handled as `number` in TS (safe: max rent-scale
 * amounts are far below Number.MAX_SAFE_INTEGER).
 */
export type Paise = number & { readonly __brand: "Paise" };

export function paise(n: number): Paise {
  if (!Number.isInteger(n)) throw new Error(`paise must be an integer, got ${n}`);
  return n as Paise;
}

export function rupeesToPaise(rupees: number): Paise {
  return paise(Math.round(rupees * 100));
}

/** "₹12,345.50" — Indian digit grouping; drops ".00" for whole rupees. */
export function formatPaise(p: number): string {
  const rupees = p / 100;
  const hasPaise = p % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(rupees);
}

/**
 * Split `total` into `parts` integer shares that sum exactly to `total`
 * (largest-remainder method). Used for prorating and equal splits.
 */
export function splitPaise(total: Paise, parts: number): Paise[] {
  if (parts <= 0 || !Number.isInteger(parts)) {
    throw new Error(`parts must be a positive integer, got ${parts}`);
  }
  const base = Math.floor(total / parts);
  const remainder = total - base * parts;
  return Array.from({ length: parts }, (_, i) =>
    paise(i < remainder ? base + 1 : base),
  );
}
