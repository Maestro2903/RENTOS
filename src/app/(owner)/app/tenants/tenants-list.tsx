"use client";

import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { StatusChip } from "@/components/tenants/status-chip";
import type { TenantListItem } from "@/server/services/tenants";
import { formatPaise } from "@/lib/money";

type Row = TenantListItem & { former: boolean };
const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

function Who({ t }: { t: Row }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar className="size-8">
        {t.photoUrl && <AvatarImage src={t.photoUrl} alt="" />}
        <AvatarFallback className="text-xs">{initials(t.name)}</AvatarFallback>
      </Avatar>
      <Link href={`/app/tenants/${t.tenantId}`} className="truncate font-medium hover:underline">{t.name}</Link>
      {t.status === "booking" && <Badge variant="secondary">Booking</Badge>}
    </div>
  );
}
const papers = (t: Row) => (
  <div className="flex flex-wrap gap-1">
    <StatusChip prefix="KYC" status={t.kycStatus} />
    <StatusChip prefix="Agreement" status={t.agreementStatus} />
    <StatusChip prefix="Police" status={t.policeVerificationStatus} />
  </div>
);

export function TenantsList({ active, former }: { active: TenantListItem[]; former: TenantListItem[] }) {
  const rows: Row[] = [...active.map((t) => ({ ...t, former: false })), ...former.map((t) => ({ ...t, former: true }))];
  return (
    <DataTable
      rows={rows}
      id={(t) => t.tenancyId}
      href={(t) => `/app/tenants/${t.tenantId}`}
      search={(t) => `${t.name} ${t.propertyName} room ${t.roomName} ${t.bedLabel}`}
      empty="No tenants yet."
      tabs={[
        { key: "active", label: "Active", test: (t) => !t.former, empty: "No tenants yet. Add one to a vacant bed and they get a joining link to fill in the rest." },
        { key: "due", label: "Owes money", test: (t) => !t.former && t.outstandingPaise > 0, empty: "Everyone has paid." },
        { key: "former", label: "Former", test: (t) => t.former, empty: "No former tenants yet." },
      ]}
      columns={[
        { key: "name", label: "Tenant", cell: (t) => <Who t={t} /> },
        { key: "bed", label: "Bed", cell: (t) => <span className="whitespace-nowrap text-muted-foreground">Room {t.roomName} · {t.bedLabel.split("-").pop()}</span> },
        { key: "papers", label: "Papers", cell: papers },
        { key: "rent", label: "Rent a month", end: true, cell: (t) => formatPaise(t.rentPaise) },
        { key: "due", label: "Due", end: true, cell: (t) => (t.outstandingPaise > 0 ? <span className="font-medium text-red-600 dark:text-red-400">{formatPaise(t.outstandingPaise)}</span> : <span className="text-muted-foreground">Nothing</span>) },
      ]}
      card={(t) => (
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><Who t={t} /><p className="mt-0.5 pl-11 text-xs text-muted-foreground">Room {t.roomName} · Bed {t.bedLabel.split("-").pop()}</p></div>
            <div className="text-right text-sm tabular-nums">
              <p>{formatPaise(t.rentPaise)}</p>
              {t.outstandingPaise > 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400">{formatPaise(t.outstandingPaise)} due</p>}
            </div>
          </div>
          <div className="pl-11">{papers(t)}</div>
        </div>
      )}
    />
  );
}
