/**
 * M11: verify CSV import creates rooms/beds and tenants (with dues), and
 * reports per-row errors. Runs against a throwaway property in the demo org.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { and, eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { beds, orgs, properties, propertySettings, tenancies } from "../src/server/db/schema";
import {
  importRoomsFromCsv,
  importTenantsFromCsv,
} from "../src/server/services/import";
import { getTenancyBalance } from "../src/server/services/ledger";
import { formatPaise } from "../src/lib/money";

async function main() {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, "sunrise-demo"));
  const [prop] = await db
    .insert(properties)
    .values({ orgId: org.id, name: "Import Test Property", propertyType: "pg" })
    .returning();
  await db.insert(propertySettings).values({ orgId: org.id, propertyId: prop.id });

  console.log("=== import rooms ===");
  const roomsCsv =
    "floor,room,sharing,ac,rent,deposit\n" +
    "Ground Floor,IT-101,1,yes,12000,18000\n" +
    "Ground Floor,IT-102,2,no,8000,10000\n" +
    "First Floor,IT-201,3,no,7000,9000\n";
  const rres = await importRoomsFromCsv(org.id, prop.id, roomsCsv);
  console.log(`  imported ${rres.imported} rooms, errors: ${rres.errors.length}`);
  const bedCount = await db.select({ id: beds.id }).from(beds).where(eq(beds.propertyId, prop.id));
  console.log(`  beds created: ${bedCount.length} (expect 6 = 1+2+3)`);

  console.log("\n=== import tenants (one bad row) ===");
  const tenantsCsv =
    "name,phone,room,rent,deposit,doj\n" +
    "Ravi Test,9800000001,IT-101,12000,18000,2026-07-01\n" +
    "Priya Test,9800000002,IT-102,8000,10000,2026-07-10\n" +
    "Bad Row,9800000003,NONEXISTENT,8000,10000,2026-07-01\n" +  // room not found
    "No DOJ,9800000004,IT-102,8000,10000,notadate\n"; // bad doj
  const tres = await importTenantsFromCsv(org.id, prop.id, tenantsCsv);
  console.log(`  imported ${tres.imported} tenants (expect 2)`);
  console.log(`  errors: ${tres.errors.map((e) => `row ${e.row}: ${e.message}`).join(" | ")}`);

  // check the imported tenants have dues
  const tcs = await db
    .select({ id: tenancies.id })
    .from(tenancies)
    .where(and(eq(tenancies.orgId, org.id), eq(tenancies.propertyId, prop.id)));
  for (const tc of tcs) {
    const bal = await getTenancyBalance(tc.id);
    console.log(`  tenancy dues: ${formatPaise(bal.outstandingPaise)}`);
  }

  // cleanup
  await db.delete(properties).where(eq(properties.id, prop.id));
  console.log("\n(cleaned up test property)");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
