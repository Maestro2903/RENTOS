/**
 * M4 golden path: create a tenant with dues, mint a payment intent (fake
 * driver), fire the signed synthetic webhook, and confirm the ledger
 * updated + the webhook is idempotent on replay.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import { eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { orgs, tenancies, tenants } from "../src/server/db/schema";
import { listVacantBeds } from "../src/server/services/tenants";
import { postCharge, getTenancyBalance } from "../src/server/services/ledger";
import { createPaymentIntent } from "../src/server/services/payments";
import { signFakeWebhook, getPaymentDriver } from "../src/server/services/payments/driver";
import { formatPaise } from "../src/lib/money";

async function main() {
  console.log("Driver:", getPaymentDriver().isFake ? "fake (no keys)" : "razorpay");

  const [org] = await db.select().from(orgs).where(eq(orgs.slug, "sunrise-demo"));
  const prop = await db.query.properties!.findFirst({
    where: (p, { eq: e }) => e(p.orgId, org.id),
  });
  const vacant = await listVacantBeds(org.id, prop!.id);
  const bed = vacant[0];

  const [t] = await db
    .insert(tenants)
    .values({ orgId: org.id, name: "Pay Test", phone: "+919800009999" })
    .returning();
  const [tc] = await db
    .insert(tenancies)
    .values({
      orgId: org.id,
      propertyId: prop!.id,
      bedId: bed.bedId,
      tenantId: t.id,
      status: "active",
      rentPaise: 900000,
      depositPaise: 1000000,
      doj: "2026-07-01",
    })
    .returning();
  await postCharge({
    orgId: org.id,
    tenancyId: tc.id,
    tenantId: t.id,
    propertyId: prop!.id,
    chargeType: "rent",
    description: "July rent",
    amountPaise: 900000,
    dueDate: "2026-07-01",
    sourceKey: "rent:2026-07-01",
  });

  let bal = await getTenancyBalance(tc.id);
  console.log(`\nDues before pay: ${formatPaise(bal.outstandingPaise)}`);

  // create intent (fake order)
  const intent = await createPaymentIntent({
    orgId: org.id,
    tenancyId: tc.id,
    tenantId: t.id,
    amountPaise: bal.outstandingPaise,
    chargeIds: undefined,
    initiatedBy: "tenant",
  });
  console.log(`Intent order: ${intent.orderId} (fake=${intent.isFake})`);

  // build + sign synthetic webhook, POST to the running server
  const event = {
    event: "payment.captured",
    id: `evt_fake_${intent.orderId.slice(-12)}`,
    payload: {
      payment: {
        entity: {
          id: `pay_fake_${intent.orderId.slice(-12)}`,
          order_id: intent.orderId,
          amount: intent.amountPaise,
          acquirer_data: { upi_transaction_id: "UTRFAKE123" },
        },
      },
    },
  };
  const body = JSON.stringify(event);
  const sig = signFakeWebhook(body);

  const post = () =>
    fetch("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
      body,
    }).then((r) => r.json());

  const r1 = await post();
  console.log("Webhook #1:", JSON.stringify(r1));
  bal = await getTenancyBalance(tc.id);
  console.log(`Dues after webhook: ${formatPaise(bal.outstandingPaise)}`);

  const r2 = await post();
  console.log("Webhook #2 (replay):", JSON.stringify(r2));
  bal = await getTenancyBalance(tc.id);
  console.log(`Dues after replay: ${formatPaise(bal.outstandingPaise)} (should be unchanged)`);

  // cleanup
  await db.delete(tenants).where(eq(tenants.id, t.id));
  console.log("\n(cleaned up)");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
