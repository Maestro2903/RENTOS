"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/server/db";
import {
  beds,
  floors,
  properties,
  propertySettings,
  rooms,
} from "@/server/db/schema";
import { ACTIVE_PROPERTY_COOKIE } from "@/server/active-property";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

const bedLabels = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const createPropertySchema = z.object({
  name: z.string().min(2, "Property name is required"),
  propertyType: z.enum([
    "pg",
    "hostel",
    "coliving",
    "flat",
    "apartment",
    "other",
  ]),
  addressLine: z.string().optional(),
  city: z.string().optional(),
  pincode: z.string().optional(),
  floors: z
    .array(
      z.object({
        name: z.string().min(1),
        rooms: z
          .array(
            z.object({
              name: z.string().min(1),
              sharingType: z.number().int().min(1).max(12),
              hasAc: z.boolean(),
              monthlyRentPaise: z.number().int().min(0),
              depositPaise: z.number().int().min(0),
            }),
          )
          .max(200),
      }),
    )
    .min(1, "Add at least one floor")
    .max(30),
});

export const createPropertyAction = authActionClient
  .inputSchema(createPropertySchema)
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "add");
    const propertyId = await db.transaction(async (tx) => {
      const [property] = await tx
        .insert(properties)
        .values({
          orgId: ctx.orgId,
          name: parsedInput.name,
          propertyType: parsedInput.propertyType,
          addressLine: parsedInput.addressLine,
          city: parsedInput.city,
          pincode: parsedInput.pincode,
        })
        .returning({ id: properties.id });

      await tx.insert(propertySettings).values({
        orgId: ctx.orgId,
        propertyId: property.id,
      });

      for (const [i, floor] of parsedInput.floors.entries()) {
        const [floorRow] = await tx
          .insert(floors)
          .values({
            orgId: ctx.orgId,
            propertyId: property.id,
            name: floor.name,
            sortOrder: i,
          })
          .returning({ id: floors.id });

        for (const room of floor.rooms) {
          const [roomRow] = await tx
            .insert(rooms)
            .values({
              orgId: ctx.orgId,
              propertyId: property.id,
              floorId: floorRow.id,
              name: room.name,
              sharingType: room.sharingType,
              hasAc: room.hasAc,
              monthlyRentPaise: room.monthlyRentPaise,
              depositPaise: room.depositPaise,
            })
            .returning({ id: rooms.id });

          await tx.insert(beds).values(
            Array.from({ length: room.sharingType }, (_, b) => ({
              orgId: ctx.orgId,
              propertyId: property.id,
              roomId: roomRow.id,
              label: `${room.name}-${bedLabels[b] ?? b + 1}`,
            })),
          );
        }
      }
      return property.id;
    });

    const store = await cookies();
    store.set(ACTIVE_PROPERTY_COOKIE, propertyId, { path: "/" });
    revalidatePath("/app");
    return { propertyId };
  });

export const setActivePropertyAction = authActionClient
  .inputSchema(z.object({ propertyId: z.string() }))
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.propertyId !== "all") {
      const [prop] = await db
        .select({ id: properties.id })
        .from(properties)
        .where(
          and(
            eq(properties.id, parsedInput.propertyId),
            eq(properties.orgId, ctx.orgId),
          ),
        )
        .limit(1);
      if (!prop) throw new ActionError("Property not found");
    }
    const store = await cookies();
    store.set(ACTIVE_PROPERTY_COOKIE, parsedInput.propertyId, { path: "/" });
    revalidatePath("/app");
    return { ok: true };
  });

export const addFloorAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid(),
      name: z.string().min(1, "Floor name is required"),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "add");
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

    const existing = await db
      .select({ sortOrder: floors.sortOrder })
      .from(floors)
      .where(eq(floors.propertyId, parsedInput.propertyId));
    const nextSort = Math.max(-1, ...existing.map((f) => f.sortOrder)) + 1;

    await db.insert(floors).values({
      orgId: ctx.orgId,
      propertyId: parsedInput.propertyId,
      name: parsedInput.name,
      sortOrder: nextSort,
    });
    revalidatePath("/app/rooms");
    return { ok: true };
  });

const addRoomSchema = z.object({
  floorId: z.string().uuid(),
  name: z.string().min(1, "Room name is required"),
  sharingType: z.number().int().min(1).max(12),
  hasAc: z.boolean(),
  monthlyRentPaise: z.number().int().min(0),
  depositPaise: z.number().int().min(0),
});

export const addRoomAction = authActionClient
  .inputSchema(addRoomSchema)
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "add");
    const [floor] = await db
      .select({ id: floors.id, propertyId: floors.propertyId })
      .from(floors)
      .where(
        and(eq(floors.id, parsedInput.floorId), eq(floors.orgId, ctx.orgId)),
      );
    if (!floor) throw new ActionError("Floor not found");

    await db.transaction(async (tx) => {
      const [roomRow] = await tx
        .insert(rooms)
        .values({
          orgId: ctx.orgId,
          propertyId: floor.propertyId,
          floorId: floor.id,
          name: parsedInput.name,
          sharingType: parsedInput.sharingType,
          hasAc: parsedInput.hasAc,
          monthlyRentPaise: parsedInput.monthlyRentPaise,
          depositPaise: parsedInput.depositPaise,
        })
        .returning({ id: rooms.id });

      await tx.insert(beds).values(
        Array.from({ length: parsedInput.sharingType }, (_, b) => ({
          orgId: ctx.orgId,
          propertyId: floor.propertyId,
          roomId: roomRow.id,
          label: `${parsedInput.name}-${bedLabels[b] ?? b + 1}`,
        })),
      );
    });
    revalidatePath("/app/rooms");
    return { ok: true };
  });

export const updateRoomAction = authActionClient
  .inputSchema(
    z.object({
      roomId: z.string().uuid(),
      name: z.string().min(1),
      hasAc: z.boolean(),
      monthlyRentPaise: z.number().int().min(0),
      depositPaise: z.number().int().min(0),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "edit");
    const res = await db
      .update(rooms)
      .set({
        name: parsedInput.name,
        hasAc: parsedInput.hasAc,
        monthlyRentPaise: parsedInput.monthlyRentPaise,
        depositPaise: parsedInput.depositPaise,
        updatedAt: new Date(),
      })
      .where(
        and(eq(rooms.id, parsedInput.roomId), eq(rooms.orgId, ctx.orgId)),
      )
      .returning({ id: rooms.id });
    if (!res[0]) throw new ActionError("Room not found");
    revalidatePath("/app/rooms");
    return { ok: true };
  });

export const addBedAction = authActionClient
  .inputSchema(z.object({ roomId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "add");
    const [room] = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        propertyId: rooms.propertyId,
      })
      .from(rooms)
      .where(
        and(eq(rooms.id, parsedInput.roomId), eq(rooms.orgId, ctx.orgId)),
      );
    if (!room) throw new ActionError("Room not found");

    const existing = await db
      .select({ id: beds.id })
      .from(beds)
      .where(eq(beds.roomId, room.id));

    await db.insert(beds).values({
      orgId: ctx.orgId,
      propertyId: room.propertyId,
      roomId: room.id,
      label: `${room.name}-${bedLabels[existing.length] ?? existing.length + 1}`,
    });
    revalidatePath("/app/rooms");
    return { ok: true };
  });

export const toggleBedDisabledAction = authActionClient
  .inputSchema(z.object({ bedId: z.string().uuid(), disabled: z.boolean() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "edit");
    const res = await db
      .update(beds)
      .set({ isDisabled: parsedInput.disabled, updatedAt: new Date() })
      .where(and(eq(beds.id, parsedInput.bedId), eq(beds.orgId, ctx.orgId)))
      .returning({ id: beds.id });
    if (!res[0]) throw new ActionError("Bed not found");
    revalidatePath("/app/rooms");
    return { ok: true };
  });

const settingsSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2),
  addressLine: z.string().optional(),
  city: z.string().optional(),
  pincode: z.string().optional(),
  rentCycleType: z.enum(["month_start", "doj_anniversary"]),
  gracePeriodDays: z.number().int().min(0).max(28),
  lateFineEnabled: z.boolean(),
  lateFinePaisePerDay: z.number().int().min(0),
  noticePeriodDays: z.number().int().min(0).max(120),
  onlinePaymentsEnabled: z.boolean(),
  cashPaymentsEnabled: z.boolean(),
  partialPaymentsAllowed: z.boolean(),
  gstin: z.string().optional(),
  receiptTerms: z.string().optional(),
});

export const updatePropertySettingsAction = authActionClient
  .inputSchema(settingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "settings", "edit");
    const res = await db
      .update(properties)
      .set({
        name: parsedInput.name,
        addressLine: parsedInput.addressLine,
        city: parsedInput.city,
        pincode: parsedInput.pincode,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(properties.id, parsedInput.propertyId),
          eq(properties.orgId, ctx.orgId),
        ),
      )
      .returning({ id: properties.id });
    if (!res[0]) throw new ActionError("Property not found");

    await db
      .update(propertySettings)
      .set({
        rentCycleType: parsedInput.rentCycleType,
        gracePeriodDays: parsedInput.gracePeriodDays,
        lateFineEnabled: parsedInput.lateFineEnabled,
        lateFinePaisePerDay: parsedInput.lateFinePaisePerDay,
        noticePeriodDays: parsedInput.noticePeriodDays,
        onlinePaymentsEnabled: parsedInput.onlinePaymentsEnabled,
        cashPaymentsEnabled: parsedInput.cashPaymentsEnabled,
        partialPaymentsAllowed: parsedInput.partialPaymentsAllowed,
        gstin: parsedInput.gstin || null,
        receiptTerms: parsedInput.receiptTerms || null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(propertySettings.propertyId, parsedInput.propertyId),
          eq(propertySettings.orgId, ctx.orgId),
        ),
      );

    revalidatePath("/app/settings");
    return { ok: true };
  });
