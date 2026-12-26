"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { beds, tenancies } from "@/server/db/schema";
import {
  recordAdjustment,
  recordPayment,
  recordRefund,
} from "@/server/services/ledger";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import { previewSettlement } from "@/server/services/moveout";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

/** Owner records notice for a tenancy. */
export const setNoticeAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      noticeDate: z.string(),
      expectedLeaveDate: z.string(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    const [updated] = await db
      .update(tenancies)
      .set({
        noticeDate: parsedInput.noticeDate,
        expectedLeaveDate: parsedInput.expectedLeaveDate,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
          eq(tenancies.status, "active"),
        ),
      )
      .returning({ id: tenancies.id });
    if (!updated) throw new ActionError("Active tenancy not found");

    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/rooms");
    return { ok: true };
  });

export const cancelNoticeAction = authActionClient
  .inputSchema(
    z.object({ tenancyId: z.string().uuid(), tenantId: z.string().uuid() }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    await db
      .update(tenancies)
      .set({ noticeDate: null, expectedLeaveDate: null, updatedAt: new Date() })
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
        ),
      );
    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    return { ok: true };
  });

/** Preview the settlement figures without committing. */
export const previewSettlementAction = authActionClient
  .inputSchema(
    z.object({ tenancyId: z.string().uuid(), leaveDate: z.string() }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "view");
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
    const settlement = await previewSettlement(
      parsedInput.tenancyId,
      parsedInput.leaveDate,
    );
    return { settlement };
  });

/** Commit the move-out: apply waiver + deposit adjustment + refund, mark
 *  the tenant moved out (frees the bed via derived status). */
export const commitMoveOutAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      leaveDate: z.string(),
      collectNow: z.boolean().default(false),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    const [tc] = await db
      .select({
        id: tenancies.id,
        tenantId: tenancies.tenantId,
        status: tenancies.status,
      })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
        ),
      );
    if (!tc) throw new ActionError("Tenancy not found");
    if (tc.status === "moved_out")
      throw new ActionError("Already settled");

    const settlement = await previewSettlement(
      parsedInput.tenancyId,
      parsedInput.leaveDate,
    );

    await db.transaction(async (tx) => {
      // 1. waive pro-rata rent credit
      if (settlement.rentWaiverPaise > 0 && settlement.waiverChargeId) {
        await recordAdjustment(
          {
            orgId: ctx.orgId,
            tenancyId: parsedInput.tenancyId,
            tenantId: tc.tenantId,
            txnType: "waiver",
            amountPaise: settlement.rentWaiverPaise,
            chargeIds: [settlement.waiverChargeId],
            collectedByMembershipId: ctx.membershipId,
            referenceNote: "Pro-rata rent credit on move-out",
          },
          tx,
        );
      }

      // 2. clear remaining dues from deposit
      if (settlement.depositAdjustPaise > 0) {
        const open = await getOpenChargesForTenancy(parsedInput.tenancyId);
        await recordAdjustment(
          {
            orgId: ctx.orgId,
            tenancyId: parsedInput.tenancyId,
            tenantId: tc.tenantId,
            txnType: "deposit_adjustment",
            amountPaise: settlement.depositAdjustPaise,
            chargeIds: open.map((c) => c.chargeId),
            collectedByMembershipId: ctx.membershipId,
            referenceNote: "Deposit adjusted against dues on move-out",
          },
          tx,
        );
      }

      // 3. collect any shortfall now (cash), if asked
      if (parsedInput.collectNow && settlement.collectFromTenantPaise > 0) {
        await recordPayment(
          {
            orgId: ctx.orgId,
            tenancyId: parsedInput.tenancyId,
            tenantId: tc.tenantId,
            amountPaise: settlement.collectFromTenantPaise,
            paymentMode: "cash",
            collectedByMembershipId: ctx.membershipId,
          },
          tx,
        );
      }

      // 4. refund the balance to the tenant
      if (settlement.refundToTenantPaise > 0) {
        await recordRefund(
          {
            orgId: ctx.orgId,
            tenancyId: parsedInput.tenancyId,
            tenantId: tc.tenantId,
            amountPaise: settlement.refundToTenantPaise,
            referenceNote: "Move-out settlement refund",
            collectedByMembershipId: ctx.membershipId,
          },
          tx,
        );
      }

      // 5. mark moved out (bed derives back to vacant)
      await tx
        .update(tenancies)
        .set({
          status: "moved_out",
          actualLeaveDate: parsedInput.leaveDate,
          settledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(tenancies.id, parsedInput.tenancyId));
    });

    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/rooms");
    revalidatePath("/app/tenants");
    return { settlement };
  });

/** Shift a tenant to another (vacant) bed. */
export const shiftRoomAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      newBedId: z.string().uuid(),
      newRentRupees: z.number().int().min(0).optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    const [newBed] = await db
      .select({ id: beds.id, propertyId: beds.propertyId })
      .from(beds)
      .where(
        and(eq(beds.id, parsedInput.newBedId), eq(beds.orgId, ctx.orgId)),
      );
    if (!newBed) throw new ActionError("Bed not found");

    try {
      await db
        .update(tenancies)
        .set({
          bedId: parsedInput.newBedId,
          propertyId: newBed.propertyId,
          rentPaise:
            parsedInput.newRentRupees != null
              ? parsedInput.newRentRupees * 100
              : undefined,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenancies.id, parsedInput.tenancyId),
            eq(tenancies.orgId, ctx.orgId),
            eq(tenancies.status, "active"),
          ),
        );
    } catch {
      throw new ActionError("That bed is already occupied");
    }

    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/rooms");
    return { ok: true };
  });
