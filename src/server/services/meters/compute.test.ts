import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { computeMeterBill } from "./compute";

describe("computeMeterBill", () => {
  it("unit billing: units × rate, split equally", () => {
    // 100 units × ₹8 = ₹800, split among 2 → ₹400 each
    const b = computeMeterBill({
      billingMethod: "unit",
      previousReading: 400,
      currentReading: 500,
      costPerUnitPaise: 800,
      flatAmountPaise: 0,
      occupantCount: 2,
    });
    expect(b.unitsConsumed).toBe(100);
    expect(b.totalPaise).toBe(80000);
    expect(b.shares).toEqual([40000, 40000]);
  });

  it("flat billing ignores readings", () => {
    const b = computeMeterBill({
      billingMethod: "flat",
      previousReading: 0,
      currentReading: 0,
      costPerUnitPaise: 0,
      flatAmountPaise: 30000,
      occupantCount: 3,
    });
    expect(b.totalPaise).toBe(30000);
    expect(b.shares).toEqual([10000, 10000, 10000]);
  });

  it("odd split distributes the remainder", () => {
    // ₹100 across 3 → 34, 33, 33
    const b = computeMeterBill({
      billingMethod: "flat",
      previousReading: 0,
      currentReading: 0,
      costPerUnitPaise: 0,
      flatAmountPaise: 100,
      occupantCount: 3,
    });
    expect(b.shares).toEqual([34, 33, 33]);
  });

  it("negative consumption (meter reset) clamps to zero", () => {
    const b = computeMeterBill({
      billingMethod: "unit",
      previousReading: 500,
      currentReading: 100,
      costPerUnitPaise: 800,
      flatAmountPaise: 0,
      occupantCount: 2,
    });
    expect(b.unitsConsumed).toBe(0);
    expect(b.totalPaise).toBe(0);
    expect(b.shares).toEqual([]);
  });

  it("property: shares always sum to total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100000 }),
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 2000 }),
        (units, occupants, rate) => {
          const b = computeMeterBill({
            billingMethod: "unit",
            previousReading: 0,
            currentReading: units,
            costPerUnitPaise: rate,
            flatAmountPaise: 0,
            occupantCount: occupants,
          });
          const sum = b.shares.reduce((a, c) => a + c, 0);
          expect(sum).toBe(b.totalPaise);
        },
      ),
    );
  });
});
