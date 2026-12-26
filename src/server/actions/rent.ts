"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { tenancies } from "@/server/db/schema";
import { recordAdjustment } from "@/server/services/ledger";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import { runRentEngine } from "@/server/services/rent-engine/post";
import { postCharge } from "@/server/services/ledger";
import { todayIST } from "@/lib/dates";
import { nanoid } from "nanoid";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

export const postRentNowAction = authActionClient
  .inputSchema(z.object({ propertyId: z.string().uuid().optional() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "add");
    const res = await runRentEngine(ctx.orgId, {
      propertyId: parsedInput.propertyId,
      asOf: todayIST(),
    });
    revalidatePath("/app/dues");
    revalidatePath("/app");
    return res;
  });

export const waiveChargeAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      chargeId: z.string().uuid(),
      amountRupees: z.number().positive(),
      reason: z.string().optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "edit");
    const [tc] = await db
      .select({ id: tenancies.id })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
        ),
      );
    if (!tc) throw new ActionError("Tenancy not found");

    await recordAdjustment({
      orgId: ctx.orgId,
      tenancyId: parsedInput.tenancyId,
      tenantId: parsedInput.tenantId,
      txnType: "waiver",
      amountPaise: Math.round(parsedInput.amountRupees * 100),
      chargeIds: [parsedInput.chargeId],
      collectedByMembershipId: ctx.membershipId,
      referenceNote: parsedInput.reason,
    });

    revalidatePath("/app/dues");
    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    return { ok: true };
  });

const bulkChargeSchema = z.object({
  propertyId: z.string().uuid(),
  chargeType: z.enum([
    "utility_electricity",
    "utility_water",
    "maintenance",
    "other",
  ]),
  description: z.string().min(1),
  amountRupees: z.number().positive(),
  dueDate: z.string(),
  split: z.enum(["each", "divide"]),
});

export const bulkAddChargeAction = authActionClient
  .inputSchema(bulkChargeSchema)
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "add");
    const active = await db
      .select({
        id: tenancies.id,
        tenantId: tenancies.tenantId,
      })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.orgId, ctx.orgId),
          eq(tenancies.propertyId, parsedInput.propertyId),
          inArray(tenancies.status, ["active"]),
        ),
      );
    if (active.length === 0) throw new ActionError("No active tenants");

    const totalPaise = Math.round(parsedInput.amountRupees * 100);
    const perTenantPaise =
      parsedInput.split === "each"
        ? totalPaise
        : Math.floor(totalPaise / active.length);

    const batchKey = nanoid(8);
    for (const t of active) {
      await postCharge({
        orgId: ctx.orgId,
        tenancyId: t.id,
        tenantId: t.tenantId,
        propertyId: parsedInput.propertyId,
        chargeType: parsedInput.chargeType,
        description: parsedInput.description,
        amountPaise: perTenantPaise,
        dueDate: parsedInput.dueDate,
        sourceKey: `bulk:${batchKey}`,
        createdByMembershipId: ctx.membershipId,
      });
    }

    revalidatePath("/app/dues");
    return { count: active.length, perTenantPaise };
  });

/** Preload open charges for a tenancy — used by the waive dialog. */
export const getOpenChargesAction = authActionClient
  .inputSchema(z.object({ tenancyId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "view");
    // Org-scope the tenancy so a member can't read another org's charges.
    const [tc] = await db
      .select({ id: tenancies.id })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
        ),
      );
    if (!tc) throw new ActionError("Tenancy not found");
    return { charges: await getOpenChargesForTenancy(parsedInput.tenancyId) };
  });
