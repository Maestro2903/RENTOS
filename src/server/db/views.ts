import { pgView, text, uuid } from "drizzle-orm/pg-core";
import type { BedStatus } from "./schema/inventory";

/**
 * Bed status is DERIVED from tenancy rows (see migration 0002). This view
 * is created by that raw-SQL migration; it lives outside the schema
 * directory so drizzle-kit's generator does not try to manage it, while
 * services can still query it through the typed query builder.
 */
export const bedStatusView = pgView("bed_status_v", {
  bedId: uuid("bed_id").notNull(),
  orgId: uuid("org_id").notNull(),
  propertyId: uuid("property_id").notNull(),
  roomId: uuid("room_id").notNull(),
  status: text("status").$type<BedStatus>().notNull(),
  activeTenancyId: uuid("active_tenancy_id"),
  activeTenantId: uuid("active_tenant_id"),
  bookingTenancyId: uuid("booking_tenancy_id"),
}).existing();
