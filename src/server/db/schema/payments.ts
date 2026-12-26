import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { orgs } from "./auth";
import { tenancies, tenants } from "./inventory";

/**
 * A payment attempt through the gateway. Carries `initiatedBy` and
 * `feeBearer` so UPI-Autopay (mandate-initiated) later reuses the exact
 * same webhook → ledger path with no ledger changes.
 */
export const paymentIntents = pgTable(
  "payment_intents",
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
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    chargeIds: jsonb("charge_ids").$type<string[]>().notNull().default([]),
    provider: text("provider").notNull().default("razorpay"),
    providerOrderId: text("provider_order_id"),
    status: text("status").notNull().default("created"), // created|paid|failed|expired
    initiatedBy: text("initiated_by").notNull().default("tenant"), // tenant|staff|mandate
    feeBearer: text("fee_bearer").notNull().default("owner"), // owner|tenant
    ledgerTxnId: uuid("ledger_txn_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("payment_intents_tenancy_idx").on(t.tenancyId),
    uniqueIndex("payment_intents_order_uq").on(t.providerOrderId),
  ],
);

/** Replay-safe inbox for provider webhooks. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    payload: jsonb("payload"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("webhook_events_provider_event_uq").on(t.provider, t.eventId)],
);
