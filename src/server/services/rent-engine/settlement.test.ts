import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { computeSettlement } from "./settlement";

describe("computeSettlement", () => {
  it("refunds leftover deposit when dues are covered", () => {
    const s = computeSettlement({
      leaveDate: "2026-07-31",
      totalOutstandingPaise: 300000, // ₹3,000 dues
      depositHeldPaise: 1000000, // ₹10,000 deposit
    });
    expect(s.depositAdjustPaise).toBe(300000);
    expect(s.collectFromTenantPaise).toBe(0);
    expect(s.refundToTenantPaise).toBe(700000);
  });

  it("collects the shortfall when dues exceed deposit", () => {
    const s = computeSettlement({
      leaveDate: "2026-07-31",
      totalOutstandingPaise: 1500000,
      depositHeldPaise: 1000000,
    });
    expect(s.depositAdjustPaise).toBe(1000000);
    expect(s.collectFromTenantPaise).toBe(500000);
    expect(s.refundToTenantPaise).toBe(0);
  });

  it("prorates unused days of the current rent period as a waiver", () => {
    // Leaving 15 July, rent period 1–31 July (₹10,000). Unused = 16–31 = 16
    // days of 31 → credit ₹5,161.29, waived against the ₹10,000 outstanding.
    const s = computeSettlement({
      leaveDate: "2026-07-15",
      totalOutstandingPaise: 1000000,
      depositHeldPaise: 1500000,
      currentRentCharge: {
        chargeId: "c1",
        periodStart: "2026-07-01",
        periodEnd: "2026-07-31",
        amountPaise: 1000000,
        outstandingPaise: 1000000,
      },
    });
    const expectedCredit = Math.round((1000000 * 16) / 31);
    expect(s.proratedCreditPaise).toBe(expectedCredit);
    expect(s.rentWaiverPaise).toBe(expectedCredit);
    expect(s.outstandingAfterWaiverPaise).toBe(1000000 - expectedCredit);
    // deposit covers the remaining rent → full-ish refund
    expect(s.collectFromTenantPaise).toBe(0);
    expect(s.refundToTenantPaise).toBe(
      1500000 - (1000000 - expectedCredit),
    );
  });

  it("refunds prorated surplus when the rent was already paid", () => {
    // Rent fully paid (outstanding 0), leaving mid-period → credit is
    // refundable surplus, not a waiver.
    const s = computeSettlement({
      leaveDate: "2026-07-15",
      totalOutstandingPaise: 0,
      depositHeldPaise: 1000000,
      currentRentCharge: {
        chargeId: "c1",
        periodStart: "2026-07-01",
        periodEnd: "2026-07-31",
        amountPaise: 1000000,
        outstandingPaise: 0,
      },
    });
    const expectedCredit = Math.round((1000000 * 16) / 31);
    expect(s.rentWaiverPaise).toBe(0);
    expect(s.refundToTenantPaise).toBe(1000000 + expectedCredit);
  });

  it("no proration when leaving on the last day of the period", () => {
    const s = computeSettlement({
      leaveDate: "2026-07-31",
      totalOutstandingPaise: 0,
      depositHeldPaise: 500000,
      currentRentCharge: {
        chargeId: "c1",
        periodStart: "2026-07-01",
        periodEnd: "2026-07-31",
        amountPaise: 1000000,
        outstandingPaise: 0,
      },
    });
    expect(s.proratedCreditPaise).toBe(0);
    expect(s.refundToTenantPaise).toBe(500000);
  });

  it("property: money is conserved and non-negative", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000000 }),
        fc.integer({ min: 0, max: 5000000 }),
        (outstanding, deposit) => {
          const s = computeSettlement({
            leaveDate: "2026-07-31",
            totalOutstandingPaise: outstanding,
            depositHeldPaise: deposit,
          });
          expect(s.collectFromTenantPaise).toBeGreaterThanOrEqual(0);
          expect(s.refundToTenantPaise).toBeGreaterThanOrEqual(0);
          // exactly one of collect / refund can exceed zero after deposit use
          // and the net matches outstanding - deposit
          const net =
            s.collectFromTenantPaise - s.refundToTenantPaise;
          expect(net).toBe(outstanding - deposit);
        },
      ),
    );
  });
});
