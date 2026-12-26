import crypto from "node:crypto";
import Razorpay from "razorpay";

/**
 * Payment driver abstraction. With Razorpay keys set we use the real
 * gateway; without them (dev / CI / demo) we fall back to a `fake` driver
 * that mints deterministic order ids and can self-capture, so the whole
 * pay flow — order → checkout → webhook → ledger — runs end to end with no
 * external dependency. Same call sites either way.
 */
export type CreateOrderResult = {
  orderId: string;
  keyId: string | null;
  isFake: boolean;
};

export interface PaymentDriver {
  readonly isFake: boolean;
  createOrder(amountPaise: number, receipt: string): Promise<CreateOrderResult>;
  verifyCheckoutSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean;
  verifyWebhookSignature(body: string, signature: string): boolean;
}

class RazorpayDriver implements PaymentDriver {
  readonly isFake = false;
  private client: Razorpay;
  constructor(
    private keyId: string,
    private keySecret: string,
    private webhookSecret: string,
  ) {
    this.client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }

  async createOrder(
    amountPaise: number,
    receipt: string,
  ): Promise<CreateOrderResult> {
    const order = await this.client.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt,
    });
    return { orderId: order.id, keyId: this.keyId, isFake: false };
  }

  verifyCheckoutSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    const expected = crypto
      .createHmac("sha256", this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    return safeEqual(expected, signature);
  }

  verifyWebhookSignature(body: string, signature: string): boolean {
    const expected = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(body)
      .digest("hex");
    return safeEqual(expected, signature);
  }
}

const FAKE_SECRET = "fake_secret_dev_only";

class FakeDriver implements PaymentDriver {
  readonly isFake = true;

  async createOrder(
    amountPaise: number,
    receipt: string,
  ): Promise<CreateOrderResult> {
    // deterministic-ish order id from receipt (no Math.random needed)
    const hash = crypto
      .createHash("sha1")
      .update(`${receipt}:${amountPaise}`)
      .digest("hex")
      .slice(0, 16);
    return { orderId: `order_fake_${hash}`, keyId: null, isFake: true };
  }

  verifyCheckoutSignature(): boolean {
    return true;
  }

  verifyWebhookSignature(body: string, signature: string): boolean {
    const expected = crypto
      .createHmac("sha256", FAKE_SECRET)
      .update(body)
      .digest("hex");
    return safeEqual(expected, signature);
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

let cached: PaymentDriver | null = null;

export function getPaymentDriver(): PaymentDriver {
  if (cached) return cached;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (keyId && keySecret && webhookSecret) {
    cached = new RazorpayDriver(keyId, keySecret, webhookSecret);
  } else {
    cached = new FakeDriver();
  }
  return cached;
}

/** For dev/test: sign a fake webhook body so the inbox accepts it. */
export function signFakeWebhook(body: string): string {
  return crypto.createHmac("sha256", FAKE_SECRET).update(body).digest("hex");
}
