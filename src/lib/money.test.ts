import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { formatPaise, paise, rupeesToPaise, splitPaise } from "./money";

describe("paise", () => {
  it("rejects non-integers", () => {
    expect(() => paise(10.5)).toThrow();
  });

  it("converts rupees to paise", () => {
    expect(rupeesToPaise(123.45)).toBe(12345);
    expect(rupeesToPaise(10000)).toBe(1000000);
  });
});

describe("formatPaise", () => {
  it("uses Indian grouping and drops .00", () => {
    expect(formatPaise(1000000)).toBe("₹10,000");
    expect(formatPaise(12345678900)).toBe("₹12,34,56,789");
  });

  it("keeps paise when present", () => {
    expect(formatPaise(12345)).toBe("₹123.45");
  });
});

describe("splitPaise", () => {
  it("splits equally when divisible", () => {
    expect(splitPaise(paise(300), 3)).toEqual([100, 100, 100]);
  });

  it("distributes remainder to first shares", () => {
    expect(splitPaise(paise(100), 3)).toEqual([34, 33, 33]);
  });

  it("property: parts always sum exactly to total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000_00 }),
        fc.integer({ min: 1, max: 366 }),
        (total, parts) => {
          const shares = splitPaise(paise(total), parts);
          expect(shares.length).toBe(parts);
          expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
          // no share differs from another by more than 1
          const min = Math.min(...shares);
          const max = Math.max(...shares);
          expect(max - min).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});
