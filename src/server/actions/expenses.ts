"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { expenses, properties } from "@/server/db/schema";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

export const addExpenseAction = authActionClient
  .inputSchema(
    z.object({
      propertyId: z.string().uuid(),
      category: z.string().min(1),
      description: z.string().optional(),
      amountRupees: z.number().positive(),
      paidBy: z.string().optional(),
      vendor: z.string().optional(),
      expenseDate: z.string(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "expenses", "add");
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

    await db.insert(expenses).values({
      orgId: ctx.orgId,
      propertyId: parsedInput.propertyId,
      category: parsedInput.category,
      description: parsedInput.description,
      amountPaise: Math.round(parsedInput.amountRupees * 100),
      paidBy: parsedInput.paidBy,
      vendor: parsedInput.vendor,
      expenseDate: parsedInput.expenseDate,
      createdByMembershipId: ctx.membershipId,
    });

    revalidatePath("/app/expenses");
    return { ok: true };
  });

export const deleteExpenseAction = authActionClient
  .inputSchema(z.object({ id: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "expenses", "remove");
    await db
      .delete(expenses)
      .where(
        and(eq(expenses.id, parsedInput.id), eq(expenses.orgId, ctx.orgId)),
      );
    revalidatePath("/app/expenses");
    return { ok: true };
  });
