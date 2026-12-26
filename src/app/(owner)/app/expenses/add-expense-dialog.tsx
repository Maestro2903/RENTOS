"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import { addExpenseAction } from "@/server/actions/expenses";

const CATEGORIES = [
  "Electricity",
  "Water",
  "Salaries",
  "Groceries",
  "Repairs",
  "Cleaning",
  "Internet",
  "Rent",
  "Other",
];

export function AddExpenseButton({
  propertyId,
  today,
}: {
  propertyId: string;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    category: "Electricity",
    description: "",
    amountRupees: 0,
    paidBy: "",
    vendor: "",
    expenseDate: today,
  });

  const { execute, isExecuting } = useAction(addExpenseAction, {
    onSuccess() {
      toast.success("Expense added");
      setOpen(false);
      setForm((f) => ({ ...f, description: "", amountRupees: 0, vendor: "" }));
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Add expense
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add expense</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Date</Label>
              <Input
                type="date"
                value={form.expenseDate}
                onChange={(e) =>
                  setForm({ ...form, expenseDate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Description</Label>
            <Input
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min={0}
                value={form.amountRupees}
                onChange={(e) =>
                  setForm({ ...form, amountRupees: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Vendor (optional)</Label>
              <Input
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Paid by (optional)</Label>
            <Input
              value={form.paidBy}
              onChange={(e) => setForm({ ...form, paidBy: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || form.amountRupees <= 0}
            onClick={() =>
              execute({
                propertyId,
                category: form.category,
                description: form.description || undefined,
                amountRupees: form.amountRupees,
                paidBy: form.paidBy || undefined,
                vendor: form.vendor || undefined,
                expenseDate: form.expenseDate,
              })
            }
          >
            {isExecuting ? "Adding…" : "Add expense"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
