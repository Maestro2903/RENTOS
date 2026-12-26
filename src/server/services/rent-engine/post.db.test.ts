import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  floors,
  orgs,
  properties,
  propertySettings,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import { getTenancyBalance } from "@/server/services/ledger";
import { postDueRent, postLateFines, runRentEngine } from "./post";

let orgId: string;
let propertyId: string;
let bedId: string;
let tenancyId: string;

beforeAll(async () => {
  const [org] = await db
    .insert(orgs)
    .values({ name: "Rent Engine Org", slug: `rent-eng-${Date.now()}` })
    .returning();
  orgId = org.id;
  const [p] = await db
    .insert(properties)
    .values({ orgId, name: "P", propertyType: "pg" })
    .returning();
  propertyId = p.id;
  await db.insert(propertySettings).values({
    orgId,
    propertyId,
    rentCycleType: "month_start",
    lateFineEnabled: true,
    lateFinePaisePerDay: 5000, // ₹50/day
    gracePeriodDays: 3,
  });
  const [f] = await db
    .insert(floors)
    .values({ orgId, propertyId, name: "G", sortOrder: 0 })
    .returning();
  const [r] = await db
    .insert(rooms)
    .values({ orgId, propertyId, floorId: f.id, name: "1", sharingType: 1 })
    .returning();
  const [b] = await db
    .insert(beds)
    .values({ orgId, propertyId, roomId: r.id, label: "1-A" })
    .returning();
  bedId = b.id;
  const [t] = await db
    .insert(tenants)
    .values({ orgId, name: "RE Tenant", phone: `+91${String(Date.now()).slice(-10)}` })
    .returning();
  const [tc] = await db
    .insert(tenancies)
    .values({
      orgId,
      propertyId,
      bedId,
      tenantId: t.id,
      status: "active",
      rentPaise: 1000000, // ₹10,000
      rentCycleType: "month_start",
      doj: "2026-01-01",
    })
    .returning();
  tenancyId = tc.id;
});

afterAll(async () => {
  await db.delete(orgs).where(eq(orgs.id, orgId));
});

describe("rent engine posting", () => {
  it("catches up across missed months and is idempotent", async () => {
    // As of 15 Mar 2026, Jan + Feb + Mar rent should exist (3 charges).
    const res1 = await postDueRent(orgId, { asOf: "2026-03-15" });
    expect(res1.rentChargesPosted).toBe(3);

    const bal = await getTenancyBalance(tenancyId);
    expect(bal.outstandingPaise).toBe(3000000);

    // Re-run same day → no new charges (idempotent)
    const res2 = await postDueRent(orgId, { asOf: "2026-03-15" });
    expect(res2.rentChargesPosted).toBe(0);

    // Advance to April → one more period
    const res3 = await postDueRent(orgId, { asOf: "2026-04-02" });
    expect(res3.rentChargesPosted).toBe(1);
  });

  it("posts one late fine per overdue day past grace, idempotently", async () => {
    // Jan rent due 2026-01-01, grace 3 days → grace ends 2026-01-04.
    // As of 2026-01-10: overdue days = 5th..10th = 6 days → 6 fines
    // BUT other months' rent is also overdue by this asOf; scope check:
    // run only counts fines for charges past grace as of asOf.
    const fresh = await freshTenancyOrg();
    await postDueRent(fresh.orgId, { asOf: "2026-01-10" }); // Jan rent
    const posted = await postLateFines(fresh.orgId, { asOf: "2026-01-10" });
    // Jan rent (₹10k) overdue → 6 daily fines of ₹50
    expect(posted).toBe(6);
    const bal = await getTenancyBalance(fresh.tenancyId);
    // 10,000 rent + 6*50 fines = 10,300
    expect(bal.outstandingPaise).toBe(1000000 + 6 * 5000);

    // Re-run same asOf → idempotent
    const again = await postLateFines(fresh.orgId, { asOf: "2026-01-10" });
    expect(again).toBe(0);

    await db.delete(orgs).where(eq(orgs.id, fresh.orgId));
  });

  it("runRentEngine returns combined counts", async () => {
    const fresh = await freshTenancyOrg();
    const res = await runRentEngine(fresh.orgId, { asOf: "2026-01-10" });
    expect(res.rentChargesPosted).toBe(1); // Jan rent
    expect(res.lateFinesPosted).toBe(6);
    await db.delete(orgs).where(eq(orgs.id, fresh.orgId));
  });
});

async function freshTenancyOrg() {
  const [org] = await db
    .insert(orgs)
    .values({ name: "F", slug: `re-fresh-${Date.now()}-${Math.floor(performance.now())}` })
    .returning();
  const [p] = await db
    .insert(properties)
    .values({ orgId: org.id, name: "P", propertyType: "pg" })
    .returning();
  await db.insert(propertySettings).values({
    orgId: org.id,
    propertyId: p.id,
    lateFineEnabled: true,
    lateFinePaisePerDay: 5000,
    gracePeriodDays: 3,
  });
  const [f] = await db
    .insert(floors)
    .values({ orgId: org.id, propertyId: p.id, name: "G", sortOrder: 0 })
    .returning();
  const [r] = await db
    .insert(rooms)
    .values({ orgId: org.id, propertyId: p.id, floorId: f.id, name: "1", sharingType: 1 })
    .returning();
  const [b] = await db
    .insert(beds)
    .values({ orgId: org.id, propertyId: p.id, roomId: r.id, label: "1-A" })
    .returning();
  const [t] = await db
    .insert(tenants)
    .values({ orgId: org.id, name: "T", phone: `+91${String(Date.now()).slice(-9)}${Math.floor(Math.random() * 9)}` })
    .returning();
  const [tc] = await db
    .insert(tenancies)
    .values({
      orgId: org.id,
      propertyId: p.id,
      bedId: b.id,
      tenantId: t.id,
      status: "active",
      rentPaise: 1000000,
      rentCycleType: "month_start",
      doj: "2026-01-01",
    })
    .returning();
  return { orgId: org.id, tenancyId: tc.id, tenantId: t.id };
}
