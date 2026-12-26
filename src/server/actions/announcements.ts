"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { announcements, properties } from "@/server/db/schema";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

export const createAnnouncementAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid(),
      title: z.string().min(2),
      body: z.string().min(2),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "announcements", "add");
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

    await db.insert(announcements).values({
      orgId: ctx.orgId,
      propertyId: parsedInput.propertyId,
      title: parsedInput.title,
      body: parsedInput.body,
      createdByMembershipId: ctx.membershipId,
    });
    revalidatePath("/app/announcements");
    return { ok: true };
  });

export const deleteAnnouncementAction = authActionClient
  .inputSchema(z.object({ id: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "announcements", "remove");
    await db
      .delete(announcements)
      .where(
        and(
          eq(announcements.id, parsedInput.id),
          eq(announcements.orgId, ctx.orgId),
        ),
      );
    revalidatePath("/app/announcements");
    return { ok: true };
  });
