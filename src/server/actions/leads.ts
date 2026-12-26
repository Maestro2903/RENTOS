"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { leads } from "@/server/db/schema";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

export const addLeadAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid().optional(),
      name: z.string().min(2),
      phone: z
        .string()
        .min(6)
        .transform((p) => (p.startsWith("+") ? p : `+91${p.replace(/\D/g, "")}`)),
      source: z.string().optional(),
      expectedDoj: z.string().optional(),
      note: z.string().optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "leads", "add");
    await db.insert(leads).values({
      orgId: ctx.orgId,
      propertyId: parsedInput.propertyId,
      name: parsedInput.name,
      phone: parsedInput.phone,
      source: parsedInput.source,
      expectedDoj: parsedInput.expectedDoj,
      note: parsedInput.note,
      createdByMembershipId: ctx.membershipId,
    });
    revalidatePath("/app/leads");
    return { ok: true };
  });

export const updateLeadStatusAction = authActionClient
  .inputSchema(
    z.object({
      leadId: z.string().uuid(),
      status: z.enum(["new", "visit_planned", "booked", "converted", "lost"]),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "leads", "edit");
    const [updated] = await db
      .update(leads)
      .set({ status: parsedInput.status, updatedAt: new Date() })
      .where(and(eq(leads.id, parsedInput.leadId), eq(leads.orgId, ctx.orgId)))
      .returning({ id: leads.id });
    if (!updated) throw new ActionError("Lead not found");
    revalidatePath("/app/leads");
    return { ok: true };
  });

export const deleteLeadAction = authActionClient
  .inputSchema(z.object({ leadId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "leads", "remove");
    await db
      .delete(leads)
      .where(and(eq(leads.id, parsedInput.leadId), eq(leads.orgId, ctx.orgId)));
    revalidatePath("/app/leads");
    return { ok: true };
  });
