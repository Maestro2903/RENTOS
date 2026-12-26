/**
 * M2 flow verification against the seeded demo org: add a tenant to a
 * vacant bed (deposit + prorated first rent), record a partial payment,
 * and print the resulting passbook + balances. Mirrors addTenantAction.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { and, eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { orgs, tenancies, tenants } from "../src/server/db/schema";
import { listVacantBeds, getPassbook } from "../src/server/services/tenants";
import {
  getTenancyBalance,
  postCharge,
  recordPayment,
} from "../src/server/services/ledger";
import { firstRentPeriod } from "../src/server/services/rent-engine/cycles";
import { formatPaise } from "../src/lib/money";
import { formatDisplayDate } from "../src/lib/dates";

async function main() {
  const [org] = await db
    .select()
    .from(orgs)
    .where(eq(orgs.slug, "sunrise-demo"));
  if (!org) throw new Error("run pnpm db:seed first");

  // pick Sunrise PG property via a vacant bed
  const propRow = await db.query.properties?.findFirst?.({
    where: (p, { eq: e }) => e(p.orgId, org.id),
  });
  const propertyId = propRow!.id;

  const vacant = await listVacantBeds(org.id, propertyId);
  console.log(`Vacant beds available: ${vacant.length}`);
  const bed = vacant.find((b) => b.roomName === "104") ?? vacant[0];

  const doj = "2026-07-16"; // mid-month join → prorated first rent
  const rentPaise = (bed.bedRentPaise ?? bed.roomRentPaise) ?? 850000;
  const depositPaise = (bed.bedDepositPaise ?? bed.roomDepositPaise) ?? 1200000;

  const result = await db.transaction(async (tx) => {
    const [tenant] = await tx
      .insert(tenants)
      .values({ orgId: org.id, name: "Anjali Verma", phone: "+919812340099" })
      .returning();
    const [tc] = await tx
      .insert(tenancies)
      .values({
        orgId: org.id,
        propertyId,
        bedId: bed.bedId,
        tenantId: tenant.id,
        status: "active",
        rentPaise,
        depositPaise,
        rentCycleType: "month_start",
        doj,
      })
      .returning();

    await postCharge(
      {
        orgId: org.id,
        tenancyId: tc.id,
        tenantId: tenant.id,
        propertyId,
        chargeType: "security_deposit",
        description: "Security deposit",
        amountPaise: depositPaise,
        dueDate: doj,
        sourceKey: "deposit",
      },
      tx,
    );
    const period = firstRentPeriod(doj, "month_start", rentPaise);
    await postCharge(
      {
        orgId: org.id,
        tenancyId: tc.id,
        tenantId: tenant.id,
        propertyId,
        chargeType: "rent",
        description: period.prorated ? "Rent (pro-rated joining month)" : "Rent",
        amountPaise: period.amountPaise,
        dueDate: period.periodStart,
        periodStart: period.periodStart,
        periodEnd: period.periodEnd,
        source: "rent_engine",
        sourceKey: period.sourceKey,
      },
      tx,
    );
    return { tenantId: tenant.id, tenancyId: tc.id, period };
  });

  console.log(
    `\nAdded tenant to Room ${bed.roomName} bed ${bed.bedLabel}, DOJ ${formatDisplayDate(doj)}`,
  );
  console.log(
    `First rent period: ${formatDisplayDate(result.period.periodStart)} – ${formatDisplayDate(result.period.periodEnd)} (prorated: ${result.period.prorated}) = ${formatPaise(result.period.amountPaise)}`,
  );

  let bal = await getTenancyBalance(result.tenancyId);
  console.log(
    `\nAfter onboarding → outstanding ${formatPaise(bal.outstandingPaise)}, deposit held ${formatPaise(bal.depositHeldPaise)}`,
  );

  // record a partial payment = deposit + a bit
  const pay = depositPaise + 200000;
  await recordPayment({
    orgId: org.id,
    tenancyId: result.tenancyId,
    tenantId: result.tenantId,
    amountPaise: pay,
    paymentMode: "upi_manual",
  });
  bal = await getTenancyBalance(result.tenancyId);
  console.log(
    `After paying ${formatPaise(pay)} → outstanding ${formatPaise(bal.outstandingPaise)}, deposit held ${formatPaise(bal.depositHeldPaise)}, advance ${formatPaise(bal.advancePaise)}`,
  );

  console.log("\nPassbook:");
  const pb = await getPassbook(result.tenancyId);
  for (const e of pb) {
    const sign = e.kind === "charge" ? "+" : "−";
    console.log(
      `  ${formatDisplayDate(e.date.slice(0, 10))}  ${e.label.padEnd(34)} ${sign}${formatPaise(e.amountPaise)}`,
    );
  }

  // cleanup: remove this test tenant so the demo stays clean
  await db.delete(tenants).where(
    and(eq(tenants.id, result.tenantId), eq(tenants.orgId, org.id)),
  );
  console.log("\n(cleaned up test tenant)");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
