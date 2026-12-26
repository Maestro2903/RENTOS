"use client";

import Link from "next/link";
import { Ban, Download, MoreHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { DataTable } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { voidPaymentAction } from "@/server/actions/tenants";
import type { CollectionRow } from "@/server/services/collections";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const modes: Record<string, string> = { cash: "Cash", upi_manual: "UPI", bank_transfer: "Bank transfer", cheque: "Cheque", razorpay: "Razorpay" };
const mode = (c: CollectionRow) => (c.paymentMode ? (modes[c.paymentMode] ?? c.paymentMode.replaceAll("_", " ")) : "");

export function CollectionsList({ collections, totalPaise }: { collections: CollectionRow[]; totalPaise: number }) {
  const router = useRouter();
  const { execute: voidPayment } = useAction(voidPaymentAction, {
    onSuccess() {
      toast.success("Payment voided");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const cancel = async (c: CollectionRow) => {
    if (await ask({ title: "Void this payment?", text: `${formatPaise(c.amountPaise)} from ${c.tenantName} goes back to being due. The entry stays in the passbook, marked as voided.`, action: "Void payment" }))
      voidPayment({ txnId: c.txnId, tenantId: c.tenantId, reason: "Voided from collections" });
  };
  const amount = (c: CollectionRow) => <span className={cn("font-medium tabular-nums", c.voided ? "text-muted-foreground line-through" : "text-emerald-600 dark:text-emerald-400")}>{formatPaise(c.amountPaise)}</span>;
  const menu = (c: CollectionRow) =>
    !c.voided && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`More for ${c.tenantName}`} className="max-sm:size-11"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <a href={`/api/receipts/${c.txnId}`} target="_blank" rel="noreferrer"><Download /> Download receipt</a>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void cancel(c)}><Ban /> Void payment</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

  return (
    <DataTable
      rows={collections}
      id={(c) => c.txnId}
      href={(c) => `/app/tenants/${c.tenantId}`}
      search={(c) => `${c.tenantName} ${c.propertyName} room ${c.roomName} ${mode(c)} ${formatDisplayDate(c.receivedAt.slice(0, 10))}`}
      empty="No payments yet."
      summary={<>Total <span className="font-medium text-foreground tabular-nums">{formatPaise(totalPaise)}</span></>}
      tabs={[
        { key: "in", label: "Received", test: (c) => !c.voided, empty: "No payments recorded yet." },
        { key: "void", label: "Voided", test: (c) => c.voided, empty: "No payment has been voided." },
      ]}
      columns={[
        { key: "name", label: "Tenant", cell: (c) => <Link href={`/app/tenants/${c.tenantId}`} className="font-medium hover:underline">{c.tenantName}</Link> },
        { key: "room", label: "Room", cell: (c) => <span className="text-muted-foreground">{c.propertyName} · {c.roomName}</span> },
        { key: "mode", label: "Paid by", cell: (c) => mode(c) && <Badge variant="secondary">{mode(c)}</Badge> },
        { key: "date", label: "Date", cell: (c) => <span className="whitespace-nowrap text-muted-foreground">{formatDisplayDate(c.receivedAt.slice(0, 10))}</span> },
        { key: "sum", label: "Amount", end: true, cell: amount },
        { key: "do", label: "", end: true, className: "w-14", cell: menu },
      ]}
      card={(c) => (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{c.tenantName}</p>
            <p className="text-xs text-muted-foreground">Room {c.roomName} · {mode(c)} · {formatDisplayDate(c.receivedAt.slice(0, 10))}</p>
          </div>
          {amount(c)}
          {menu(c)}
        </div>
      )}
    />
  );
}
