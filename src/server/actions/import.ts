"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { properties } from "@/server/db/schema";
import { authorize } from "@/server/authz/authorize";
import {
  importRoomsFromCsv,
  importTenantsFromCsv,
} from "@/server/services/import";
import { ActionError, authActionClient } from "./safe-action";

async function assertProperty(orgId: string, propertyId: string) {
  const [p] = await db
    .select({ id: properties.id })
    .from(properties)
    .where(and(eq(properties.id, propertyId), eq(properties.orgId, orgId)));
  if (!p) throw new ActionError("Property not found");
}

export const importTenantsAction = authActionClient
  .inputSchema(
    z.object({ propertyId: z.string().uuid(), csv: z.string().min(1) }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "add");
    await assertProperty(ctx.orgId, parsedInput.propertyId);
    const res = await importTenantsFromCsv(
      ctx.orgId,
      parsedInput.propertyId,
      parsedInput.csv,
      ctx.membershipId,
    );
    revalidatePath("/app/tenants");
    revalidatePath("/app/rooms");
    return res;
  });

export const importRoomsAction = authActionClient
  .inputSchema(
    z.object({ propertyId: z.string().uuid(), csv: z.string().min(1) }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "rooms_inventory", "add");
    await assertProperty(ctx.orgId, parsedInput.propertyId);
    const res = await importRoomsFromCsv(
      ctx.orgId,
      parsedInput.propertyId,
      parsedInput.csv,
    );
    revalidatePath("/app/rooms");
    return res;
  });
