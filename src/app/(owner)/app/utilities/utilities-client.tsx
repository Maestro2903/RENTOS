"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Gauge, Plus, Trash2, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { Card } from "@/components/ui/card";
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
import {
  addMeterAction,
  deleteMeterAction,
  listPropertyTenanciesAction,
  recordReadingAction,
} from "@/server/actions/meters";
import type { MeterRow } from "@/server/services/meters";
import { formatPaise } from "@/lib/money";

type Room = { id: string; name: string };

export function UtilitiesClient({
  meters,
  today,
}: {
  meters: MeterRow[];
  today: string;
}) {
  return (
    <div className="space-y-4">
      {meters.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No meters yet. Add one to bill electricity or water.
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {meters.map((m) => (
            <MeterCard key={m.id} meter={m} today={today} />
          ))}
        </div>
      )}
    </div>
  );
}

function MeterCard({ meter, today }: { meter: MeterRow; today: string }) {
  const router = useRouter();
  const del = useAction(deleteMeterAction, {
    onSuccess() {
      toast.success("Meter deleted");
      router.refresh();
    },
  });

  const scopeLabel =
    meter.scope === "room"
      ? `Room ${meter.roomName ?? ""}`
      : meter.scope === "tenant"
        ? meter.tenantName ?? "Tenant"
        : "Whole property";

  return (
    <Card className="gap-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950">
            {meter.utilityType === "water" ? (
              <Gauge className="size-4" />
            ) : (
              <Zap className="size-4" />
            )}
          </div>
          <div>
            <p className="font-medium">{meter.name}</p>
            <p className="text-xs text-muted-foreground">
              {scopeLabel} ·{" "}
              {meter.billingMethod === "unit"
                ? `${formatPaise(meter.costPerUnitPaise)}/unit`
                : `${formatPaise(meter.flatAmountPaise)} flat`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {meter.billingMethod === "unit" && (
            <Badge variant="secondary">Last: {meter.lastReading}</Badge>
          )}
          <RecordReadingButton meter={meter} today={today} />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            aria-label="Delete this meter"
            onClick={async () => {
              if (await ask({ title: "Delete this meter?", text: "Its readings go with it. Bills already added to dues stay.", action: "Delete" })) del.execute({ meterId: meter.id });
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function RecordReadingButton({
  meter,
  today,
}: {
  meter: MeterRow;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(meter.lastReading);
  const { execute, isExecuting } = useAction(recordReadingAction, {
    onSuccess({ data }) {
      toast.success(
        data
          ? `Billed ${formatPaise(data.totalPaise)} across ${data.occupants} tenant(s)`
          : "Reading recorded",
      );
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Record reading
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{meter.name} reading</DialogTitle>
        </DialogHeader>
        {meter.billingMethod === "unit" ? (
          <div className="grid gap-1.5">
            <Label>Current reading (units)</Label>
            <Input
              type="number"
              min={meter.lastReading}
              value={reading}
              onChange={(e) => setReading(Number(e.target.value) || 0)}
            />
            <p className="text-xs text-muted-foreground">
              Previous: {meter.lastReading} · consumed{" "}
              {Math.max(0, reading - meter.lastReading)} units ={" "}
              {formatPaise(
                Math.max(0, reading - meter.lastReading) *
                  meter.costPerUnitPaise,
              )}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Flat {formatPaise(meter.flatAmountPaise)} will be split across
            occupants.
          </p>
        )}
        <DialogFooter>
          <Button
            disabled={isExecuting}
            onClick={() =>
              execute({
                meterId: meter.id,
                currentReading:
                  meter.billingMethod === "unit" ? reading : meter.lastReading,
                readingDate: today,
                dueDate: today,
              })
            }
          >
            {isExecuting ? "Billing…" : "Generate bill"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddMeterButton({
  propertyId,
  rooms,
}: {
  propertyId: string;
  rooms: Room[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tenancies, setTenancies] = useState<
    { tenancyId: string; name: string; roomName: string }[]
  >([]);
  const [form, setForm] = useState({
    name: "",
    scope: "room" as "property" | "room" | "tenant",
    roomId: "",
    tenancyId: "",
    utilityType: "electricity" as "electricity" | "water",
    billingMethod: "unit" as "unit" | "flat",
    costPerUnitRupees: 8,
    flatAmountRupees: 0,
    initialReading: 0,
  });

  const loadTenancies = useAction(listPropertyTenanciesAction, {
    onSuccess({ data }) {
      if (data?.tenancies) setTenancies(data.tenancies);
    },
  });

  const { execute, isExecuting } = useAction(addMeterAction, {
    onSuccess() {
      toast.success("Meter added");
      setOpen(false);
      setForm((f) => ({ ...f, name: "" }));
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) loadTenancies.execute({ propertyId });
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Add meter
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add meter</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Meter name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Utility</Label>
              <Select
                value={form.utilityType}
                onValueChange={(v) =>
                  setForm({ ...form, utilityType: v as "electricity" | "water" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="electricity">Electricity</SelectItem>
                  <SelectItem value="water">Water</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Scope</Label>
              <Select
                value={form.scope}
                onValueChange={(v) =>
                  setForm({ ...form, scope: v as typeof form.scope })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="property">Whole property</SelectItem>
                  <SelectItem value="room">A room</SelectItem>
                  <SelectItem value="tenant">A tenant</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {form.scope === "room" && (
            <div className="grid gap-1.5">
              <Label>Room</Label>
              <Select
                value={form.roomId}
                onValueChange={(v) => setForm({ ...form, roomId: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick a room" />
                </SelectTrigger>
                <SelectContent>
                  {rooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      Room {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {form.scope === "tenant" && (
            <div className="grid gap-1.5">
              <Label>Tenant</Label>
              <Select
                value={form.tenancyId}
                onValueChange={(v) => setForm({ ...form, tenancyId: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick a tenant" />
                </SelectTrigger>
                <SelectContent>
                  {tenancies.map((t) => (
                    <SelectItem key={t.tenancyId} value={t.tenancyId}>
                      {t.name} · Room {t.roomName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Billing</Label>
              <Select
                value={form.billingMethod}
                onValueChange={(v) =>
                  setForm({ ...form, billingMethod: v as "unit" | "flat" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unit">Per unit</SelectItem>
                  <SelectItem value="flat">Flat amount</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.billingMethod === "unit" ? (
              <div className="grid gap-1.5">
                <Label>₹ / unit</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  value={form.costPerUnitRupees}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      costPerUnitRupees: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
            ) : (
              <div className="grid gap-1.5">
                <Label>Flat ₹</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.flatAmountRupees}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      flatAmountRupees: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
            )}
          </div>
          {form.billingMethod === "unit" && (
            <div className="grid gap-1.5">
              <Label>Starting reading</Label>
              <Input
                type="number"
                min={0}
                value={form.initialReading}
                onChange={(e) =>
                  setForm({ ...form, initialReading: Number(e.target.value) || 0 })
                }
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            disabled={
              isExecuting ||
              form.name.trim().length < 1 ||
              (form.scope === "room" && !form.roomId) ||
              (form.scope === "tenant" && !form.tenancyId)
            }
            onClick={() =>
              execute({
                propertyId,
                name: form.name,
                scope: form.scope,
                roomId: form.scope === "room" ? form.roomId : undefined,
                tenancyId: form.scope === "tenant" ? form.tenancyId : undefined,
                utilityType: form.utilityType,
                billingMethod: form.billingMethod,
                costPerUnitRupees: form.costPerUnitRupees,
                flatAmountRupees: form.flatAmountRupees,
                initialReading: form.initialReading,
              })
            }
          >
            {isExecuting ? "Adding…" : "Add meter"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
