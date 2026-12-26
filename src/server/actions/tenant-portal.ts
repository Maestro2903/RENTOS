"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { tenancies } from "@/server/db/schema";
import {
  clearTenantSession,
  createTenantSession,
  findTenantByPhone,
  getTenantSession,
} from "@/server/tenant-auth";
import { createPaymentIntent } from "@/server/services/payments";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import { ActionError, actionClient } from "./safe-action";

export const tenantLoginAction = actionClient
  .inputSchema(
    z.object({
      phone: z.string().min(6),
      pin: z.string().regex(/^\d{4,6}$/),
    }),
  )
  .action(async ({ parsedInput }) => {
    const tenant = await findTenantByPhone(parsedInput.phone);
    if (!tenant?.pinHash) {
      throw new ActionError("No account found — use your joining link first");
    }
    const ok = await bcrypt.compare(parsedInput.pin, tenant.pinHash);
    if (!ok) throw new ActionError("Incorrect phone or PIN");

    await createTenantSession({
      tenantId: tenant.id,
      orgId: tenant.orgId,
      name: tenant.name,
    });
    return { ok: true };
  });

export const tenantLogoutAction = actionClient.action(async () => {
  await clearTenantSession();
  return { ok: true };
});

/**
 * Tenant-initiated payment: create an intent for all (or selected) dues and
 * return the gateway order. The webhook applies it to the ledger.
 */
export const createTenantPaymentAction = actionClient
  .inputSchema(
    z.object({
      chargeIds: z.array(z.string().uuid()).optional(),
      amountPaise: z.number().int().positive().optional(),
    }),
  )
  .action(async ({ parsedInput }) => {
    const session = await getTenantSession();
    if (!session) throw new ActionError("Not signed in");

    const [tenancy] = await db
      .select({ id: tenancies.id })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.tenantId, session.tenantId),
          eq(tenancies.orgId, session.orgId),
        ),
      )
      .orderBy(tenancies.createdAt)
      .limit(1);
    if (!tenancy) throw new ActionError("No active stay found");

    const open = await getOpenChargesForTenancy(tenancy.id);
    const targeted = parsedInput.chargeIds?.length
      ? open.filter((c) => parsedInput.chargeIds!.includes(c.chargeId))
      : open;
    const amountPaise =
      parsedInput.amountPaise ??
      targeted.reduce((s, c) => s + c.outstandingPaise, 0);

    if (amountPaise <= 0) throw new ActionError("Nothing to pay");

    const intent = await createPaymentIntent({
      orgId: session.orgId,
      tenantId: session.tenantId,
      tenancyId: tenancy.id,
      amountPaise,
      chargeIds: targeted.map((c) => c.chargeId),
      initiatedBy: "tenant",
    });
    return intent;
  });

/** Public pay page (token) — create an intent without a tenant session. */
export const createPublicPaymentAction = actionClient
  .inputSchema(z.object({ token: z.string().min(10) }))
  .action(async ({ parsedInput }) => {
    const [tenancy] = await db
      .select({
        id: tenancies.id,
        orgId: tenancies.orgId,
        tenantId: tenancies.tenantId,
      })
      .from(tenancies)
      .where(eq(tenancies.onboardingToken, parsedInput.token))
      .limit(1);
    if (!tenancy) throw new ActionError("Invalid payment link");

    const open = await getOpenChargesForTenancy(tenancy.id);
    const amountPaise = open.reduce((s, c) => s + c.outstandingPaise, 0);
    if (amountPaise <= 0) throw new ActionError("No dues to pay");

    const intent = await createPaymentIntent({
      orgId: tenancy.orgId,
      tenantId: tenancy.tenantId,
      tenancyId: tenancy.id,
      amountPaise,
      chargeIds: open.map((c) => c.chargeId),
      initiatedBy: "tenant",
    });
    return intent;
  });

/** Tenant submits notice from their portal. */
export const tenantGiveNoticeAction = actionClient
  .inputSchema(z.object({ expectedLeaveDate: z.string() }))
  .action(async ({ parsedInput }) => {
    const session = await getTenantSession();
    if (!session) throw new ActionError("Not signed in");

    const [tc] = await db
      .select({ id: tenancies.id })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.tenantId, session.tenantId),
          eq(tenancies.orgId, session.orgId),
          eq(tenancies.status, "active"),
        ),
      )
      .limit(1);
    if (!tc) throw new ActionError("No active stay found");

    await db
      .update(tenancies)
      .set({
        noticeDate: new Date().toISOString().slice(0, 10),
        expectedLeaveDate: parsedInput.expectedLeaveDate,
        updatedAt: new Date(),
      })
      .where(eq(tenancies.id, tc.id));

    revalidatePath("/t");
    revalidatePath("/t/profile");
    return { ok: true };
  });

export const revalidateTenantHome = actionClient.action(async () => {
  revalidatePath("/t");
  revalidatePath("/t/payments");
  return { ok: true };
});
