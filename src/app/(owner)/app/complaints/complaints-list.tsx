"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateTicketStatusAction } from "@/server/actions/complaints";
import type { TicketListItem } from "@/server/services/complaints";
import { formatDisplayDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const statusTone: Record<string, string> = {
  open: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  in_progress:
    "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  resolved:
    "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  rejected: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900",
};

const statusLabel: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  rejected: "Rejected",
};

function Status({ t }: { t: TicketListItem }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(updateTicketStatusAction, {
    onSuccess() {
      toast.success("Status updated");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  return (
    <Select
      value={t.status}
      disabled={isExecuting}
      onValueChange={(v) => execute({ ticketId: t.id, status: v as "open" | "in_progress" | "resolved" | "rejected" })}
    >
      <SelectTrigger size="sm" aria-label={`Status of ${t.title}`} className={cn("w-32", statusTone[t.status])}>
        <SelectValue>{statusLabel[t.status]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {Object.entries(statusLabel).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function What({ t }: { t: TicketListItem }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {t.attachmentKey && (
        <a href={`/api/files/${t.attachmentKey}`} target="_blank" rel="noreferrer" aria-label="Open the photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/files/${t.attachmentKey}`} alt="" className="size-9 rounded-md object-cover" />
        </a>
      )}
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium"><span className="truncate">{t.title}</span>{t.priority === "urgent" && <Badge variant="destructive">Urgent</Badge>}</p>
        <p className="text-xs text-muted-foreground">CMP-{String(t.code).padStart(4, "0")} · {t.category}</p>
        {t.status === "resolved" && t.rating != null && (
          <p className="mt-0.5 flex gap-0.5" aria-label={`Rated ${t.rating} of 5`}>
            {Array.from({ length: 5 }, (_, i) => <Star key={i} className={cn("size-3", i < t.rating! ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />)}
          </p>
        )}
      </div>
    </div>
  );
}
const from = (t: TicketListItem) => `${t.tenantName ?? "Raised by staff"}${t.roomName ? ` · Room ${t.roomName}` : ""}`;
const closed = (t: TicketListItem) => t.status === "resolved" || t.status === "rejected";

export function ComplaintsList({ tickets }: { tickets: TicketListItem[] }) {
  return (
    <DataTable
      rows={tickets}
      id={(t) => t.id}
      search={(t) => `${t.title} ${t.category} ${from(t)} CMP-${String(t.code).padStart(4, "0")}`}
      empty="No complaints yet."
      tabs={[
        { key: "open", label: "Open", test: (t) => !closed(t), empty: "Nothing is broken. No open complaints." },
        { key: "closed", label: "Closed", test: closed, empty: "No closed complaints yet." },
      ]}
      columns={[
        { key: "what", label: "Complaint", cell: (t) => <What t={t} /> },
        { key: "from", label: "From", cell: (t) => <span className="text-muted-foreground">{from(t)}</span> },
        { key: "who", label: "Handled by", cell: (t) => <span className="text-muted-foreground">{t.assignedToName ?? "Nobody yet"}</span> },
        { key: "date", label: "Raised", cell: (t) => <span className="whitespace-nowrap text-muted-foreground">{formatDisplayDate(t.createdAt.slice(0, 10))}</span> },
        { key: "status", label: "Status", className: "w-40", cell: (t) => <Status t={t} /> },
      ]}
      card={(t) => (
        <div className="space-y-2.5">
          <What t={t} />
          <div className="flex items-end justify-between gap-3">
            <p className="text-xs text-muted-foreground">{from(t)}<br />{formatDisplayDate(t.createdAt.slice(0, 10))}</p>
            <Status t={t} />
          </div>
        </div>
      )}
    />
  );
}
