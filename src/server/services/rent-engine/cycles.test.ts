import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  daysBetweenInclusive,
  daysInMonth,
  monthBounds,
} from "@/lib/dates";
import { firstRentPeriod, nextRentPeriod } from "./cycles";

describe("firstRentPeriod — month_start", () => {
  it("full month when joining on the 1st", () => {
    const p = firstRentPeriod("2026-01-01", "month_start", 1000000);
    expect(p.periodStart).toBe("2026-01-01");
    expect(p.periodEnd).toBe("2026-01-31");
    expect(p.amountPaise).toBe(1000000);
    expect(p.prorated).toBe(false);
  });

  it("prorates a mid-month join", () => {
    // Join 16 Jan → 16 Jan..31 Jan = 16 days of a 31-day month
    const p = firstRentPeriod("2026-01-16", "month_start", 1000000);
    expect(p.periodStart).toBe("2026-01-16");
    expect(p.periodEnd).toBe("2026-01-31");
    expect(p.amountPaise).toBe(Math.round((1000000 * 16) / 31));
    expect(p.prorated).toBe(true);
  });

  it("handles February", () => {
    const p = firstRentPeriod("2026-02-15", "month_start", 2800000);
    expect(p.periodEnd).toBe("2026-02-28");
    // 14 days of 28-day Feb
    expect(p.amountPaise).toBe(Math.round((2800000 * 14) / 28));
  });
});

describe("firstRentPeriod — doj_anniversary (RentOk golden case)", () => {
  it("Due 15 Apr – 14 May at full rent", () => {
    const p = firstRentPeriod("2026-04-15", "doj_anniversary", 1500000);
    expect(p.periodStart).toBe("2026-04-15");
    expect(p.periodEnd).toBe("2026-05-14");
    expect(p.amountPaise).toBe(1500000);
    expect(p.prorated).toBe(false);
  });

  it("clamps 31st to shorter next month", () => {
    // Jan 31 → Feb has no 31st, next anchor is Feb 28 → period ends Feb 27
    const p = firstRentPeriod("2026-01-31", "doj_anniversary", 1000000);
    expect(p.periodStart).toBe("2026-01-31");
    expect(p.periodEnd).toBe("2026-02-27");
  });
});

describe("nextRentPeriod", () => {
  it("month_start rolls to the next calendar month", () => {
    const p = nextRentPeriod("2026-01-31", "month_start", 1000000, "2026-01-16");
    expect(p.periodStart).toBe("2026-02-01");
    expect(p.periodEnd).toBe("2026-02-28");
    expect(p.amountPaise).toBe(1000000);
  });

  it("anniversary rolls DOJ→DOJ each month", () => {
    const p = nextRentPeriod(
      "2026-05-14",
      "doj_anniversary",
      1500000,
      "2026-04-15",
    );
    expect(p.periodStart).toBe("2026-05-15");
    expect(p.periodEnd).toBe("2026-06-14");
  });
});

describe("proration properties", () => {
  it("month_start prorated amount never exceeds full rent and scales with days", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 100000, max: 5000000 }),
        (month, day, rent) => {
          const iso = `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const p = firstRentPeriod(iso, "month_start", rent);
          expect(p.amountPaise).toBeGreaterThan(0);
          expect(p.amountPaise).toBeLessThanOrEqual(rent);
          const { end } = monthBounds(iso);
          const md = daysInMonth(2026, month);
          const days = daysBetweenInclusive(iso, end);
          if (days >= md) expect(p.amountPaise).toBe(rent);
        },
      ),
    );
  });
});
