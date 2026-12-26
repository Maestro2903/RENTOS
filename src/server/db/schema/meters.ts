import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { orgs, orgMemberships } from "./auth";
import { properties, rooms, tenancies } from "./inventory";

/**
 * A utility meter, scoped at property / room / tenant level. Billing is
 * either unit-consumption (rate × units) or a flat monthly amount.
 */
export const meters = pgTable(
  "meters",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, {
      onDelete: "cascade",
    }),
    tenancyId: uuid("tenancy_id").references(() => tenancies.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    // scope: property | room | tenant  (derived from which id is set, but
    // stored explicitly for clarity)
    scope: text("scope").notNull().default("room"),
    utilityType: text("utility_type").notNull().default("electricity"), // electricity | water
    billingMethod: text("billing_method").notNull().default("unit"), // unit | flat
    costPerUnitPaise: bigint("cost_per_unit_paise", { mode: "number" })
      .notNull()
      .default(0),
    flatAmountPaise: bigint("flat_amount_paise", { mode: "number" })
      .notNull()
      .default(0),
    splitMethod: text("split_method").notNull().default("equal"), // equal | tenant
    lastReading: numeric("last_reading", { mode: "number" })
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
    index("meters_property_idx").on(t.propertyId),
    index("meters_room_idx").on(t.roomId),
  ],
);

/** A recorded reading that produces one billing event across occupants. */
export const meterReadings = pgTable(
  "meter_readings",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    meterId: uuid("meter_id")
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    previousReading: numeric("previous_reading", { mode: "number" })
      .notNull()
      .default(0),
    currentReading: numeric("current_reading", { mode: "number" })
      .notNull()
      .default(0),
    unitsConsumed: numeric("units_consumed", { mode: "number" })
      .notNull()
      .default(0),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    readingDate: text("reading_date").notNull(),
    dueDate: text("due_date").notNull(),
    splitCount: bigint("split_count", { mode: "number" }).notNull().default(1),
    chargeIds: jsonb("charge_ids").$type<string[]>().notNull().default([]),
    createdByMembershipId: uuid("created_by_membership_id").references(
      () => orgMemberships.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("meter_readings_meter_idx").on(t.meterId)],
);
