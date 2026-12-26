"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { tenantLoginAction } from "@/server/actions/tenant-portal";

export function TenantLoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");

  const { execute, isExecuting } = useAction(tenantLoginAction, {
    onSuccess() {
      router.push("/t");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Login failed"),
  });

  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle>Tenant login</CardTitle>
        <CardDescription>
          Use the phone number and PIN you set during check-in.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="t-phone">Phone</Label>
          <Input
            id="t-phone"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="t-pin">PIN</Label>
          <Input
            id="t-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </div>
        <Button
          disabled={isExecuting || phone.length < 6 || pin.length < 4}
          onClick={() => execute({ phone, pin })}
        >
          {isExecuting ? "Signing in…" : "Log in"}
        </Button>
      </CardContent>
    </Card>
  );
}
