import { NextResponse } from "next/server";
import { getPaymentDriver } from "@/server/services/payments/driver";
import {
  applyCapturedPayment,
  markWebhookProcessed,
  recordWebhookEvent,
} from "@/server/services/payments";

/**
 * Razorpay webhook — the source of truth for online payments. Verifies the
 * signature, dedupes via the webhook_events inbox, and idempotently applies
 * a captured payment to the ledger. The same handler serves the fake driver
 * in dev (signed with the fake secret via /api/dev/fake-capture).
 */
export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const driver = getPaymentDriver();

  if (!driver.verifyWebhookSignature(body, signature)) {
    return new NextResponse("Invalid signature", { status: 400 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          acquirer_data?: { rrn?: string; upi_transaction_id?: string };
        };
      };
    };
    // fake driver sends a synthetic id
    id?: string;
  };
  try {
    event = JSON.parse(body);
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  const eventId =
    event.id ??
    (payment?.id ? `${payment.id}:${event.event}` : `unknown:${Date.now()}`);

  const fresh = await recordWebhookEvent("razorpay", eventId, event);
  if (!fresh) {
    // already seen — ack without reprocessing
    return NextResponse.json({ ok: true, deduped: true });
  }

  try {
    if (
      event.event === "payment.captured" &&
      payment?.order_id &&
      payment.id &&
      payment.amount != null
    ) {
      await applyCapturedPayment({
        orderId: payment.order_id,
        paymentId: payment.id,
        amountPaise: payment.amount,
        utr:
          payment.acquirer_data?.rrn ??
          payment.acquirer_data?.upi_transaction_id,
      });
    }
    await markWebhookProcessed("razorpay", eventId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    await markWebhookProcessed(
      "razorpay",
      eventId,
      e instanceof Error ? e.message : "error",
    );
    return new NextResponse("Processing error", { status: 500 });
  }
}
