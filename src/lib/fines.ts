/**
 * A late fine is one charge for each overdue day, which is right for the ledger and unreadable on a screen. These put
 * them on one line; nothing about the money changes.
 */
type Open = { chargeId: string; chargeType: string; description: string; dueDate: string; outstandingPaise: number };
export type ChargeLine = { ids: string[]; chargeType: string; description: string; from: string; to: string; paise: number };

/** Open charges, with all the late fines as one line at the end. */
export function chargeLines(charges: Open[]): ChargeLine[] {
  const line = (c: Open): ChargeLine => ({ ids: [c.chargeId], chargeType: c.chargeType, description: c.description, from: c.dueDate, to: c.dueDate, paise: c.outstandingPaise });
  const fines = charges.filter((c) => c.chargeType === "late_fine");
  const rest = charges.filter((c) => c.chargeType !== "late_fine").map(line);
  if (fines.length < 2) return [...rest, ...fines.map(line)];
  const days = fines.map((f) => f.dueDate).sort();
  return [
    ...rest,
    {
      ids: fines.map((f) => f.chargeId),
      chargeType: "late_fine",
      description: `${fines.length} late fines`,
      from: days[0],
      to: days[days.length - 1],
      paise: fines.reduce((s, f) => s + f.outstandingPaise, 0),
    },
  ];
}

type Entry = { kind: string; id: string; date: string; label: string; chargeType?: string; amountPaise: number; voided: boolean };

/** Passbook entries in their own order, with late fines that follow each other as one entry. */
export function passbookLines<T extends Entry>(entries: T[]): T[] {
  const out: T[] = [];
  let count = 0;
  const fine = (e?: T) => !!e && e.kind === "charge" && e.chargeType === "late_fine" && !e.voided;
  for (const e of entries) {
    const last = out[out.length - 1];
    if (fine(e) && count > 0) {
      count += 1;
      out[out.length - 1] = { ...last, label: `${count} late fines`, amountPaise: last.amountPaise + e.amountPaise };
    } else {
      out.push(e);
      count = fine(e) ? 1 : 0;
    }
  }
  return out;
}
