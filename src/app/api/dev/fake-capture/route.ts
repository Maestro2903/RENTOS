import { NextResponse } from "next/server";
import { getPaymentDriver, signFakeWebhook } from "@/server/services/payments/driver";

/**
 * Dev-only: simulate a Razorpay capture for the fake driver by posting a
 * signed synthetic webhook to the real webhook handler. Exercises the full
 * signature → inbox → ledger path without a live gateway. Disabled when a
 * real Razorpay driver is configured.
 */
export async function POST(req: Request) {
  const driver = getPaymentDriver();
  if (!driver.isFake) {
    return new NextResponse("Not available with a live gateway", {
      status: 403,
    });
  }

  const { orderId, amountPaise } = await req.json();
  if (!orderId || !amountPaise) {
    return new NextResponse("orderId and amountPaise required", {
      status: 400,
    });
  }

  const paymentId = `pay_fake_${orderId.slice(-12)}`;
  const event = {
    event: "payment.captured",
    id: `evt_fake_${orderId.slice(-12)}`,
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderId,
          amount: amountPaise,
          acquirer_data: { upi_transaction_id: `UTRFAKE${orderId.slice(-8)}` },
        },
      },
    },
  };
  const body = JSON.stringify(event);
  const signature = signFakeWebhook(body);

  const origin = new URL(req.url).origin;
  const res = await fetch(`${origin}/api/webhooks/razorpay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": signature,
    },
    body,
  });

  return NextResponse.json({ ok: res.ok, status: res.status });
}
