"use client";

import { useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/money";

type Intent = {
  intentId: string;
  orderId: string;
  keyId: string | null;
  isFake: boolean;
  amountPaise: number;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export function PayButton({
  amountPaise,
  label = "Pay now",
  className,
  createIntent,
}: {
  amountPaise: number;
  label?: string;
  className?: string;
  createIntent: () => Promise<Intent | null>;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onPay() {
    setLoading(true);
    try {
      const intent = await createIntent();
      if (!intent) throw new Error("Could not start payment");

      if (intent.isFake) {
        // Dev/demo: trigger the synthetic capture webhook.
        const res = await fetch("/api/dev/fake-capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: intent.orderId,
            amountPaise: intent.amountPaise,
          }),
        });
        if (!res.ok) throw new Error("Payment simulation failed");
        // webhook applies to ledger; give it a beat then refresh
        await new Promise((r) => setTimeout(r, 400));
        toast.success("Payment successful (test mode)");
        router.refresh();
        setLoading(false);
        return;
      }

      // Real Razorpay Checkout
      if (!window.Razorpay) throw new Error("Payment SDK not loaded");
      const rzp = new window.Razorpay({
        key: intent.keyId,
        order_id: intent.orderId,
        amount: intent.amountPaise,
        currency: "INR",
        name: "RentOS",
        description: "Rent payment",
        handler: () => {
          toast.success("Payment received — updating your dues…");
          // webhook is source of truth; poll-refresh a couple times
          setTimeout(() => router.refresh(), 1500);
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });
      rzp.open();
      setLoading(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Payment failed");
      setLoading(false);
    }
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" />
      <Button onClick={onPay} disabled={loading || amountPaise <= 0} className={className}>
        {loading ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Wallet className="size-4" />
        )}
        {label} {amountPaise > 0 && `· ${formatPaise(amountPaise)}`}
      </Button>
    </>
  );
}
