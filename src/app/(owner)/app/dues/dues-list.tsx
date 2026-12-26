"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import type { DueTenant } from "@/server/services/collections";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { waLink, rentReminderText } from "@/lib/wa";

const chargeLabels: Record<string, string> = {
  rent: "Rent",
  security_deposit: "Deposit",
  late_fine: "Late fine",
  utility_electricity: "Electricity",
  utility_water: "Water",
  maintenance: "Maintenance",
  joining_fee: "Joining fee",
  booking_token: "Token",
  other: "Other",
};
const made = (d: DueTenant) => d.breakdown.map((b) => `${chargeLabels[b.chargeType] ?? b.chargeType} ${formatPaise(b.paise)}`).join(" · ");

function Actions({ d }: { d: DueTenant }) {
  return (
    <div className="flex gap-2 max-md:*:h-11 max-md:*:flex-1 md:justify-end">
      <Button asChild size="sm" variant="outline">
        <a
          href={waLink(d.phone, rentReminderText({ tenantName: d.name, amount: formatPaise(d.outstandingPaise), propertyName: d.propertyName }))}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle /> Remind
        </a>
      </Button>
      <Button asChild size="sm">
        <Link href={`/app/tenants/${d.tenantId}`}>Collect</Link>
      </Button>
    </div>
  );
}

export function DuesList({ dues }: { dues: DueTenant[] }) {
  return (
    <DataTable
      rows={dues}
      id={(d) => d.tenancyId}
      href={(d) => `/app/tenants/${d.tenantId}`}
      search={(d) => `${d.name} ${d.phone} ${d.propertyName} room ${d.roomName} ${d.bedLabel}`}
      empty="Everyone has paid. Nothing is due."
      columns={[
        { key: "name", label: "Tenant", cell: (d) => <Link href={`/app/tenants/${d.tenantId}`} className="font-medium hover:underline">{d.name}</Link> },
        { key: "bed", label: "Bed", cell: (d) => <span className="whitespace-nowrap text-muted-foreground">Room {d.roomName} · {d.bedLabel.split("-").pop()}</span> },
        { key: "for", label: "What for", className: "max-w-64 lg:max-w-sm", cell: (d) => <span className="block truncate text-muted-foreground" title={made(d)}>{made(d)}</span> },
        { key: "since", label: "Since", cell: (d) => <span className="whitespace-nowrap text-muted-foreground">{formatDisplayDate(d.oldestDueDate)}</span> },
        { key: "due", label: "Due", end: true, cell: (d) => <span className="font-medium text-red-600 dark:text-red-400">{formatPaise(d.outstandingPaise)}</span> },
        { key: "do", label: "", end: true, cell: (d) => <Actions d={d} /> },
      ]}
      card={(d) => (
        <div className="space-y-3">
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{d.name}</p>
              <p className="text-xs text-muted-foreground">Room {d.roomName} · Bed {d.bedLabel.split("-").pop()} · since {formatDisplayDate(d.oldestDueDate)}</p>
            </div>
            <p className="font-semibold text-red-600 tabular-nums dark:text-red-400">{formatPaise(d.outstandingPaise)}</p>
          </div>
          <p className="text-xs text-muted-foreground">{made(d)}</p>
          <Actions d={d} />
        </div>
      )}
    />
  );
}
