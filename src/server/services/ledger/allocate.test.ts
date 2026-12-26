import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  allocateFull,
  allocatePayment,
  orderChargesFifo,
  type OpenCharge,
} from "./allocate";

function charge(
  id: string,
  outstanding: number,
  dueDate = "2026-01-01",
  chargeType = "rent",
  createdAt = "2026-01-01T00:00:00Z",
): OpenCharge {
  return {
    chargeId: id,
    outstandingPaise: outstanding,
    dueDate,
    chargeType,
    createdAt,
  };
}

describe("allocatePayment", () => {
  it("fully settles a single charge", () => {
    const r = allocatePayment(10000, [charge("c1", 10000)]);
    expect(r.allocations).toEqual([{ chargeId: "c1", amountPaise: 10000 }]);
    expect(r.remainderPaise).toBe(0);
  });

  it("returns remainder as advance when overpaying", () => {
    const r = allocatePayment(15000, [charge("c1", 10000)]);
    expect(r.allocations).toEqual([{ chargeId: "c1", amountPaise: 10000 }]);
    expect(r.remainderPaise).toBe(5000);
  });

  it("partial payment fills the oldest first", () => {
    const r = allocatePayment(8000, [
      charge("c1", 10000, "2026-01-01"),
      charge("c2", 10000, "2026-02-01"),
    ]);
    expect(r.allocations).toEqual([{ chargeId: "c1", amountPaise: 8000 }]);
    expect(r.remainderPaise).toBe(0);
  });

  it("spills across charges in FIFO order", () => {
    const r = allocatePayment(12000, [
      charge("c2", 10000, "2026-02-01"),
      charge("c1", 10000, "2026-01-01"),
    ]);
    expect(r.allocations).toEqual([
      { chargeId: "c1", amountPaise: 10000 },
      { chargeId: "c2", amountPaise: 2000 },
    ]);
  });

  it("settles rent before fines at the same due date", () => {
    const r = allocatePayment(100, [
      charge("fine", 50, "2026-01-01", "late_fine"),
      charge("rent", 50, "2026-01-01", "rent"),
    ]);
    expect(r.allocations[0].chargeId).toBe("rent");
    expect(r.allocations[1].chargeId).toBe("fine");
  });

  it("rejects non-positive amounts", () => {
    expect(() => allocatePayment(0, [])).toThrow();
    expect(() => allocatePayment(-5, [])).toThrow();
  });
});

describe("allocateFull", () => {
  it("throws when charges cannot absorb the whole amount", () => {
    expect(() => allocateFull(10000, [charge("c1", 5000)])).toThrow();
  });

  it("succeeds when fully absorbed", () => {
    const allocs = allocateFull(5000, [charge("c1", 5000)]);
    expect(allocs).toEqual([{ chargeId: "c1", amountPaise: 5000 }]);
  });
});

describe("properties", () => {
  const arbCharge = fc.record({
    outstanding: fc.integer({ min: 1, max: 5_000_000 }),
    dueOffset: fc.integer({ min: 0, max: 400 }),
    type: fc.constantFrom("rent", "late_fine", "utility_electricity", "other"),
  });

  it("never over-allocates a charge and never exceeds the payment", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20_000_000 }),
        fc.array(arbCharge, { minLength: 0, maxLength: 40 }),
        (amount, specs) => {
          const charges: OpenCharge[] = specs.map((s, i) => {
            const d = new Date(Date.UTC(2026, 0, 1 + s.dueOffset));
            return charge(
              `c${i}`,
              s.outstanding,
              d.toISOString().slice(0, 10),
              s.type,
              `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`,
            );
          });
          const r = allocatePayment(amount, charges);

          // per-charge: never exceeds outstanding
          for (const a of r.allocations) {
            const c = charges.find((x) => x.chargeId === a.chargeId)!;
            expect(a.amountPaise).toBeGreaterThan(0);
            expect(a.amountPaise).toBeLessThanOrEqual(c.outstandingPaise);
          }
          // no charge allocated twice
          const ids = r.allocations.map((a) => a.chargeId);
          expect(new Set(ids).size).toBe(ids.length);

          // conservation: allocated + remainder == payment
          const allocated = r.allocations.reduce(
            (s, a) => s + a.amountPaise,
            0,
          );
          expect(allocated + r.remainderPaise).toBe(amount);

          // remainder is only non-zero when every charge is fully settled
          const totalOutstanding = charges.reduce(
            (s, c) => s + c.outstandingPaise,
            0,
          );
          if (r.remainderPaise > 0) {
            expect(allocated).toBe(totalOutstanding);
          }
        },
      ),
    );
  });

  it("FIFO ordering is a total order (stable, deterministic)", () => {
    fc.assert(
      fc.property(
        fc.array(arbCharge, { minLength: 0, maxLength: 30 }),
        (specs) => {
          const charges: OpenCharge[] = specs.map((s, i) => {
            const d = new Date(Date.UTC(2026, 0, 1 + s.dueOffset));
            return charge(
              `c${i}`,
              s.outstanding,
              d.toISOString().slice(0, 10),
              s.type,
              `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`,
            );
          });
          const a = orderChargesFifo(charges).map((c) => c.chargeId);
          const b = orderChargesFifo(charges).map((c) => c.chargeId);
          expect(a).toEqual(b);
          expect(a.length).toBe(charges.length);
        },
      ),
    );
  });
});
