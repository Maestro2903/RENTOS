import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { orgs, tenancies, tenants } from "../src/server/db/schema";
import { listVacantBeds } from "../src/server/services/tenants";
import { runRentEngine } from "../src/server/services/rent-engine/post";
import { listDues, listCollections } from "../src/server/services/collections";
import { recordPayment, postCharge } from "../src/server/services/ledger";
import { firstRentPeriod } from "../src/server/services/rent-engine/cycles";
import { formatPaise } from "../src/lib/money";

async function main() {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, "sunrise-demo"));
  const propRow = await db.query.properties!.findFirst({
    where: (p, { eq: e }) => e(p.orgId, org.id),
  });
  const propertyId = propRow!.id;

  const vacant = await listVacantBeds(org.id, propertyId);
  // add 2 tenants with back-dated DOJ so rent + fines accrue
  for (const [i, doj] of [["Rohan Mehta", "2026-05-10"], ["Priya Nair", "2026-06-01"]].entries()) {
    const bed = vacant[i];
    const rent = (bed.bedRentPaise ?? bed.roomRentPaise)!;
    const dep = (bed.bedDepositPaise ?? bed.roomDepositPaise)!;
    await db.transaction(async (tx) => {
      const [t] = await tx
        .insert(tenants)
        .values({ orgId: org.id, name: doj[0], phone: `+9198765${10000 + i}` })
        .returning();
      const [tc] = await tx
        .insert(tenancies)
        .values({
          orgId: org.id,
          propertyId,
          bedId: bed.bedId,
          tenantId: t.id,
          status: "active",
          rentPaise: rent,
          depositPaise: dep,
          rentCycleType: "month_start",
          doj: doj[1],
        })
        .returning();
      await postCharge(
        {
          orgId: org.id,
          tenancyId: tc.id,
          tenantId: t.id,
          propertyId,
          chargeType: "security_deposit",
          description: "Security deposit",
          amountPaise: dep,
          dueDate: doj[1],
          sourceKey: "deposit",
        },
        tx,
      );
      const period = firstRentPeriod(doj[1], "month_start", rent);
      await postCharge(
        {
          orgId: org.id,
          tenancyId: tc.id,
          tenantId: t.id,
          propertyId,
          chargeType: "rent",
          description: period.prorated ? "Rent (pro-rated)" : "Rent",
          amountPaise: period.amountPaise,
          dueDate: period.periodStart,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          source: "rent_engine",
          sourceKey: period.sourceKey,
        },
        tx,
      );
    });
  }

  console.log("Running rent engine as of 2026-07-07…");
  const res = await runRentEngine(org.id, { asOf: "2026-07-07" });
  console.log(
    `  tenancies: ${res.tenanciesProcessed}, rent posted: ${res.rentChargesPosted}, late fines: ${res.lateFinesPosted}`,
  );

  const dues = await listDues(org.id, { propertyId });
  console.log(`\nDues (${dues.length} tenants):`);
  for (const d of dues) {
    console.log(
      `  ${d.name.padEnd(14)} ${formatPaise(d.outstandingPaise).padStart(12)}  [${d.breakdown.map((b) => `${b.chargeType} ${formatPaise(b.paise)}`).join(", ")}]`,
    );
  }

  // record a payment for the first due tenant
  const first = dues[0];
  await recordPayment({
    orgId: org.id,
    tenancyId: first.tenancyId,
    tenantId: first.tenantId,
    amountPaise: first.outstandingPaise,
    paymentMode: "cash",
  });
  console.log(`\nPaid ${first.name}'s full dues (${formatPaise(first.outstandingPaise)})`);

  const collections = await listCollections(org.id, { propertyId });
  console.log(`Collections now: ${collections.length} payment(s)`);
  console.log(`  latest txnId for receipt test: ${collections[0].txnId}`);

  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
