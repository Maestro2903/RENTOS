"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { MessageCircle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { DataTable } from "@/components/ui/data-table";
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
  addLeadAction,
  deleteLeadAction,
  updateLeadStatusAction,
} from "@/server/actions/leads";
import {
  LEAD_STATUS_LABEL,
  LEAD_STATUSES,
  type LeadRow,
} from "@/lib/leads";
import { formatDisplayDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { waLink } from "@/lib/wa";

const statusTone: Record<string, string> = {
  new: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  visit_planned:
    "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
  booked:
    "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  converted:
    "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  lost: "border-zinc-300 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900",
};

type Status = (typeof LEAD_STATUSES)[number];

export function LeadsClient({ leads }: { leads: LeadRow[] }) {
  const router = useRouter();
  const status = useAction(updateLeadStatusAction, {
    onSuccess() {
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const del = useAction(deleteLeadAction, {
    onSuccess() {
      toast.success("Lead removed");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const pick = (l: LeadRow) => (
    <Select value={l.status} onValueChange={(v) => status.execute({ leadId: l.id, status: v as Status })}>
      <SelectTrigger size="sm" aria-label={`Status of ${l.name}`} className={cn("w-34", statusTone[l.status])}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LEAD_STATUSES.map((s) => <SelectItem key={s} value={s}>{LEAD_STATUS_LABEL[s]}</SelectItem>)}
      </SelectContent>
    </Select>
  );
  const actions = (l: LeadRow) => (
    <div className="flex justify-end">
      <Button asChild variant="ghost" size="icon" className="max-sm:size-11">
        <a href={waLink(l.phone, `Hi ${l.name}, thanks for your interest!`)} target="_blank" rel="noreferrer" aria-label={`Message ${l.name} on WhatsApp`}><MessageCircle /></a>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Delete ${l.name}`}
        className="text-muted-foreground max-sm:size-11"
        onClick={async () => {
          if (await ask({ title: "Delete this lead?", text: `${l.name}, ${l.phone}. This cannot be undone.`, action: "Delete" })) del.execute({ leadId: l.id });
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
  const gone = (l: LeadRow) => l.status === "converted" || l.status === "lost";

  return (
    <DataTable
      rows={leads}
      id={(l) => l.id}
      search={(l) => `${l.name} ${l.phone} ${l.source ?? ""} ${l.note ?? ""}`}
      empty="No leads yet."
      tabs={[
        { key: "open", label: "Open", test: (l) => !gone(l), empty: "No open leads. Add the next person who asks about a bed." },
        { key: "done", label: "Closed", test: gone, empty: "No lead has been closed yet." },
      ]}
      columns={[
        { key: "name", label: "Name", cell: (l) => <span className="font-medium">{l.name}</span> },
        { key: "phone", label: "Phone", cell: (l) => <span className="whitespace-nowrap text-muted-foreground tabular-nums">{l.phone}</span> },
        { key: "source", label: "Came from", cell: (l) => <span className="text-muted-foreground">{l.source}</span> },
        { key: "wants", label: "Wants it from", cell: (l) => <span className="whitespace-nowrap text-muted-foreground">{l.expectedDoj && formatDisplayDate(l.expectedDoj)}</span> },
        { key: "note", label: "Note", className: "max-w-56", cell: (l) => <span className="block truncate text-muted-foreground" title={l.note ?? undefined}>{l.note}</span> },
        { key: "status", label: "Status", className: "w-42", cell: pick },
        { key: "do", label: "", end: true, className: "w-24", cell: actions },
      ]}
      card={(l) => (
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{l.name}</p>
              <p className="text-xs text-muted-foreground">{[l.phone, l.source, l.expectedDoj && `from ${formatDisplayDate(l.expectedDoj)}`].filter(Boolean).join(" · ")}</p>
              {l.note && <p className="mt-1 text-xs text-muted-foreground">{l.note}</p>}
            </div>
            {actions(l)}
          </div>
          {pick(l)}
        </div>
      )}
    />
  );
}

export function AddLeadButton({
  propertyId,
  today,
}: {
  propertyId: string | null;
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    source: "Walk-in",
    expectedDoj: today,
    note: "",
  });

  const { execute, isExecuting } = useAction(addLeadAction, {
    onSuccess() {
      toast.success("Lead added");
      setOpen(false);
      setForm({ name: "", phone: "", source: "Walk-in", expectedDoj: today, note: "" });
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Add lead
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add lead</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Phone</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Source</Label>
              <Select
                value={form.source}
                onValueChange={(v) => setForm({ ...form, source: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Walk-in">Walk-in</SelectItem>
                  <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                  <SelectItem value="Referral">Referral</SelectItem>
                  <SelectItem value="Justdial">Justdial</SelectItem>
                  <SelectItem value="Magicbricks">Magicbricks</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Wants to join</Label>
              <Input
                type="date"
                value={form.expectedDoj}
                onChange={(e) =>
                  setForm({ ...form, expectedDoj: e.target.value })
                }
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Note</Label>
            <Input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || form.name.trim().length < 2 || form.phone.length < 6}
            onClick={() =>
              execute({
                propertyId: propertyId ?? undefined,
                name: form.name,
                phone: form.phone,
                source: form.source,
                expectedDoj: form.expectedDoj || undefined,
                note: form.note || undefined,
              })
            }
          >
            {isExecuting ? "Adding…" : "Add lead"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
