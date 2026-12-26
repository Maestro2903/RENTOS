"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/server/db";
import {
  beds,
  propertySettings,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import { postCharge, recordPayment, voidTransaction } from "@/server/services/ledger";
import { firstRentPeriod } from "@/server/services/rent-engine/cycles";
import { authorize } from "@/server/authz/authorize";
import { ActionError, authActionClient } from "./safe-action";

const addTenantSchema = z.object({
  bedId: z.string().uuid(),
  name: z.string().min(2, "Tenant name is required"),
  phone: z
    .string()
    .min(10, "Enter a valid phone")
    .transform((p) => (p.startsWith("+") ? p : `+91${p.replace(/\D/g, "")}`)),
  doj: z.string(),
  rentRupees: z.number().int().min(0),
  depositRupees: z.number().int().min(0),
});

export const addTenantAction = authActionClient
  .inputSchema(addTenantSchema)
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "add");
    const [bed] = await db
      .select({
        id: beds.id,
        propertyId: beds.propertyId,
        roomName: rooms.name,
      })
      .from(beds)
      .innerJoin(rooms, eq(rooms.id, beds.roomId))
      .where(and(eq(beds.id, parsedInput.bedId), eq(beds.orgId, ctx.orgId)));
    if (!bed) throw new ActionError("Bed not found");

    const [settings] = await db
      .select({ rentCycleType: propertySettings.rentCycleType })
      .from(propertySettings)
      .where(eq(propertySettings.propertyId, bed.propertyId));
    const cycleType =
      settings?.rentCycleType === "doj_anniversary"
        ? "doj_anniversary"
        : "month_start";

    const rentPaise = parsedInput.rentRupees * 100;
    const depositPaise = parsedInput.depositRupees * 100;
    const onboardingToken = nanoid(24);

    const result = await db.transaction(async (tx) => {
      // Reuse an existing tenant record by phone, else create
      let [tenant] = await tx
        .select()
        .from(tenants)
        .where(
          and(eq(tenants.orgId, ctx.orgId), eq(tenants.phone, parsedInput.phone)),
        );
      if (!tenant) {
        [tenant] = await tx
          .insert(tenants)
          .values({
            orgId: ctx.orgId,
            name: parsedInput.name,
            phone: parsedInput.phone,
          })
          .returning();
      }

      let tc;
      try {
        [tc] = await tx
          .insert(tenancies)
          .values({
            orgId: ctx.orgId,
            propertyId: bed.propertyId,
            bedId: bed.id,
            tenantId: tenant.id,
            status: "active",
            rentPaise,
            depositPaise,
            rentCycleType: cycleType,
            doj: parsedInput.doj,
            onboardingToken,
            createdByMembershipId: ctx.membershipId,
          })
          .returning();
      } catch {
        throw new ActionError("This bed is already occupied");
      }

      // Post deposit + first (prorated) rent charge inside the same txn
      if (depositPaise > 0) {
        await postCharge(
          {
            orgId: ctx.orgId,
            tenancyId: tc.id,
            tenantId: tenant.id,
            propertyId: bed.propertyId,
            chargeType: "security_deposit",
            description: "Security deposit",
            amountPaise: depositPaise,
            dueDate: parsedInput.doj,
            sourceKey: "deposit",
            createdByMembershipId: ctx.membershipId,
          },
          tx,
        );
      }
      if (rentPaise > 0) {
        const period = firstRentPeriod(parsedInput.doj, cycleType, rentPaise);
        await postCharge(
          {
            orgId: ctx.orgId,
            tenancyId: tc.id,
            tenantId: tenant.id,
            propertyId: bed.propertyId,
            chargeType: "rent",
            description: period.prorated
              ? "Rent (pro-rated joining month)"
              : "Rent",
            amountPaise: period.amountPaise,
            dueDate: period.periodStart,
            periodStart: period.periodStart,
            periodEnd: period.periodEnd,
            source: "rent_engine",
            sourceKey: period.sourceKey,
            createdByMembershipId: ctx.membershipId,
          },
          tx,
        );
      }

      return { tenantId: tenant.id, tenancyId: tc.id, onboardingToken };
    });

    revalidatePath("/app/tenants");
    revalidatePath("/app/rooms");
    return result;
  });

export const recordManualPaymentAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      amountRupees: z.number().positive(),
      paymentMode: z.enum(["cash", "upi_manual", "bank_transfer", "cheque"]),
      receivedAt: z.string().optional(),
      referenceNote: z.string().optional(),
      chargeIds: z.array(z.string().uuid()).optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "collections", "add");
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

    const res = await recordPayment({
      orgId: ctx.orgId,
      tenancyId: parsedInput.tenancyId,
      tenantId: parsedInput.tenantId,
      amountPaise: Math.round(parsedInput.amountRupees * 100),
      paymentMode: parsedInput.paymentMode,
      receivedAt: parsedInput.receivedAt
        ? new Date(parsedInput.receivedAt)
        : new Date(),
      collectedByMembershipId: ctx.membershipId,
      referenceNote: parsedInput.referenceNote,
      chargeIds: parsedInput.chargeIds,
    });

    // Queue a receipt acknowledgement (best-effort).
    try {
      const { notify } = await import("@/server/services/notifications");
      const [t] = await db
        .select({ name: tenants.name, phone: tenants.phone })
        .from(tenants)
        .where(eq(tenants.id, parsedInput.tenantId));
      if (t) {
        await notify({
          orgId: ctx.orgId,
          templateKey: "payment_receipt",
          tenantId: parsedInput.tenantId,
          phone: t.phone,
          params: {
            tenantName: t.name,
            amount: `₹${parsedInput.amountRupees.toLocaleString("en-IN")}`,
            propertyName: ctx.orgName,
            receiptUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/receipts/${res.txnId}`,
          },
        });
      }
    } catch {
      // notifications are non-critical
    }

    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/dues");
    revalidatePath("/app/collections");
    return { txnId: res.txnId };
  });

export const addChargeAction = authActionClient
  .inputSchema(
    z.object({
      tenancyId: z.string().uuid(),
      tenantId: z.string().uuid(),
      chargeType: z.enum([
        "rent",
        "utility_electricity",
        "utility_water",
        "maintenance",
        "other",
      ]),
      description: z.string().min(1),
      amountRupees: z.number().positive(),
      dueDate: z.string(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "add");
    const [tc] = await db
      .select({ propertyId: tenancies.propertyId })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.id, parsedInput.tenancyId),
          eq(tenancies.orgId, ctx.orgId),
        ),
      );
    if (!tc) throw new ActionError("Tenancy not found");

    await postCharge({
      orgId: ctx.orgId,
      tenancyId: parsedInput.tenancyId,
      tenantId: parsedInput.tenantId,
      propertyId: tc.propertyId,
      chargeType: parsedInput.chargeType,
      description: parsedInput.description,
      amountPaise: Math.round(parsedInput.amountRupees * 100),
      dueDate: parsedInput.dueDate,
      sourceKey: `manual:${nanoid(10)}`,
      createdByMembershipId: ctx.membershipId,
    });

    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/dues");
    return { ok: true };
  });

export const voidPaymentAction = authActionClient
  .inputSchema(
    z.object({
      txnId: z.string().uuid(),
      tenantId: z.string().uuid(),
      reason: z.string().min(1, "Give a reason"),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "collections", "remove");
    await voidTransaction(
      ctx.orgId,
      parsedInput.txnId,
      parsedInput.reason,
      ctx.membershipId,
    );
    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    revalidatePath("/app/collections");
    return { ok: true };
  });

export const setKycStatusAction = authActionClient
  .inputSchema(
    z.object({
      tenantId: z.string().uuid(),
      status: z.enum(["verified", "rejected", "pending"]),
      reason: z.string().optional(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    await db
      .update(tenants)
      .set({
        kycStatus: parsedInput.status,
        kycRejectReason:
          parsedInput.status === "rejected" ? parsedInput.reason : null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(tenants.id, parsedInput.tenantId), eq(tenants.orgId, ctx.orgId)),
      );
    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    return { ok: true };
  });

export const setVerificationStatusAction = authActionClient
  .inputSchema(
    z.object({
      tenantId: z.string().uuid(),
      field: z.enum(["agreementStatus", "policeVerificationStatus"]),
      value: z.string(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "tenants", "edit");
    const patch =
      parsedInput.field === "agreementStatus"
        ? { agreementStatus: parsedInput.value as "not_started" | "sent" | "signed" }
        : {
            policeVerificationStatus: parsedInput.value as
              | "not_started"
              | "submitted"
              | "verified",
          };
    await db
      .update(tenants)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(eq(tenants.id, parsedInput.tenantId), eq(tenants.orgId, ctx.orgId)),
      );
    revalidatePath(`/app/tenants/${parsedInput.tenantId}`);
    return { ok: true };
  });
