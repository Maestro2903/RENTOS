"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { updatePropertySettingsAction } from "@/server/actions/inventory";
import { rupeesToPaise } from "@/lib/money";

type Props = {
  property: {
    id: string;
    name: string;
    addressLine: string;
    city: string;
    pincode: string;
  };
  settings: {
    rentCycleType: "month_start" | "doj_anniversary";
    gracePeriodDays: number;
    lateFineEnabled: boolean;
    lateFineRupeesPerDay: number;
    noticePeriodDays: number;
    onlinePaymentsEnabled: boolean;
    cashPaymentsEnabled: boolean;
    partialPaymentsAllowed: boolean;
    gstin: string;
    receiptTerms: string;
  };
};

export function SettingsForm({ property, settings }: Props) {
  const [form, setForm] = useState({ ...property, ...settings });
  const { execute, isExecuting } = useAction(updatePropertySettingsAction, {
    onSuccess: () => toast.success("Settings saved"),
    onError: ({ error }) => toast.error(error.serverError ?? "Failed to save"),
  });

  function save() {
    execute({
      propertyId: property.id,
      name: form.name,
      addressLine: form.addressLine || undefined,
      city: form.city || undefined,
      pincode: form.pincode || undefined,
      rentCycleType: form.rentCycleType,
      gracePeriodDays: form.gracePeriodDays,
      lateFineEnabled: form.lateFineEnabled,
      lateFinePaisePerDay: rupeesToPaise(form.lateFineRupeesPerDay),
      noticePeriodDays: form.noticePeriodDays,
      onlinePaymentsEnabled: form.onlinePaymentsEnabled,
      cashPaymentsEnabled: form.cashPaymentsEnabled,
      partialPaymentsAllowed: form.partialPaymentsAllowed,
      gstin: form.gstin || undefined,
      receiptTerms: form.receiptTerms || undefined,
    });
  }

  return (
    <div className="space-y-4">
      <Section title="Property profile">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Property name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Address</Label>
            <Input
              value={form.addressLine}
              onChange={(e) =>
                setForm({ ...form, addressLine: e.target.value })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label>City</Label>
            <Input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Pincode</Label>
            <Input
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            />
          </div>
        </div>
      </Section>

      <Section title="Rent rules" about="Applied when new tenants join; existing stays keep their terms.">
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>Rent cycle</Label>
            <Select
              value={form.rentCycleType}
              onValueChange={(v) =>
                setForm({
                  ...form,
                  rentCycleType: v as "month_start" | "doj_anniversary",
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month_start">
                  1st of every month (pro-rated joining month)
                </SelectItem>
                <SelectItem value="doj_anniversary">
                  Date of joining every month
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>Automatic late fine</Label>
              <p className="text-xs text-muted-foreground">
                Added daily after the grace period
              </p>
            </div>
            <Switch
              checked={form.lateFineEnabled}
              onCheckedChange={(c) => setForm({ ...form, lateFineEnabled: c })}
            />
          </div>
          {form.lateFineEnabled && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Fine per day (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.lateFineRupeesPerDay}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      lateFineRupeesPerDay: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Grace period (days)</Label>
                <Input
                  type="number"
                  min={0}
                  max={28}
                  value={form.gracePeriodDays}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gracePeriodDays: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label>Notice period (days)</Label>
            <Input
              type="number"
              min={0}
              max={120}
              value={form.noticePeriodDays}
              onChange={(e) =>
                setForm({
                  ...form,
                  noticePeriodDays: Number(e.target.value) || 0,
                })
              }
            />
          </div>
        </div>
      </Section>

      <Section title="Payments and receipts">
        <div className="grid gap-4">
          {(
            [
              ["onlinePaymentsEnabled", "Allow online payments"],
              ["cashPaymentsEnabled", "Allow cash payments"],
              ["partialPaymentsAllowed", "Allow partial payments"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between">
              <Label>{label}</Label>
              <Switch
                checked={form[key]}
                onCheckedChange={(c) => setForm({ ...form, [key]: c })}
              />
            </div>
          ))}
          <div className="grid gap-1.5">
            <Label>GSTIN (shown on receipts)</Label>
            <Input
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Receipt terms / note</Label>
            <Textarea
              value={form.receiptTerms}
              onChange={(e) =>
                setForm({ ...form, receiptTerms: e.target.value })
              }
            />
          </div>
        </div>
      </Section>

      <div className="sticky bottom-0 border-t bg-background py-3 max-md:bottom-14">
        <Button onClick={save} disabled={isExecuting} className="max-sm:h-11 max-sm:w-full">
          {isExecuting ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </div>
  );
}

/** One group of settings: what it is on the left, its fields on the right. */
function Section({ title, about, children }: { title: string; about?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t py-6 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,18rem)_minmax(0,36rem)] md:gap-10">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {about && <p className="mt-1 text-sm text-muted-foreground">{about}</p>}
      </div>
      {children}
    </section>
  );
}
