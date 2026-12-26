"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { beds, meters, properties, rooms, tenancies, tenants } from "@/server/db/schema";
import { recordMeterReading } from "@/server/services/meters";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

export const addMeterAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid(),
      name: z.string().min(1),
      scope: z.enum(["property", "room", "tenant"]),
      roomId: z.string().uuid().optional(),
      tenancyId: z.string().uuid().optional(),
      utilityType: z.enum(["electricity", "water"]),
      billingMethod: z.enum(["unit", "flat"]),
      costPerUnitRupees: z.number().min(0).optional(),
      flatAmountRupees: z.number().min(0).optional(),
      initialReading: z.number().min(0).optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "utilities", "add");
    const [prop] = await db
      .select({ id: properties.id })
      .from(properties)
      .where(
        and(
          eq(properties.id, parsedInput.propertyId),
          eq(properties.orgId, ctx.orgId),
        ),
      );
    if (!prop) throw new ActionError("Property not found");

    if (parsedInput.scope === "room" && !parsedInput.roomId)
      throw new ActionError("Pick a room for a room meter");
    if (parsedInput.scope === "tenant" && !parsedInput.tenancyId)
      throw new ActionError("Pick a tenant for a tenant meter");

    await db.insert(meters).values({
      orgId: ctx.orgId,
      propertyId: parsedInput.propertyId,
      roomId: parsedInput.scope === "room" ? parsedInput.roomId : null,
      tenancyId: parsedInput.scope === "tenant" ? parsedInput.tenancyId : null,
      name: parsedInput.name,
      scope: parsedInput.scope,
      utilityType: parsedInput.utilityType,
      billingMethod: parsedInput.billingMethod,
      costPerUnitPaise: Math.round((parsedInput.costPerUnitRupees ?? 0) * 100),
      flatAmountPaise: Math.round((parsedInput.flatAmountRupees ?? 0) * 100),
      lastReading: parsedInput.initialReading ?? 0,
    });

    revalidatePath("/app/utilities");
    return { ok: true };
  });

export const recordReadingAction = authActionClient
  .inputSchema(
    z.object({
      meterId: z.string().uuid(),
      currentReading: z.number().min(0),
      readingDate: z.string(),
      dueDate: z.string(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "utilities", "add");
    const [meter] = await db
      .select({ id: meters.id })
      .from(meters)
      .where(
        and(eq(meters.id, parsedInput.meterId), eq(meters.orgId, ctx.orgId)),
      );
    if (!meter) throw new ActionError("Meter not found");

    const res = await recordMeterReading({
      orgId: ctx.orgId,
      meterId: parsedInput.meterId,
      currentReading: parsedInput.currentReading,
      readingDate: parsedInput.readingDate,
      dueDate: parsedInput.dueDate,
      membershipId: ctx.membershipId,
    });

    revalidatePath("/app/utilities");
    revalidatePath("/app/dues");
    return res;
  });

export const deleteMeterAction = authActionClient
  .inputSchema(z.object({ meterId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "utilities", "remove");
    await db
      .delete(meters)
      .where(
        and(eq(meters.id, parsedInput.meterId), eq(meters.orgId, ctx.orgId)),
      );
    revalidatePath("/app/utilities");
    return { ok: true };
  });

/** Active tenancies of a property, for the tenant-meter picker. */
export const listPropertyTenanciesAction = authActionClient
  .inputSchema(z.object({ propertyId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "utilities", "view");
    const rows = await db
      .select({
        tenancyId: tenancies.id,
        name: tenants.name,
        roomName: rooms.name,
      })
      .from(tenancies)
      .innerJoin(tenants, eq(tenants.id, tenancies.tenantId))
      .innerJoin(beds, eq(beds.id, tenancies.bedId))
      .innerJoin(rooms, eq(rooms.id, beds.roomId))
      .where(
        and(
          eq(tenancies.orgId, ctx.orgId),
          eq(tenancies.propertyId, parsedInput.propertyId),
          eq(tenancies.status, "active"),
        ),
      );
    return { tenancies: rows };
  });
