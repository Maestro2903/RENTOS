"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { tenants, ticketEvents, tickets } from "@/server/db/schema";
import { nextCounter } from "@/server/services/counters";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

/** Owner raises a complaint on behalf of a tenant / property. */
export const ownerRaiseTicketAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid(),
      title: z.string().min(2),
      description: z.string().optional(),
      category: z.string().default("other"),
      location: z.enum(["room", "common_area"]).default("room"),
      priority: z.enum(["normal", "urgent"]).default("normal"),
      tenantId: z.string().uuid().optional(),
      roomId: z.string().uuid().optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "complaints", "add");
    const code = await nextCounter(ctx.orgId, "complaint");
    const [t] = await db
      .insert(tickets)
      .values({
        orgId: ctx.orgId,
        propertyId: parsedInput.propertyId,
        title: parsedInput.title,
        description: parsedInput.description,
        category: parsedInput.category,
        location: parsedInput.location,
        priority: parsedInput.priority,
        tenantId: parsedInput.tenantId,
        roomId: parsedInput.roomId,
        code,
        createdByType: "owner",
      })
      .returning();
    await db.insert(ticketEvents).values({
      orgId: ctx.orgId,
      ticketId: t.id,
      eventType: "created",
      actor: ctx.userName,
    });
    revalidatePath("/app/complaints");
    return { id: t.id, code };
  });

export const updateTicketStatusAction = authActionClient
  .inputSchema(
    z.object({
      ticketId: z.string().uuid(),
      status: z.enum(["open", "in_progress", "resolved", "rejected"]),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "complaints", "edit");
    const [updated] = await db
      .update(tickets)
      .set({
        status: parsedInput.status,
        resolvedAt: parsedInput.status === "resolved" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(tickets.id, parsedInput.ticketId), eq(tickets.orgId, ctx.orgId)),
      )
      .returning({ id: tickets.id });
    if (!updated) throw new ActionError("Ticket not found");

    await db.insert(ticketEvents).values({
      orgId: ctx.orgId,
      ticketId: parsedInput.ticketId,
      eventType: "status_change",
      actor: ctx.userName,
      data: { status: parsedInput.status },
    });

    // Notify the tenant of the status change (best-effort).
    try {
      const [row] = await db
        .select({
          tenantId: tickets.tenantId,
          title: tickets.title,
          tenantName: tenants.name,
          phone: tenants.phone,
        })
        .from(tickets)
        .leftJoin(tenants, eq(tenants.id, tickets.tenantId))
        .where(eq(tickets.id, parsedInput.ticketId));
      if (row?.tenantId && row.tenantName) {
        const { notify } = await import("@/server/services/notifications");
        await notify({
          orgId: ctx.orgId,
          templateKey: "complaint_update",
          tenantId: row.tenantId,
          phone: row.phone ?? undefined,
          params: {
            tenantName: row.tenantName,
            complaintTitle: row.title,
            status: parsedInput.status.replace("_", " "),
          },
        });
      }
    } catch {
      // non-critical
    }

    revalidatePath("/app/complaints");
    return { ok: true };
  });

export const assignTicketAction = authActionClient
  .inputSchema(
    z.object({ ticketId: z.string().uuid(), assignedToName: z.string().min(1) }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "complaints", "edit");
    await db
      .update(tickets)
      .set({
        assignedToName: parsedInput.assignedToName,
        status: "in_progress",
        updatedAt: new Date(),
      })
      .where(
        and(eq(tickets.id, parsedInput.ticketId), eq(tickets.orgId, ctx.orgId)),
      );
    await db.insert(ticketEvents).values({
      orgId: ctx.orgId,
      ticketId: parsedInput.ticketId,
      eventType: "assignment",
      actor: ctx.userName,
      data: { assignedTo: parsedInput.assignedToName },
    });
    revalidatePath("/app/complaints");
    return { ok: true };
  });
