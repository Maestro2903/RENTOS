/**
 * M8: verify meter reading auto-splits into room occupants' dues.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { and, eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { beds, meters, orgs, rooms, tenancies } from "../src/server/db/schema";
import { recordMeterReading } from "../src/server/services/meters";
import { getTenancyBalance } from "../src/server/services/ledger";
import { formatPaise } from "../src/lib/money";

async function main() {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, "sunrise-demo"));

  // find a room with 2+ active occupants
  const occ = await db
    .select({ roomId: beds.roomId, roomName: rooms.name, tenancyId: tenancies.id })
    .from(tenancies)
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .where(and(eq(tenancies.orgId, org.id), eq(tenancies.status, "active")));

  const byRoom = new Map<string, { roomName: string; tenancies: string[] }>();
  for (const o of occ) {
    const e = byRoom.get(o.roomId) ?? { roomName: o.roomName, tenancies: [] };
    e.tenancies.push(o.tenancyId);
    byRoom.set(o.roomId, e);
  }
  const multi = [...byRoom.entries()].find(([, v]) => v.tenancies.length >= 2);
  if (!multi) throw new Error("no shared room found in seed");
  const [roomId, room] = multi;
  const prop = await db.query.properties!.findFirst({ where: (p, { eq: e }) => e(p.orgId, org.id) });

  console.log(`Room ${room.roomName} has ${room.tenancies.length} occupants`);
  const before = await Promise.all(room.tenancies.map((t) => getTenancyBalance(t)));
  console.log(`  dues before: ${before.map((b) => formatPaise(b.outstandingPaise)).join(", ")}`);

  // add a room electricity meter @ ₹8/unit, starting reading 100
  const [meter] = await db.insert(meters).values({
    orgId: org.id, propertyId: prop!.id, roomId, scope: "room", name: "Room meter (test)",
    utilityType: "electricity", billingMethod: "unit", costPerUnitPaise: 800, lastReading: 100,
  }).returning();

  // record reading 250 → 150 units × ₹8 = ₹1,200 split across occupants
  const res = await recordMeterReading({
    orgId: org.id, meterId: meter.id, currentReading: 250,
    readingDate: "2026-07-07", dueDate: "2026-07-07",
  });
  console.log(`\nRecorded reading: ${res.unitsConsumed} units = ${formatPaise(res.totalPaise)} split across ${res.occupants}`);

  const after = await Promise.all(room.tenancies.map((t) => getTenancyBalance(t)));
  console.log(`  dues after: ${after.map((b) => formatPaise(b.outstandingPaise)).join(", ")}`);
  const delta = after.map((b, i) => b.outstandingPaise - before[i].outstandingPaise);
  console.log(`  per-tenant electricity added: ${delta.map(formatPaise).join(", ")}`);
  const sum = delta.reduce((a, b) => a + b, 0);
  console.log(`  sum of shares: ${formatPaise(sum)} (expect ${formatPaise(res.totalPaise)})`);

  // cleanup: delete the test meter (cascades readings) + void the charges
  await db.delete(meters).where(eq(meters.id, meter.id));
  // remove the electricity charges we added
  const { charges } = await import("../src/server/db/schema");
  await db.delete(charges).where(and(eq(charges.orgId, org.id), eq(charges.source, "utility")));
  console.log("\n(cleaned up test meter + charges)");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
