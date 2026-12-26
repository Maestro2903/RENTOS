"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Download, MoreVertical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { voidPaymentAction } from "@/server/actions/tenants";
import type { PassbookEntry } from "@/server/services/tenants";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { passbookLines } from "@/lib/fines";
import { cn } from "@/lib/utils";

export function Passbook({
  entries,
  tenantId,
}: {
  entries: PassbookEntry[];
  tenantId: string;
}) {
  const { execute: voidPayment } = useAction(voidPaymentAction, {
    onSuccess: () => toast.success("Payment voided"),
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const [voidingId, setVoidingId] = useState<string | null>(null);

  if (entries.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No transactions yet.
      </p>
    );
  }

  return (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      {passbookLines(entries).map((e) => {
        const isCharge = e.kind === "charge";
        return (
          <div
            key={`${e.kind}-${e.id}`}
            className={cn(
              "flex items-center gap-3 px-3.5 py-3",
              e.voided && "opacity-50",
            )}
          >
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full",
                isCharge
                  ? "bg-red-100 text-red-600 dark:bg-red-950"
                  : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950",
              )}
            >
              {isCharge ? (
                <ArrowUpRight className="size-4" />
              ) : (
                <ArrowDownLeft className="size-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p
                  className={cn(
                    "truncate text-sm font-medium",
                    e.voided && "line-through",
                  )}
                >
                  {e.label}
                </p>
                {e.paymentMode && (
                  <Badge variant="secondary" className="capitalize">
                    {e.paymentMode.replace("_", " ")}
                  </Badge>
                )}
                {e.voided && <Badge variant="outline">Voided</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">
                {formatDisplayDate(e.date.slice(0, 10))}
                {e.periodStart && e.periodEnd && (
                  <>
                    {" · "}
                    {formatDisplayDate(e.periodStart)} –{" "}
                    {formatDisplayDate(e.periodEnd)}
                  </>
                )}
              </p>
            </div>
            <p
              className={cn(
                "text-sm font-semibold tabular-nums",
                isCharge ? "text-red-600" : "text-emerald-600",
                e.voided && "line-through",
              )}
            >
              {isCharge ? "+" : "−"}
              {formatPaise(e.amountPaise)}
            </p>
            {e.kind === "transaction" &&
              e.txnType === "payment" &&
              !e.voided && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="More" className="max-sm:size-11">
                      <MoreVertical className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <a
                        href={`/api/receipts/${e.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Download className="size-4" /> Download receipt
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={voidingId === e.id}
                      onSelect={async () => {
                        if (!(await ask({ title: "Void this payment?", text: `${formatPaise(e.amountPaise)} goes back to being due. The entry stays in the passbook, marked as voided.`, action: "Void payment" }))) return;
                        setVoidingId(e.id);
                        voidPayment({
                          txnId: e.id,
                          tenantId,
                          reason: "Voided by owner",
                        });
                      }}
                    >
                      Void payment
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
          </div>
        );
      })}
    </div>
  );
}
