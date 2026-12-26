"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  tenantRaiseTicketAction,
  tenantRateTicketAction,
} from "@/server/actions/tenant-complaints";
import type { TicketListItem } from "@/server/services/complaints";
import { formatDisplayDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const statusLabel: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  rejected: "Rejected",
};

const CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Furniture",
  "Cleaning",
  "Internet",
  "Appliances",
  "Other",
];

export function TenantComplaints({ tickets }: { tickets: TicketListItem[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Complaints</h1>
        <RaiseComplaintButton />
      </div>
      {tickets.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No complaints yet. Tap “Raise” if something needs fixing.
        </Card>
      ) : (
        tickets.map((t) => <TicketCard key={t.id} t={t} />)
      )}
    </div>
  );
}

function TicketCard({ t }: { t: TicketListItem }) {
  const router = useRouter();
  const { execute } = useAction(tenantRateTicketAction, {
    onSuccess() {
      toast.success("Thanks for rating!");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Card className="gap-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">{t.title}</p>
          <p className="text-xs text-muted-foreground">
            CMP-{String(t.code).padStart(4, "0")} · {t.category} ·{" "}
            {formatDisplayDate(t.createdAt.slice(0, 10))}
          </p>
          {t.assignedToName && (
            <p className="text-xs text-muted-foreground">
              Handled by {t.assignedToName}
            </p>
          )}
        </div>
        <Badge variant={t.status === "resolved" ? "default" : "secondary"}>
          {statusLabel[t.status]}
        </Badge>
      </div>
      {t.status === "resolved" && t.rating == null && (
        <div className="flex items-center gap-1 pt-1">
          <span className="text-xs text-muted-foreground">Rate it:</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => execute({ ticketId: t.id, rating: n })}
            >
              <Star className="size-5 text-amber-400 hover:fill-amber-400" />
            </button>
          ))}
        </div>
      )}
      {t.rating != null && (
        <div className="flex items-center gap-0.5 pt-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={cn(
                "size-4",
                i < t.rating! ? "fill-amber-400 text-amber-400" : "text-muted",
              )}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function RaiseComplaintButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "Plumbing",
    location: "room" as "room" | "common_area",
    priority: "normal" as "normal" | "urgent",
  });

  const { execute, isExecuting } = useAction(tenantRaiseTicketAction, {
    async onSuccess({ data }) {
      // optional photo upload
      if (data?.id && fileRef) {
        const fd = new FormData();
        fd.append("file", fileRef);
        await fetch(`/api/tenant/complaints/${data.id}/upload`, {
          method: "POST",
          body: fd,
        }).catch(() => {});
      }
      toast.success("Complaint raised");
      setOpen(false);
      setForm({
        title: "",
        description: "",
        category: "Plumbing",
        location: "room",
        priority: "normal",
      });
      setFileRef(null);
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  const [fileRef, setFileRef] = useState<File | null>(null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" /> Raise
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Raise a complaint</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>What&apos;s the issue?</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Details (optional)</Label>
            <Textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </div>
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
              <Label>Location</Label>
              <Select
                value={form.location}
                onValueChange={(v) =>
                  setForm({ ...form, location: v as "room" | "common_area" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="room">My room</SelectItem>
                  <SelectItem value="common_area">Common area</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Photo (optional)</Label>
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => setFileRef(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Mark as urgent</Label>
            <Switch
              checked={form.priority === "urgent"}
              onCheckedChange={(c) =>
                setForm({ ...form, priority: c ? "urgent" : "normal" })
              }
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || form.title.trim().length < 2}
            onClick={() =>
              execute({
                title: form.title,
                description: form.description || undefined,
                category: form.category,
                location: form.location,
                priority: form.priority,
              })
            }
          >
            {isExecuting ? "Submitting…" : "Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
