"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { ticketEvents, tickets } from "@/server/db/schema";
import { getTenantSession } from "@/server/tenant-auth";
import { getTenantContext } from "@/server/services/complaints";
import { nextCounter } from "@/server/services/counters";
import { ActionError, actionClient } from "./safe-action";

/** Tenant raises a complaint from the portal. */
export const tenantRaiseTicketAction = actionClient
  .inputSchema(
    z.object({
      title: z.string().min(2, "Describe the issue briefly"),
      description: z.string().optional(),
      category: z.string().default("other"),
      location: z.enum(["room", "common_area"]).default("room"),
      priority: z.enum(["normal", "urgent"]).default("normal"),
    }),
  )
  .action(async ({ parsedInput }) => {
    const session = await getTenantSession();
    if (!session) throw new ActionError("Not signed in");

    const tctx = await getTenantContext(session.orgId, session.tenantId);
    if (!tctx) throw new ActionError("No active stay found");

    const code = await nextCounter(session.orgId, "complaint");
    const [t] = await db
      .insert(tickets)
      .values({
        orgId: session.orgId,
        propertyId: tctx.propertyId,
        roomId: tctx.roomId,
        tenancyId: tctx.tenancyId,
        tenantId: session.tenantId,
        title: parsedInput.title,
        description: parsedInput.description,
        category: parsedInput.category,
        location: parsedInput.location,
        priority: parsedInput.priority,
        code,
        createdByType: "tenant",
      })
      .returning();
    await db.insert(ticketEvents).values({
      orgId: session.orgId,
      ticketId: t.id,
      eventType: "created",
      actor: session.name,
    });
    revalidatePath("/t/complaints");
    return { id: t.id, code };
  });

export const tenantRateTicketAction = actionClient
  .inputSchema(
    z.object({
      ticketId: z.string().uuid(),
      rating: z.number().int().min(1).max(5),
      comment: z.string().optional(),
    }),
  )
  .action(async ({ parsedInput }) => {
    const session = await getTenantSession();
    if (!session) throw new ActionError("Not signed in");

    const [updated] = await db
      .update(tickets)
      .set({ rating: parsedInput.rating, ratingComment: parsedInput.comment })
      .where(
        and(
          eq(tickets.id, parsedInput.ticketId),
          eq(tickets.tenantId, session.tenantId),
          eq(tickets.status, "resolved"),
        ),
      )
      .returning({ id: tickets.id });
    if (!updated) throw new ActionError("Cannot rate this complaint");

    await db.insert(ticketEvents).values({
      orgId: session.orgId,
      ticketId: parsedInput.ticketId,
      eventType: "rating",
      actor: session.name,
      data: { rating: parsedInput.rating },
    });
    revalidatePath("/t/complaints");
    return { ok: true };
  });
