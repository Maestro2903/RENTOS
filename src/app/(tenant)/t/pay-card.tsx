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
import { createTenantPaymentAction } from "@/server/actions/tenant-portal";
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
  joining_fee: "Joining fee",
  other: "Other",
};

export function TenantPayCard({
  outstandingPaise,
  advancePaise,
  openCharges,
}: {
  outstandingPaise: number;
  advancePaise: number;
  openCharges: OpenChargeRow[];
}) {
  if (outstandingPaise <= 0) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30">
        <CardContent className="py-6 text-center">
          <p className="font-medium text-emerald-700 dark:text-emerald-300">
            You&apos;re all paid up 🎉
          </p>
          {advancePaise > 0 && (
            <p className="text-sm text-muted-foreground">
              Advance credit: {formatPaise(advancePaise)}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardDescription>Total due</CardDescription>
        <CardTitle className="text-3xl tabular-nums text-red-600">
          {formatPaise(outstandingPaise)}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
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
          label="Pay all dues"
          className="w-full"
          createIntent={async () => {
            const res = await createTenantPaymentAction({});
            return res?.data ?? null;
          }}
        />
      </CardContent>
    </Card>
  );
}
