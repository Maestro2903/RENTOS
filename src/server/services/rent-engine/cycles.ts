import {
  addDays,
  daysBetweenInclusive,
  daysInMonth,
  formatISODate,
  monthBounds,
  parseISODate,
} from "@/lib/dates";
import { paise, type Paise } from "@/lib/money";

export type RentCycleType = "month_start" | "doj_anniversary";

export type RentPeriod = {
  periodStart: string;
  periodEnd: string;
  amountPaise: Paise;
  /** Stable idempotency key for the charge, e.g. "rent:2026-01-01". */
  sourceKey: string;
  prorated: boolean;
};

/** Prorate a full monthly rent over `days` of a `monthDays`-day month. */
function prorate(
  monthlyRentPaise: number,
  days: number,
  monthDays: number,
): Paise {
  if (days >= monthDays) return paise(monthlyRentPaise);
  return paise(Math.round((monthlyRentPaise * days) / monthDays));
}

/**
 * The first rent charge posted at move-in.
 *
 * - `month_start`: DOJ → end of joining month, prorated by actual days.
 *   (If DOJ is the 1st, this is a full month.)
 * - `doj_anniversary`: DOJ → day before the same day next month, at full
 *   rent — a complete cycle. Matches RentOk's "Due 15 Apr – 14 May · 30
 *   days" receipt line.
 */
export function firstRentPeriod(
  doj: string,
  cycleType: RentCycleType,
  monthlyRentPaise: number,
): RentPeriod {
  if (cycleType === "month_start") {
    const { end } = monthBounds(doj);
    const [y, m] = doj.split("-").map(Number);
    const monthDays = daysInMonth(y, m);
    const days = daysBetweenInclusive(doj, end);
    return {
      periodStart: doj,
      periodEnd: end,
      amountPaise: prorate(monthlyRentPaise, days, monthDays),
      sourceKey: `rent:${doj}`,
      prorated: days < monthDays,
    };
  }
  // doj_anniversary: full cycle from DOJ to day before next monthly anchor
  const end = addDays(nextAnniversary(doj, 1), -1);
  return {
    periodStart: doj,
    periodEnd: end,
    amountPaise: paise(monthlyRentPaise),
    sourceKey: `rent:${doj}`,
    prorated: false,
  };
}

/** Add `n` months to an anchor date, clamping the day to month length. */
function nextAnniversary(anchor: string, n: number): string {
  const [y, m, d] = anchor.split("-").map(Number);
  const targetMonthIndex = m - 1 + n;
  const ty = y + Math.floor(targetMonthIndex / 12);
  const tm = ((targetMonthIndex % 12) + 12) % 12; // 0-based
  const clampDay = Math.min(d, daysInMonth(ty, tm + 1));
  return formatISODate(new Date(Date.UTC(ty, tm, clampDay, 12)));
}

/**
 * Given the last posted period end, produce the next recurring period
 * (full rent). Used by the daily rent-posting job (M3).
 */
export function nextRentPeriod(
  lastPeriodEnd: string,
  cycleType: RentCycleType,
  monthlyRentPaise: number,
  dojForAnchor: string,
): RentPeriod {
  const start = addDays(lastPeriodEnd, 1);
  if (cycleType === "month_start") {
    const { start: mStart, end } = monthBounds(start);
    // start should already be the 1st; guard anyway
    return {
      periodStart: mStart,
      periodEnd: end,
      amountPaise: paise(monthlyRentPaise),
      sourceKey: `rent:${mStart}`,
      prorated: false,
    };
  }
  // anniversary: start = day after last end; end = day before next anchor
  const dojDay = Number(dojForAnchor.split("-")[2]);
  const [sy, sm] = start.split("-").map(Number);
  const anchorThisPeriod = formatISODate(
    new Date(Date.UTC(sy, sm - 1, Math.min(dojDay, daysInMonth(sy, sm)), 12)),
  );
  const end = addDays(nextAnniversary(anchorThisPeriod, 1), -1);
  return {
    periodStart: start,
    periodEnd: end,
    amountPaise: paise(monthlyRentPaise),
    sourceKey: `rent:${start}`,
    prorated: false,
  };
}

/** Whether a new rent period is due to be posted as of `asOf`. */
export function isPeriodDue(periodStart: string, asOf: string): boolean {
  return parseISODate(periodStart).getTime() <= parseISODate(asOf).getTime();
}
