import { describe, expect, it } from "vitest";
import { chargeLines, passbookLines } from "./fines";

const charge = (chargeId: string, chargeType: string, dueDate: string, outstandingPaise: number) => ({ chargeId, chargeType, description: chargeType, dueDate, outstandingPaise });
const entry = (id: string, chargeType: string | undefined, amountPaise: number, voided = false) => ({ kind: chargeType ? "charge" : "transaction", id, date: "2026-12-01", label: chargeType ?? "Payment", chargeType, amountPaise, voided });

describe("chargeLines", () => {
  it("puts every late fine on one line and keeps the total", () => {
    const open = [charge("r", "rent", "2026-11-01", 800_000), charge("b", "late_fine", "2026-11-06", 5_000), charge("a", "late_fine", "2026-11-05", 5_000), charge("w", "utility_water", "2026-11-09", 20_000)];
    const lines = chargeLines(open);
    expect(lines.map((l) => l.chargeType)).toEqual(["rent", "utility_water", "late_fine"]);
    expect(lines[2]).toMatchObject({ ids: ["b", "a"], from: "2026-11-05", to: "2026-11-06", paise: 10_000 });
    expect(lines.reduce((s, l) => s + l.paise, 0)).toBe(open.reduce((s, c) => s + c.outstandingPaise, 0));
  });
  it("leaves a single fine as it is", () => {
    expect(chargeLines([charge("a", "late_fine", "2026-11-05", 5_000)])[0].description).toBe("late_fine");
  });
});

describe("passbookLines", () => {
  it("joins fines that follow each other, but never across a payment or a voided one", () => {
    const lines = passbookLines([entry("1", "late_fine", 50), entry("2", "late_fine", 50), entry("p", undefined, 90), entry("3", "late_fine", 50), entry("4", "late_fine", 50, true), entry("5", "rent", 700)]);
    expect(lines.map((l) => [l.id, l.amountPaise])).toEqual([["1", 100], ["p", 90], ["3", 50], ["4", 50], ["5", 700]]);
    expect(lines[0].label).toBe("2 late fines");
  });
});
