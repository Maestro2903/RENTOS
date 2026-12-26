"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { recordManualPaymentAction } from "@/server/actions/tenants";
import type { OpenChargeRow } from "@/server/services/dues";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { chargeLines, type ChargeLine } from "@/lib/fines";

export function RecordPaymentButton({
  tenancyId,
  tenantId,
  outstandingPaise,
  openCharges,
}: {
  tenancyId: string;
  tenantId: string;
  outstandingPaise: number;
  openCharges: OpenChargeRow[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amountRupees, setAmountRupees] = useState(outstandingPaise / 100);
  const [mode, setMode] = useState<
    "cash" | "upi_manual" | "bank_transfer" | "cheque"
  >("cash");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { execute, isExecuting } = useAction(recordManualPaymentAction, {
    onSuccess() {
      toast.success("Payment recorded");
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      toast.error(error.serverError ?? "Could not record payment"),
  });

  const lines = chargeLines(openCharges);
  const paid = (c: ChargeLine) => c.ids.every((id) => selected.has(id));

  function toggle(c: ChargeLine) {
    const next = new Set(selected);
    const off = paid(c);
    c.ids.forEach((id) => (off ? next.delete(id) : next.add(id)));
    setSelected(next);
    // the amount follows what is ticked
    if (next.size > 0) setAmountRupees(openCharges.filter((o) => next.has(o.chargeId)).reduce((s, o) => s + o.outstandingPaise, 0) / 100);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Wallet className="size-4" /> Record payment
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {outstandingPaise > 0
              ? `${formatPaise(outstandingPaise)} outstanding`
              : "No dues — this will be recorded as advance credit"}
          </DialogDescription>
        </DialogHeader>

        {openCharges.length > 0 && (
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Pay for (tick none to clear the oldest first)
            </Label>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {lines.map((c) => (
                <label
                  key={c.ids[0]}
                  className="flex items-center gap-2 rounded-md border p-2 text-sm"
                >
                  <Checkbox
                    checked={paid(c)}
                    onCheckedChange={() => toggle(c)}
                  />
                  <span className="flex-1">
                    {c.description}
                    <span className="block text-xs text-muted-foreground">
                      {c.ids.length > 1 ? `${formatDisplayDate(c.from)} to ${formatDisplayDate(c.to)}` : `Due ${formatDisplayDate(c.from)}`}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {formatPaise(c.paise)}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label>Amount (₹)</Label>
            <Input
              type="number"
              min={0}
              value={amountRupees}
              onChange={(e) => setAmountRupees(Number(e.target.value) || 0)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Mode</Label>
            <Select
              value={mode}
              onValueChange={(v) => setMode(v as typeof mode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="upi_manual">UPI</SelectItem>
                <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button
            disabled={isExecuting || amountRupees <= 0}
            onClick={() =>
              execute({
                tenancyId,
                tenantId,
                amountRupees,
                paymentMode: mode,
                chargeIds: selected.size > 0 ? [...selected] : undefined,
              })
            }
          >
            {isExecuting ? "Recording…" : `Record ${formatPaise(amountRupees * 100)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
