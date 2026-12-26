"use client";

import { useState } from "react";
import { Check, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { DueTenant } from "@/server/services/collections";
import { formatPaise } from "@/lib/money";
import { waLink, rentReminderText } from "@/lib/wa";
import { cn } from "@/lib/utils";

/**
 * Bulk reminder as a click-through queue. Browsers block opening many tabs
 * at once, so we present one wa.me link per defaulter and track which have
 * been sent — honest UX that matches how owners actually blast reminders.
 */
export function BulkRemindButton({ dues }: { dues: DueTenant[] }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<Set<string>>(new Set());

  if (dues.length === 0) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setSent(new Set());
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Send className="size-4" /> Bulk remind
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send reminders</DialogTitle>
          <DialogDescription>
            Tap each to open WhatsApp with a prefilled message. {sent.size} of{" "}
            {dues.length} sent.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {dues.map((d) => {
            const isSent = sent.has(d.tenancyId);
            return (
              <a
                key={d.tenancyId}
                href={waLink(
                  d.phone,
                  rentReminderText({
                    tenantName: d.name,
                    amount: formatPaise(d.outstandingPaise),
                    propertyName: d.propertyName,
                  }),
                )}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  setSent((prev) => new Set(prev).add(d.tenancyId))
                }
                className={cn(
                  "flex items-center gap-3 rounded-md border p-2.5 text-sm transition-colors",
                  isSent
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950"
                    : "hover:bg-muted",
                )}
              >
                <div
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full",
                    isSent
                      ? "bg-emerald-500 text-white"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {isSent ? (
                    <Check className="size-4" />
                  ) : (
                    <MessageCircle className="size-4" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Room {d.roomName} · {formatPaise(d.outstandingPaise)}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
