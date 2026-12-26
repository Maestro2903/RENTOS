import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  charges,
  floors,
  orgs,
  properties,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import {
  getTenancyBalance,
  postCharge,
  recordAdjustment,
  recordPayment,
  voidTransaction,
} from "./index";

let orgId: string;
let propertyId: string;
let bedId: string;
let tenantId: string;
let tenancyId: string;

async function moveInTenant(rentPaise: number, doj: string) {
  const [t] = await db
    .insert(tenants)
    .values({
      orgId,
      name: "Test Tenant",
      phone: `+91${String(Date.now()).slice(-10)}`,
    })
    .returning();
  const [tc] = await db
    .insert(tenancies)
    .values({ orgId, propertyId, bedId, tenantId: t.id, rentPaise, doj })
    .returning();
  return { tenantId: t.id, tenancyId: tc.id };
}

async function chargeIdBySourceKey(key: string): Promise<string> {
  const [row] = await db
    .select({ id: charges.id })
    .from(charges)
    .where(and(eq(charges.sourceKey, key), eq(charges.orgId, orgId)));
  return row.id;
}

beforeAll(async () => {
  const [org] = await db
    .insert(orgs)
    .values({ name: "Ledger Test Org", slug: `ledger-test-${Date.now()}` })
    .returning();
  orgId = org.id;
  const [p] = await db
    .insert(properties)
    .values({ orgId, name: "Test P", propertyType: "pg" })
    .returning();
  propertyId = p.id;
  const [f] = await db
    .insert(floors)
    .values({ orgId, propertyId, name: "G", sortOrder: 0 })
    .returning();
  const [r] = await db
    .insert(rooms)
    .values({ orgId, propertyId, floorId: f.id, name: "101", sharingType: 1 })
    .returning();
  const [b] = await db
    .insert(beds)
    .values({ orgId, propertyId, roomId: r.id, label: "101-A" })
    .returning();
  bedId = b.id;
  const fresh = await moveInTenant(1000000, "2026-01-01");
  tenantId = fresh.tenantId;
  tenancyId = fresh.tenancyId;
});

afterAll(async () => {
  await db.delete(orgs).where(eq(orgs.id, orgId));
});

describe("ledger service (DB-backed)", () => {
  it("posts deposit + rent and computes outstanding", async () => {
    await postCharge({
      orgId,
      tenancyId,
      tenantId,
      propertyId,
      chargeType: "security_deposit",
      description: "Security deposit",
      amountPaise: 1500000,
      dueDate: "2026-01-01",
      sourceKey: "deposit",
    });
    await postCharge({
      orgId,
      tenancyId,
      tenantId,
      propertyId,
      chargeType: "rent",
      description: "Jan 2026 rent",
      amountPaise: 1000000,
      dueDate: "2026-01-01",
      sourceKey: "rent:2026-01-01",
    });

    const bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(2500000);
    expect(bal.advancePaise).toBe(0);
    expect(bal.depositHeldPaise).toBe(0);
  });

  it("is idempotent on duplicate sourceKey", async () => {
    const dup = await postCharge({
      orgId,
      tenancyId,
      tenantId,
      propertyId,
      chargeType: "rent",
      description: "Jan 2026 rent (dup)",
      amountPaise: 1000000,
      dueDate: "2026-01-01",
      sourceKey: "rent:2026-01-01",
    });
    expect(dup).toBeNull();
    const bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(2500000);
  });

  it("records a partial payment allocated FIFO (deposit created first)", async () => {
    await recordPayment({
      orgId,
      tenancyId,
      tenantId,
      amountPaise: 1500000,
      paymentMode: "cash",
    });
    const bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(1000000);
    expect(bal.depositHeldPaise).toBe(1500000);
    expect(bal.advancePaise).toBe(0);
  });

  it("overpayment becomes advance and auto-consumes the next charge", async () => {
    await recordPayment({
      orgId,
      tenancyId,
      tenantId,
      amountPaise: 1200000,
      paymentMode: "upi_manual",
    });
    let bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(0);
    expect(bal.advancePaise).toBe(200000);

    await postCharge({
      orgId,
      tenancyId,
      tenantId,
      propertyId,
      chargeType: "rent",
      description: "Feb 2026 rent",
      amountPaise: 1000000,
      dueDate: "2026-02-01",
      sourceKey: "rent:2026-02-01",
    });
    bal = await getTenancyBalance(tenancyId);
    expect(bal.advancePaise).toBe(0);
    expect(bal.outstandingPaise).toBe(800000);
  });

  it("adjust-from-deposit clears dues and reduces deposit held", async () => {
    const feb = await chargeIdBySourceKey("rent:2026-02-01");
    await recordAdjustment({
      orgId,
      tenancyId,
      tenantId,
      txnType: "deposit_adjustment",
      amountPaise: 800000,
      chargeIds: [feb],
    });
    const bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(0);
    expect(bal.depositHeldPaise).toBe(700000);
  });

  it("voiding a payment restores the outstanding balance", async () => {
    // free the bed, move a new tenant in
    await db
      .update(tenancies)
      .set({ status: "moved_out" })
      .where(eq(tenancies.id, tenancyId));
    const second = await moveInTenant(500000, "2026-03-01");

    await postCharge({
      orgId,
      tenancyId: second.tenancyId,
      tenantId: second.tenantId,
      propertyId,
      chargeType: "rent",
      description: "Mar rent",
      amountPaise: 500000,
      dueDate: "2026-03-01",
      sourceKey: "rent:2026-03-01",
    });
    const pay = await recordPayment({
      orgId,
      tenancyId: second.tenancyId,
      tenantId: second.tenantId,
      amountPaise: 500000,
      paymentMode: "cash",
    });
    let bal = await getTenancyBalance(second.tenancyId);
    expect(bal.outstandingPaise).toBe(0);

    await voidTransaction(orgId, pay.txnId, "recorded by mistake");
    bal = await getTenancyBalance(second.tenancyId);
    expect(bal.outstandingPaise).toBe(500000);
  });
});
