import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { orgs, orgMemberships } from "./auth";
import { properties, tenancies, tenants } from "./inventory";
import { chargeType, paymentMode, txnType } from "./enums";

/**
 * A charge is money owed by a tenant (rent, deposit, fine, utility…).
 * Append-only: never mutated except to void. Balance is derived from
 * allocations, never stored. The unique (tenancy, type, source_key) index
 * is the idempotency backbone — the rent/fine engines write deterministic
 * source keys so re-running a job can never create a duplicate charge.
 */
export const charges = pgTable(
  "charges",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    tenancyId: uuid("tenancy_id")
      .notNull()
      .references(() => tenancies.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    chargeType: chargeType("charge_type").notNull(),
    description: text("description").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    dueDate: date("due_date").notNull(),
    source: text("source").notNull().default("manual"),
    sourceKey: text("source_key"),
    createdByMembershipId: uuid("created_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("charges_tenancy_idx").on(t.tenancyId),
    index("charges_org_idx").on(t.orgId),
    index("charges_property_idx").on(t.propertyId),
    index("charges_due_date_idx").on(t.dueDate),
    uniqueIndex("charges_source_key_uq").on(
      t.tenancyId,
      t.chargeType,
      t.sourceKey,
    ),
    check("charges_amount_positive", sql`${t.amountPaise} > 0`),
  ],
);

/**
 * A ledger transaction moves value: a payment (money in), refund (money
 * out), discount/waiver (reduces a charge, no money), or deposit
 * adjustment (spends held deposit against a charge). Edits/deletes void
 * the row rather than UPDATE, keeping the passbook auditable.
 */
export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    tenancyId: uuid("tenancy_id")
      .notNull()
      .references(() => tenancies.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    txnType: txnType("txn_type").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paymentMode: paymentMode("payment_mode"),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    collectedByMembershipId: uuid("collected_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpayOrderId: text("razorpay_order_id"),
    utr: text("utr"),
    receiptNo: bigint("receipt_no", { mode: "number" }),
    referenceNote: text("reference_note"),
    discountValidUntil: date("discount_valid_until"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedByMembershipId: uuid("voided_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("ledger_txn_tenancy_idx").on(t.tenancyId),
    index("ledger_txn_org_idx").on(t.orgId),
    index("ledger_txn_received_idx").on(t.receivedAt),
    uniqueIndex("ledger_txn_razorpay_payment_uq").on(t.razorpayPaymentId),
    check("ledger_txn_amount_positive", sql`${t.amountPaise} > 0`),
  ],
);

/**
 * Links a transaction to the charge(s) it settles. Many-to-many so a
 * single payment can clear several dues (partial payments) and a charge
 * can be settled by several payments over time.
 */
export const chargeAllocations = pgTable(
  "charge_allocations",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    txnId: uuid("txn_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "cascade" }),
    chargeId: uuid("charge_id")
      .notNull()
      .references(() => charges.id, { onDelete: "cascade" }),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("charge_alloc_txn_charge_uq").on(t.txnId, t.chargeId),
    index("charge_alloc_charge_idx").on(t.chargeId),
    check("charge_alloc_amount_positive", sql`${t.amountPaise} > 0`),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    description: text("description"),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paidBy: text("paid_by"),
    vendor: text("vendor"),
    expenseDate: date("expense_date").notNull(),
    createdByMembershipId: uuid("created_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("expenses_property_idx").on(t.propertyId),
    index("expenses_date_idx").on(t.expenseDate),
  ],
);

/** Per-org monotonic counters (receipt numbers). Row-locked on increment. */
export const orgCounters = pgTable(
  "org_counters",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    value: bigint("value", { mode: "number" }).notNull().default(0),
  },
  (t) => [uniqueIndex("org_counters_pk").on(t.orgId, t.name)],
);

/** Uploaded files: tenant KYC docs, signed agreements, property photos. */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    ownerType: text("owner_type").notNull(),
    ownerId: uuid("owner_id").notNull(),
    docType: text("doc_type").notNull(),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    fileName: text("file_name"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("documents_owner_idx").on(t.ownerType, t.ownerId)],
);
