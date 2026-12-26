"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PayButton } from "@/components/tenant/pay-button";
import { createPublicPaymentAction } from "@/server/actions/tenant-portal";
import type { OpenChargeRow } from "@/server/services/dues";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { chargeLines } from "@/lib/fines";

const labels: Record<string, string> = {
  rent: "Rent",
  security_deposit: "Deposit",
  late_fine: "Late fine",
  utility_electricity: "Electricity",
  utility_water: "Water",
  maintenance: "Maintenance",
  other: "Other",
};

export function PublicPayCard({
  token,
  name,
  propertyName,
  outstandingPaise,
  openCharges,
}: {
  token: string;
  name: string;
  propertyName: string;
  outstandingPaise: number;
  openCharges: OpenChargeRow[];
}) {
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardDescription>
          {name} · {propertyName}
        </CardDescription>
        <CardTitle className="text-3xl tabular-nums">
          {outstandingPaise > 0 ? formatPaise(outstandingPaise) : "No dues"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {outstandingPaise > 0 ? (
          <>
            <div className="space-y-1.5">
              {chargeLines(openCharges).map((c) => (
                <div
                  key={c.ids[0]}
                  className="flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">
                      {c.ids.length > 1 ? c.description : (labels[c.chargeType] ?? c.chargeType)}
                    </Badge>
                    <span className="text-muted-foreground">
                      {c.ids.length > 1 ? `since ${formatDisplayDate(c.from)}` : `due ${formatDisplayDate(c.from)}`}
                    </span>
                  </div>
                  <span className="tabular-nums">
                    {formatPaise(c.paise)}
                  </span>
                </div>
              ))}
            </div>
            <PayButton
              amountPaise={outstandingPaise}
              label="Pay now"
              className="w-full"
              createIntent={async () => {
                const res = await createPublicPaymentAction({ token });
                return res?.data ?? null;
              }}
            />
          </>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Everything is paid up. Thank you!
          </p>
        )}
      </CardContent>
    </Card>
  );
}
