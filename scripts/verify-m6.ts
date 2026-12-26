/**
 * M6: verify move-out settlement realizes the computed figures in the
 * ledger. Scenario: tenant with deposit paid + partial rent due, leaving
 * mid-period → pro-rata waiver + deposit adjustment + refund; bed frees.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { orgs, tenancies, tenants } from "../src/server/db/schema";
import { bedStatusView } from "../src/server/db/views";
import { listVacantBeds } from "../src/server/services/tenants";
import { postCharge, recordPayment, getTenancyBalance } from "../src/server/services/ledger";
import { recordAdjustment, recordRefund } from "../src/server/services/ledger";
import { previewSettlement } from "../src/server/services/moveout";
import { getOpenChargesForTenancy } from "../src/server/services/dues";
import { formatPaise } from "../src/lib/money";
import { and } from "drizzle-orm";

async function main() {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, "sunrise-demo"));
  const prop = await db.query.properties!.findFirst({
    where: (p, { eq: e }) => e(p.orgId, org.id),
  });
  const vacant = await listVacantBeds(org.id, prop!.id);
  const bed = vacant[0];

  const [t] = await db
    .insert(tenants)
    .values({ orgId: org.id, name: "MoveOut Test", phone: "+919500005555" })
    .returning();
  const [tc] = await db
    .insert(tenancies)
    .values({
      orgId: org.id,
      propertyId: prop!.id,
      bedId: bed.bedId,
      tenantId: t.id,
      status: "active",
      rentPaise: 1000000,
      depositPaise: 1500000,
      doj: "2026-07-01",
    })
    .returning();

  // deposit charge (paid) + July rent (unpaid), period 1-31 July
  await postCharge({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, propertyId: prop!.id, chargeType: "security_deposit", description: "Deposit", amountPaise: 1500000, dueDate: "2026-07-01", sourceKey: "deposit" });
  await postCharge({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, propertyId: prop!.id, chargeType: "rent", description: "July rent", amountPaise: 1000000, dueDate: "2026-07-01", periodStart: "2026-07-01", periodEnd: "2026-07-31", source: "rent_engine", sourceKey: "rent:2026-07-01" });
  // pay the deposit only
  await recordPayment({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, amountPaise: 1500000, paymentMode: "cash" });

  let bal = await getTenancyBalance(tc.id);
  console.log(`Before move-out: outstanding ${formatPaise(bal.outstandingPaise)}, deposit held ${formatPaise(bal.depositHeldPaise)}`);

  // preview settlement leaving 15 July
  const leaveDate = "2026-07-15";
  const s = await previewSettlement(tc.id, leaveDate);
  console.log(`\nSettlement preview (leave ${leaveDate}):`);
  for (const l of s.lines) console.log(`  ${l.kind === "credit" ? "+" : "-"} ${l.label}: ${formatPaise(l.paise)}`);
  console.log(`  pro-rata waiver: ${formatPaise(s.rentWaiverPaise)}`);
  console.log(`  deposit adjust:  ${formatPaise(s.depositAdjustPaise)}`);
  console.log(`  => refund to tenant: ${formatPaise(s.refundToTenantPaise)}`);
  console.log(`  => collect from tenant: ${formatPaise(s.collectFromTenantPaise)}`);

  // commit (mirror the action)
  await db.transaction(async (tx) => {
    if (s.rentWaiverPaise > 0 && s.waiverChargeId) {
      await recordAdjustment({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, txnType: "waiver", amountPaise: s.rentWaiverPaise, chargeIds: [s.waiverChargeId], referenceNote: "pro-rata" }, tx);
    }
    if (s.depositAdjustPaise > 0) {
      const open = await getOpenChargesForTenancy(tc.id);
      await recordAdjustment({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, txnType: "deposit_adjustment", amountPaise: s.depositAdjustPaise, chargeIds: open.map((c) => c.chargeId), referenceNote: "deposit adjust" }, tx);
    }
    if (s.refundToTenantPaise > 0) {
      await recordRefund({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, amountPaise: s.refundToTenantPaise, referenceNote: "settlement refund" }, tx);
    }
    await tx.update(tenancies).set({ status: "moved_out", actualLeaveDate: leaveDate, settledAt: new Date() }).where(eq(tenancies.id, tc.id));
  });

  bal = await getTenancyBalance(tc.id);
  console.log(`\nAfter settlement: outstanding ${formatPaise(bal.outstandingPaise)}, deposit held ${formatPaise(bal.depositHeldPaise)}`);

  // bed status should be vacant again
  const [bs] = await db.select({ status: bedStatusView.status }).from(bedStatusView).where(eq(bedStatusView.bedId, bed.bedId));
  console.log(`Bed status after move-out: ${bs.status} (expect vacant)`);

  await db.delete(tenants).where(and(eq(tenants.id, t.id), eq(tenants.orgId, org.id)));
  console.log("\n(cleaned up)");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
