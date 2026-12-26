import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { paymentIntents, webhookEvents } from "@/server/db/schema";
import { recordPayment } from "@/server/services/ledger";
import { getPaymentDriver } from "./driver";

export type CreateIntentInput = {
  orgId: string;
  tenancyId: string;
  tenantId: string;
  amountPaise: number;
  chargeIds?: string[];
  initiatedBy?: "tenant" | "staff" | "mandate";
};

export async function createPaymentIntent(input: CreateIntentInput): Promise<{
  intentId: string;
  orderId: string;
  keyId: string | null;
  isFake: boolean;
  amountPaise: number;
}> {
  const driver = getPaymentDriver();

  const [intent] = await db
    .insert(paymentIntents)
    .values({
      orgId: input.orgId,
      tenancyId: input.tenancyId,
      tenantId: input.tenantId,
      amountPaise: input.amountPaise,
      chargeIds: input.chargeIds ?? [],
      initiatedBy: input.initiatedBy ?? "tenant",
    })
    .returning();

  const order = await driver.createOrder(input.amountPaise, intent.id);

  await db
    .update(paymentIntents)
    .set({ providerOrderId: order.orderId, updatedAt: new Date() })
    .where(eq(paymentIntents.id, intent.id));

  return {
    intentId: intent.id,
    orderId: order.orderId,
    keyId: order.keyId,
    isFake: order.isFake,
    amountPaise: input.amountPaise,
  };
}

/**
 * Idempotently apply a captured gateway payment to the ledger. Called by
 * the webhook handler (source of truth). Safe to call twice — the unique
 * razorpay_payment_id on the ledger and the intent status guard prevent
 * double-posting.
 */
export async function applyCapturedPayment(opts: {
  orderId: string;
  paymentId: string;
  amountPaise: number;
  utr?: string;
}): Promise<{ applied: boolean; txnId?: string }> {
  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.providerOrderId, opts.orderId));
  if (!intent) return { applied: false };
  if (intent.status === "paid") return { applied: false, txnId: intent.ledgerTxnId ?? undefined };

  const res = await recordPayment({
    orgId: intent.orgId,
    tenancyId: intent.tenancyId,
    tenantId: intent.tenantId,
    amountPaise: opts.amountPaise,
    paymentMode: "razorpay",
    razorpayPaymentId: opts.paymentId,
    razorpayOrderId: opts.orderId,
    utr: opts.utr,
    chargeIds:
      intent.chargeIds && intent.chargeIds.length > 0
        ? intent.chargeIds
        : undefined,
  });

  await db
    .update(paymentIntents)
    .set({ status: "paid", ledgerTxnId: res.txnId, updatedAt: new Date() })
    .where(eq(paymentIntents.id, intent.id));

  return { applied: true, txnId: res.txnId };
}

/** Record a webhook in the replay-safe inbox. Returns false if a duplicate. */
export async function recordWebhookEvent(
  provider: string,
  eventId: string,
  payload: unknown,
): Promise<boolean> {
  const inserted = await db
    .insert(webhookEvents)
    .values({ provider, eventId, payload })
    .onConflictDoNothing({
      target: [webhookEvents.provider, webhookEvents.eventId],
    })
    .returning({ id: webhookEvents.id });
  return inserted.length > 0;
}

export async function markWebhookProcessed(
  provider: string,
  eventId: string,
  error?: string,
): Promise<void> {
  await db
    .update(webhookEvents)
    .set({ processedAt: new Date(), error: error ?? null })
    .where(
      and(
        eq(webhookEvents.provider, provider),
        eq(webhookEvents.eventId, eventId),
      ),
    );
}
