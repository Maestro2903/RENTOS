/**
 * Deterministic demo fixture: "Sunrise Stays" with a full operating story —
 * two properties, staggered tenants, real dues/payments/defaulters,
 * complaints, leads, announcements, an under-notice tenant and a booked
 * bed. Idempotent: wipes and recreates the demo org each run.
 *
 *   pnpm db:seed
 *
 * Uses the real ledger + rent-engine services (dynamically imported after
 * env loads) so seeded balances are computed exactly like production.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import bcrypt from "bcryptjs";

const DEMO_ORG_SLUG = "sunrise-demo";
export const DEMO_OWNER_EMAIL = "owner@demo.rentos";
export const DEMO_OWNER_PASSWORD = "demo-owner-123";
const DEMO_STAFF_EMAIL = "staff@demo.rentos";
export const DEMO_TENANT_PHONE = "+919876543210";
export const DEMO_TENANT_PIN = "1234";

// Fixed "today" for a stable demo story regardless of wall clock.
const TODAY = "2026-07-07";

const BED_LABELS = "ABCDEF";

type RoomSpec = {
  name: string;
  sharing: number;
  ac: boolean;
  rentRupees: number;
  depositRupees: number;
};

const sunriseFloors: { name: string; rooms: RoomSpec[] }[] = [
  {
    name: "Ground Floor",
    rooms: [
      { name: "101", sharing: 1, ac: true, rentRupees: 14000, depositRupees: 20000 },
      { name: "102", sharing: 1, ac: true, rentRupees: 14000, depositRupees: 20000 },
      { name: "103", sharing: 2, ac: true, rentRupees: 10000, depositRupees: 15000 },
      { name: "104", sharing: 2, ac: false, rentRupees: 8500, depositRupees: 12000 },
      { name: "105", sharing: 3, ac: false, rentRupees: 7000, depositRupees: 10000 },
    ],
  },
  {
    name: "First Floor",
    rooms: [
      { name: "201", sharing: 1, ac: true, rentRupees: 14500, depositRupees: 20000 },
      { name: "202", sharing: 2, ac: true, rentRupees: 10500, depositRupees: 15000 },
      { name: "203", sharing: 2, ac: true, rentRupees: 10500, depositRupees: 15000 },
      { name: "204", sharing: 3, ac: false, rentRupees: 7200, depositRupees: 10000 },
      { name: "205", sharing: 3, ac: false, rentRupees: 7200, depositRupees: 10000 },
    ],
  },
  {
    name: "Second Floor",
    rooms: [
      { name: "301", sharing: 1, ac: false, rentRupees: 12000, depositRupees: 18000 },
      { name: "302", sharing: 2, ac: true, rentRupees: 11000, depositRupees: 15000 },
      { name: "303", sharing: 3, ac: false, rentRupees: 7500, depositRupees: 10000 },
      { name: "304", sharing: 4, ac: false, rentRupees: 6500, depositRupees: 8000 },
    ],
  },
];

const annexeFloors: { name: string; rooms: RoomSpec[] }[] = [
  {
    name: "Ground Floor",
    rooms: [
      { name: "A1", sharing: 2, ac: false, rentRupees: 8000, depositRupees: 10000 },
      { name: "A2", sharing: 2, ac: false, rentRupees: 8000, depositRupees: 10000 },
      { name: "A3", sharing: 2, ac: true, rentRupees: 9500, depositRupees: 12000 },
    ],
  },
  {
    name: "First Floor",
    rooms: [
      { name: "B1", sharing: 2, ac: false, rentRupees: 8200, depositRupees: 10000 },
      { name: "B2", sharing: 1, ac: true, rentRupees: 13000, depositRupees: 18000 },
      { name: "B3", sharing: 1, ac: false, rentRupees: 11000, depositRupees: 15000 },
    ],
  },
];

// Indian names for demo tenants (deterministic).
const NAMES = [
  "Aarav Sharma", "Priya Nair", "Rohan Mehta", "Sneha Reddy", "Vikram Singh",
  "Ananya Iyer", "Karan Malhotra", "Divya Menon", "Arjun Kapoor", "Nisha Gupta",
  "Rahul Verma", "Pooja Desai", "Aditya Rao", "Meera Joshi", "Siddharth Bose",
  "Kavya Pillai", "Manish Agarwal", "Tanvi Shah", "Harsh Patel", "Ritika Sen",
];

async function main() {
  // Dynamic imports AFTER env is loaded so the shared db initializes right.
  const { db } = await import("./index");
  const schema = await import("./schema");
  const { postCharge, recordPayment } = await import(
    "../services/ledger"
  );
  const { firstRentPeriod } = await import(
    "../services/rent-engine/cycles"
  );
  const { runRentEngine } = await import("../services/rent-engine/post");
  const { nextCounter } = await import("../services/counters");
  const { presetFor, PERM_MODULES } = await import("../authz/permissions");
  const { eq, inArray } = await import("drizzle-orm");

  const {
    users, orgs, orgMemberships, memberPermissions, properties, propertySettings,
    floors, rooms, beds, tenants, tenancies, tickets, ticketEvents,
    announcements, leads,
  } = schema;

  // ---- wipe previous demo ----
  const existing = await db.select({ id: orgs.id }).from(orgs).where(eq(orgs.slug, DEMO_ORG_SLUG));
  if (existing[0]) await db.delete(orgs).where(eq(orgs.id, existing[0].id));
  await db.delete(users).where(inArray(users.email, [DEMO_OWNER_EMAIL, DEMO_STAFF_EMAIL]));

  const [org] = await db.insert(orgs).values({ name: "Sunrise Stays", slug: DEMO_ORG_SLUG }).returning();
  const [owner] = await db
    .insert(users)
    .values({
      name: "Ravi Kumar",
      email: DEMO_OWNER_EMAIL,
      phone: "+919876500001",
      passwordHash: await bcrypt.hash(DEMO_OWNER_PASSWORD, 10),
    })
    .returning();
  const [membership] = await db
    .insert(orgMemberships)
    .values({ orgId: org.id, userId: owner.id, role: "owner" })
    .returning();

  // A demo staff member (caretaker) with staff-preset permissions.
  const [staffUser] = await db
    .insert(users)
    .values({
      name: "Suresh Kumar",
      email: DEMO_STAFF_EMAIL,
      phone: "+919876500002",
      passwordHash: await bcrypt.hash("demo-staff-123", 10),
    })
    .returning();
  const [staffMembership] = await db
    .insert(orgMemberships)
    .values({
      orgId: org.id,
      userId: staffUser.id,
      role: "staff",
      designation: "Caretaker",
    })
    .returning();
  const staffPreset = presetFor("staff");
  await db.insert(memberPermissions).values(
    PERM_MODULES.map((module) => ({
      orgId: org.id,
      membershipId: staffMembership.id,
      module,
      canView: staffPreset[module].canView,
      canAdd: staffPreset[module].canAdd,
      canEdit: staffPreset[module].canEdit,
      canRemove: staffPreset[module].canRemove,
    })),
  );

  async function createProperty(
    name: string,
    city: string,
    floorSpecs: { name: string; rooms: RoomSpec[] }[],
  ) {
    const [property] = await db
      .insert(properties)
      .values({ orgId: org.id, name, propertyType: "pg", addressLine: "12, 5th Cross, Koramangala", city, pincode: "560034" })
      .returning();
    await db.insert(propertySettings).values({
      orgId: org.id, propertyId: property.id,
      lateFineEnabled: true, lateFinePaisePerDay: 5000, gracePeriodDays: 3,
      gstin: "29ABCDE1234F1Z5",
    });
    const bedRows: { id: string; roomName: string; rentRupees: number; depositRupees: number }[] = [];
    for (const [i, fspec] of floorSpecs.entries()) {
      const [floor] = await db.insert(floors).values({ orgId: org.id, propertyId: property.id, name: fspec.name, sortOrder: i }).returning();
      for (const rspec of fspec.rooms) {
        const [room] = await db.insert(rooms).values({
          orgId: org.id, propertyId: property.id, floorId: floor.id, name: rspec.name,
          sharingType: rspec.sharing, hasAc: rspec.ac,
          monthlyRentPaise: rspec.rentRupees * 100, depositPaise: rspec.depositRupees * 100,
        }).returning();
        const inserted = await db.insert(beds).values(
          Array.from({ length: rspec.sharing }, (_, b) => ({
            orgId: org.id, propertyId: property.id, roomId: room.id, label: `${rspec.name}-${BED_LABELS[b]}`,
          })),
        ).returning({ id: beds.id });
        for (const b of inserted)
          bedRows.push({ id: b.id, roomName: rspec.name, rentRupees: rspec.rentRupees, depositRupees: rspec.depositRupees });
      }
    }
    return { property, bedRows };
  }

  const sunrise = await createProperty("Sunrise PG", "Bengaluru", sunriseFloors);
  const annexe = await createProperty("Sunrise Annexe", "Bengaluru", annexeFloors);

  // ---- tenants + tenancies + ledger ----
  // Fill ~70% of Sunrise beds with staggered DOJs; leave some vacant.
  let nameIdx = 0;
  const doPin = await bcrypt.hash(DEMO_TENANT_PIN, 10);

  async function addTenant(
    property: typeof sunrise.property,
    bed: (typeof sunrise.bedRows)[number],
    doj: string,
    opts: { pay: "full" | "partial" | "none"; phone?: string; underNotice?: boolean; kyc?: "verified" | "pending" | "not_started" } = { pay: "full" },
  ) {
    const name = NAMES[nameIdx++ % NAMES.length];
    const [t] = await db.insert(tenants).values({
      orgId: org.id, name,
      phone: opts.phone ?? `+9198765${String(43000 + nameIdx).slice(0, 5)}`,
      pinHash: opts.phone ? doPin : null,
      kycStatus: opts.kyc ?? "verified",
      agreementStatus: "signed",
      guardianName: "Parent " + name.split(" ")[1],
      guardianPhone: "+919000000000",
      occupation: "Software Engineer",
    }).returning();
    const [tc] = await db.insert(tenancies).values({
      orgId: org.id, propertyId: property.id, bedId: bed.id, tenantId: t.id,
      status: "active", rentPaise: bed.rentRupees * 100, depositPaise: bed.depositRupees * 100,
      rentCycleType: "month_start", doj,
      noticeDate: opts.underNotice ? "2026-07-01" : null,
      expectedLeaveDate: opts.underNotice ? "2026-07-31" : null,
      createdByMembershipId: membership.id,
    }).returning();

    // deposit + first (prorated) rent
    await postCharge({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, propertyId: property.id, chargeType: "security_deposit", description: "Security deposit", amountPaise: bed.depositRupees * 100, dueDate: doj, sourceKey: "deposit", createdByMembershipId: membership.id });
    const period = firstRentPeriod(doj, "month_start", bed.rentRupees * 100);
    await postCharge({ orgId: org.id, tenancyId: tc.id, tenantId: t.id, propertyId: property.id, chargeType: "rent", description: period.prorated ? "Rent (pro-rated)" : "Rent", amountPaise: period.amountPaise, dueDate: period.periodStart, periodStart: period.periodStart, periodEnd: period.periodEnd, source: "rent_engine", sourceKey: period.sourceKey, createdByMembershipId: membership.id });

    return { tenantId: t.id, tenancyId: tc.id, name };
  }

  // The demo tenant (logs into portal): partially paid, has dues.
  const demoTenant = await addTenant(sunrise.property, sunrise.bedRows[2], "2026-05-10", { pay: "partial", phone: DEMO_TENANT_PHONE, kyc: "verified" });

  // Staggered tenants across ~20 beds
  const payPlan: Array<"full" | "partial" | "none"> = [
    "full", "full", "none", "full", "partial", "full", "none", "full", "full",
    "none", "full", "partial", "full", "full", "none", "full", "full", "full",
  ];
  const dojPlan = [
    "2026-01-15", "2026-02-01", "2026-02-20", "2026-03-05", "2026-03-18",
    "2026-04-01", "2026-04-12", "2026-04-25", "2026-05-01", "2026-05-15",
    "2026-06-01", "2026-06-10", "2026-06-20", "2026-01-05", "2026-02-14",
    "2026-03-22", "2026-04-08", "2026-05-20",
  ];
  const seededTenancies: { tenancyId: string; tenantId: string; name: string; pay: "full" | "partial" | "none" }[] = [];
  let planIdx = 0;
  for (let i = 3; i < sunrise.bedRows.length && planIdx < payPlan.length; i++) {
    // leave beds 28,29 (last two) vacant for "booked" + vacancy story
    if (i >= sunrise.bedRows.length - 2) break;
    const underNotice = planIdx === 5; // one tenant under notice
    const r = await addTenant(sunrise.property, sunrise.bedRows[i], dojPlan[planIdx], {
      pay: payPlan[planIdx],
      underNotice,
    });
    seededTenancies.push({ ...r, pay: payPlan[planIdx] });
    planIdx++;
  }

  // A few tenants in the annexe
  for (let i = 0; i < 5; i++) {
    const r = await addTenant(annexe.property, annexe.bedRows[i], dojPlan[i], { pay: i % 2 === 0 ? "full" : "none" });
    seededTenancies.push({ ...r, pay: i % 2 === 0 ? "full" : "none" });
  }

  // ---- run the rent engine to catch up recurring rent + late fines ----
  await runRentEngine(org.id, { asOf: TODAY });

  // ---- settle payments per plan (after all rent is posted) ----
  const { getTenancyBalance } = await import("../services/ledger");
  const { getOpenChargesForTenancy } = await import("../services/dues");

  async function pay(tenancyId: string, tenantId: string, mode: "full" | "partial") {
    const bal = await getTenancyBalance(tenancyId);
    if (bal.outstandingPaise <= 0) return;
    const amount = mode === "full" ? bal.outstandingPaise : Math.round(bal.outstandingPaise * 0.5);
    if (amount <= 0) return;
    await recordPayment({ orgId: org.id, tenancyId, tenantId, amountPaise: amount, paymentMode: "cash", collectedByMembershipId: membership.id });
  }

  await pay(demoTenant.tenancyId, demoTenant.tenantId, "partial");
  for (const s of seededTenancies) {
    if (s.pay === "full") await pay(s.tenancyId, s.tenantId, "full");
    else if (s.pay === "partial") await pay(s.tenancyId, s.tenantId, "partial");
  }
  void getOpenChargesForTenancy;

  // block two beds for repairs
  await db.update(beds).set({ isDisabled: true }).where(eq(beds.id, sunrise.bedRows[sunrise.bedRows.length - 1].id));

  // ---- complaints ----
  const c1 = await nextCounter(org.id, "complaint");
  const [tk1] = await db.insert(tickets).values({
    orgId: org.id, propertyId: sunrise.property.id, tenantId: demoTenant.tenantId,
    code: c1, title: "Geyser not heating", category: "Appliances", location: "room",
    priority: "urgent", status: "open", createdByType: "tenant",
  }).returning();
  await db.insert(ticketEvents).values({ orgId: org.id, ticketId: tk1.id, eventType: "created", actor: demoTenant.name });

  const c2 = await nextCounter(org.id, "complaint");
  const [tk2] = await db.insert(tickets).values({
    orgId: org.id, propertyId: sunrise.property.id, tenantId: seededTenancies[0].tenantId,
    code: c2, title: "WiFi slow on 2nd floor", category: "Internet", location: "common_area",
    priority: "normal", status: "in_progress", assignedToName: "Suresh (caretaker)", createdByType: "tenant",
  }).returning();
  await db.insert(ticketEvents).values({ orgId: org.id, ticketId: tk2.id, eventType: "assignment", actor: "Ravi Kumar", data: { assignedTo: "Suresh (caretaker)" } });

  const c3 = await nextCounter(org.id, "complaint");
  const [tk3] = await db.insert(tickets).values({
    orgId: org.id, propertyId: sunrise.property.id, tenantId: seededTenancies[1].tenantId,
    code: c3, title: "Leaking tap fixed", category: "Plumbing", location: "room",
    priority: "normal", status: "resolved", assignedToName: "Suresh (caretaker)",
    rating: 5, resolvedAt: new Date("2026-07-03"), createdByType: "tenant",
  }).returning();
  await db.insert(ticketEvents).values({ orgId: org.id, ticketId: tk3.id, eventType: "status_change", actor: "Ravi Kumar", data: { status: "resolved" } });

  // ---- announcements ----
  await db.insert(announcements).values([
    { orgId: org.id, propertyId: sunrise.property.id, title: "Water tank cleaning", body: "Water supply will be off on Sunday 10am–1pm for tank cleaning. Please store water.", createdByMembershipId: membership.id },
    { orgId: org.id, propertyId: sunrise.property.id, title: "New washing machine", body: "A new washing machine has been installed on the ground floor. ₹20 per wash via UPI.", createdByMembershipId: membership.id },
  ]);

  // ---- leads ----
  await db.insert(leads).values([
    { orgId: org.id, propertyId: sunrise.property.id, name: "Aditya Nanda", phone: "+919812300011", source: "Walk-in", expectedDoj: "2026-07-15", note: "Wants single AC room", status: "visit_planned", createdByMembershipId: membership.id },
    { orgId: org.id, propertyId: sunrise.property.id, name: "Sana Khan", phone: "+919812300022", source: "WhatsApp", expectedDoj: "2026-07-20", note: "Double sharing, non-AC", status: "booked", tokenPaise: 200000, bedId: sunrise.bedRows[sunrise.bedRows.length - 2].id, createdByMembershipId: membership.id },
    { orgId: org.id, propertyId: sunrise.property.id, name: "Deepak Rao", phone: "+919812300033", source: "Justdial", expectedDoj: "2026-08-01", note: "", status: "new", createdByMembershipId: membership.id },
    { orgId: org.id, propertyId: sunrise.property.id, name: "Leela Menon", phone: "+919812300044", source: "Referral", note: "Chose another PG", status: "lost", createdByMembershipId: membership.id },
  ]);

  // book a bed via the "booked" lead → create a booking tenancy so it shows as Booked
  const bookedBed = sunrise.bedRows[sunrise.bedRows.length - 2];
  const [bookTenant] = await db.insert(tenants).values({ orgId: org.id, name: "Sana Khan", phone: "+919812300022" }).returning();
  await db.insert(tenancies).values({
    orgId: org.id, propertyId: sunrise.property.id, bedId: bookedBed.id, tenantId: bookTenant.id,
    status: "booking", rentPaise: bookedBed.rentRupees * 100, depositPaise: bookedBed.depositRupees * 100,
    rentCycleType: "month_start", doj: "2026-07-20", bookingTokenPaise: 200000,
  });

  const totalBeds = sunrise.bedRows.length + annexe.bedRows.length;
  console.log("Seeded demo org 'Sunrise Stays':");
  console.log(`  Properties: Sunrise PG (${sunrise.bedRows.length} beds) + Sunrise Annexe (${annexe.bedRows.length} beds) = ${totalBeds}`);
  console.log(`  Tenants seeded: ${seededTenancies.length + 1} + 1 booking`);
  console.log("");
  console.log("Owner login:");
  console.log(`  email:    ${DEMO_OWNER_EMAIL}`);
  console.log(`  password: ${DEMO_OWNER_PASSWORD}`);
  console.log("Staff login (limited permissions):");
  console.log(`  email:    staff@demo.rentos`);
  console.log(`  password: demo-staff-123`);
  console.log("Tenant portal login:");
  console.log(`  phone: ${DEMO_TENANT_PHONE}  pin: ${DEMO_TENANT_PIN}`);

  await (await import("./index")).db.$client.end?.();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
