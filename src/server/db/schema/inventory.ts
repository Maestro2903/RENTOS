import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { orgs, orgMemberships } from "./auth";
import {
  agreementStatus,
  kycStatus,
  policeVerificationStatus,
  rentCycleType,
  tenancyStatus,
} from "./enums";

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    propertyType: text("property_type").notNull().default("pg"),
    addressLine: text("address_line"),
    city: text("city"),
    pincode: text("pincode"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("properties_org_idx").on(t.orgId)],
);

export const propertySettings = pgTable(
  "property_settings",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    rentCycleType: rentCycleType("rent_cycle_type")
      .notNull()
      .default("month_start"),
    gracePeriodDays: integer("grace_period_days").notNull().default(3),
    lateFineEnabled: boolean("late_fine_enabled").notNull().default(false),
    lateFinePaisePerDay: bigint("late_fine_paise_per_day", { mode: "number" })
      .notNull()
      .default(0),
    noticePeriodDays: integer("notice_period_days").notNull().default(30),
    onlinePaymentsEnabled: boolean("online_payments_enabled")
      .notNull()
      .default(true),
    cashPaymentsEnabled: boolean("cash_payments_enabled")
      .notNull()
      .default(true),
    partialPaymentsAllowed: boolean("partial_payments_allowed")
      .notNull()
      .default(true),
    gstin: text("gstin"),
    receiptTerms: text("receipt_terms"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("property_settings_property_uq").on(t.propertyId)],
);

export const floors = pgTable(
  "floors",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("floors_property_idx").on(t.propertyId)],
);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    floorId: uuid("floor_id")
      .notNull()
      .references(() => floors.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sharingType: integer("sharing_type").notNull().default(1),
    hasAc: boolean("has_ac").notNull().default(false),
    monthlyRentPaise: bigint("monthly_rent_paise", { mode: "number" })
      .notNull()
      .default(0),
    depositPaise: bigint("deposit_paise", { mode: "number" })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("rooms_property_idx").on(t.propertyId),
    index("rooms_floor_idx").on(t.floorId),
  ],
);

export const beds = pgTable(
  "beds",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    monthlyRentPaise: bigint("monthly_rent_paise", { mode: "number" }),
    depositPaise: bigint("deposit_paise", { mode: "number" }),
    isDisabled: boolean("is_disabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("beds_room_idx").on(t.roomId),
    index("beds_property_idx").on(t.propertyId),
  ],
);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    photoUrl: text("photo_url"),
    guardianName: text("guardian_name"),
    guardianPhone: text("guardian_phone"),
    permanentAddress: text("permanent_address"),
    occupation: text("occupation"),
    notes: text("notes"),
    kycStatus: kycStatus("kyc_status").notNull().default("not_started"),
    kycRejectReason: text("kyc_reject_reason"),
    agreementStatus: agreementStatus("agreement_status")
      .notNull()
      .default("not_started"),
    policeVerificationStatus: policeVerificationStatus(
      "police_verification_status",
    )
      .notNull()
      .default("not_started"),
    pinHash: text("pin_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("tenants_org_idx").on(t.orgId),
    uniqueIndex("tenants_org_phone_uq").on(t.orgId, t.phone),
  ],
);

export const tenancies = pgTable(
  "tenancies",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    bedId: uuid("bed_id")
      .notNull()
      .references(() => beds.id, { onDelete: "restrict" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    status: tenancyStatus("status").notNull().default("active"),
    rentPaise: bigint("rent_paise", { mode: "number" }).notNull(),
    depositPaise: bigint("deposit_paise", { mode: "number" })
      .notNull()
      .default(0),
    // Rent terms snapshot — copied from property settings at move-in so
    // later settings changes never rewrite an existing stay's billing.
    rentCycleType: rentCycleType("rent_cycle_type")
      .notNull()
      .default("month_start"),
    lateFineEnabled: boolean("late_fine_enabled").notNull().default(true),
    doj: date("doj").notNull(),
    noticeDate: date("notice_date"),
    expectedLeaveDate: date("expected_leave_date"),
    actualLeaveDate: date("actual_leave_date"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    bookingTokenPaise: bigint("booking_token_paise", { mode: "number" }),
    onboardingToken: text("onboarding_token"),
    createdByMembershipId: uuid("created_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("tenancies_org_idx").on(t.orgId),
    index("tenancies_property_idx").on(t.propertyId),
    index("tenancies_tenant_idx").on(t.tenantId),
    index("tenancies_bed_idx").on(t.bedId),
    // The invariants that make derived bed status sound:
    uniqueIndex("tenancies_one_active_per_bed_uq")
      .on(t.bedId)
      .where(sql`status = 'active'`),
    uniqueIndex("tenancies_one_booking_per_bed_uq")
      .on(t.bedId)
      .where(sql`status = 'booking'`),
  ],
);

export type BedStatus =
  | "occupied"
  | "vacant"
  | "booked"
  | "under_notice"
  | "under_notice_with_booking"
  | "disabled";
