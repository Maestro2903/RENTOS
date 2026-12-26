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
import { bulkAddChargeAction } from "@/server/actions/rent";

export function BulkChargeButton({
  propertyId,
  today,
}: {
  propertyId: string;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    chargeType: "utility_electricity" as
      | "utility_electricity"
      | "utility_water"
      | "maintenance"
      | "other",
    description: "",
    amountRupees: 0,
    dueDate: today,
    split: "each" as "each" | "divide",
  });

  const { execute, isExecuting } = useAction(bulkAddChargeAction, {
    onSuccess({ data }) {
      toast.success(`Charge added to ${data?.count} tenants`);
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus className="size-4" /> Bulk charge
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add charge to all tenants</DialogTitle>
          <DialogDescription>
            Adds this charge to every active tenant of the property.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Type</Label>
              <Select
                value={form.chargeType}
                onValueChange={(v) =>
                  setForm({ ...form, chargeType: v as typeof form.chargeType })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="utility_electricity">
                    Electricity
                  </SelectItem>
                  <SelectItem value="utility_water">Water</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Due date</Label>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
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
              <Label>Apply as</Label>
              <Select
                value={form.split}
                onValueChange={(v) =>
                  setForm({ ...form, split: v as "each" | "divide" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="each">This amount each</SelectItem>
                  <SelectItem value="divide">Divide equally</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={
              isExecuting ||
              !form.description.trim() ||
              form.amountRupees <= 0
            }
            onClick={() =>
              execute({
                propertyId,
                chargeType: form.chargeType,
                description: form.description,
                amountRupees: form.amountRupees,
                dueDate: form.dueDate,
                split: form.split,
              })
            }
          >
            {isExecuting ? "Adding…" : "Add charge"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
