import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { orgs } from "./auth";
import { tenants } from "./inventory";

/**
 * Outbox for tenant/owner communications. Channels: wa_deeplink (rendered
 * wa.me link the owner taps), email, whatsapp_api / sms (later, via a BSP).
 * dedupeKey prevents the scheduler from re-queuing the same reminder twice.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "cascade",
    }),
    phone: text("phone"),
    channel: text("channel").notNull().default("wa_deeplink"),
    templateKey: text("template_key").notNull(),
    params: jsonb("params").$type<Record<string, string>>().notNull().default({}),
    title: text("title").notNull(),
    body: text("body").notNull(),
    waDeeplinkUrl: text("wa_deeplink_url"),
    status: text("status").notNull().default("queued"), // queued | handed_off | sent | failed
    dedupeKey: text("dedupe_key"),
    providerMessageId: text("provider_message_id"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    index("notifications_org_status_idx").on(t.orgId, t.status),
    uniqueIndex("notifications_dedupe_uq").on(t.dedupeKey),
  ],
);
