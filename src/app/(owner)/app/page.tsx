import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OccupancyCard } from "@/components/inventory/occupancy-card";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { getOccupancySummary } from "@/server/services/inventory";
import { getMoneySummary, listCollections, listDues } from "@/server/services/collections";
import { getActiveComplaintsCount } from "@/server/services/complaints";
import { getNeedsAttention } from "@/server/services/attention";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate, monthBounds, todayIST } from "@/lib/dates";

export default async function DashboardPage() {
  const ctx = await getSessionContext();
  const active = await getActiveProperty(ctx);

  if (active.mode === "none") {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 py-24 text-center">
        <div>
          <h1 className="text-lg font-semibold">
            Welcome, {ctx.userName.split(" ")[0]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Set up your first property to start managing rooms, tenants and
            rent.
          </p>
        </div>
        <Button asChild>
          <Link href="/app/onboarding">
            Add your property <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    );
  }

  const propertyId = active.mode === "one" ? active.propertyId : undefined;
  const can = ctx.permissions;
  const [summary, money, activeComplaints, attention, payments, dues] = await Promise.all([
    getOccupancySummary(ctx.orgId, propertyId),
    getMoneySummary(ctx.orgId, {
      propertyId,
      monthStartISO: monthBounds(todayIST()).start,
    }),
    getActiveComplaintsCount(ctx.orgId, propertyId),
    getNeedsAttention(ctx.orgId, propertyId),
    can.collections.canView ? listCollections(ctx.orgId, { propertyId }) : [],
    can.dues.canView ? listDues(ctx.orgId, { propertyId }) : [],
  ]);

  const metrics = [
    {
      label: "This Month's Collection",
      value: formatPaise(money.collectedThisMonthPaise),
      href: "/app/collections",
    },
    {
      label: "Total Pending Dues",
      value: formatPaise(money.totalOutstandingPaise),
      href: "/app/dues",
    },
    {
      label: "Total Vacancy",
      value: `${summary.vacant} bed${summary.vacant === 1 ? "" : "s"}`,
      href: "/app/rooms",
    },
    {
      label: "Occupancy Rate",
      value:
        summary.occupancyRate === null ? "—" : `${summary.occupancyRate}%`,
      href: "/app/rooms",
    },
    {
      label: "Active Complaints",
      value: String(activeComplaints),
      href: "/app/complaints",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">
          Welcome, {ctx.userName.split(" ")[0]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {active.mode === "one"
            ? `Here's what's happening at ${active.property.name} today.`
            : `Here's what's happening across your ${active.properties.length} properties today.`}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-6 lg:grid-cols-5">
        {metrics.map((m, i) => (
          <Link key={m.label} href={m.href} className={cn("bg-card px-4 py-4 transition-colors hover:bg-muted/60", i === 0 ? "col-span-2 lg:col-span-1" : i < 3 ? "sm:col-span-2 lg:col-span-1" : "sm:col-span-3 lg:col-span-1")}>
            <p className="text-xs text-muted-foreground">{m.label}</p>
            <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums">{m.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
        <section className="overflow-hidden rounded-xl border bg-card">
          <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
            <AlertTriangle className="size-4 text-amber-500" /> Needs attention
          </h2>
          {attention.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing needs you right now.</p>}
          <div className="divide-y">
            {attention.map((a, i) => (
              <Link key={i} href={a.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/60">
                <span>{a.label}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </section>
        <OccupancyCard summary={summary} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {can.dues.canView && (
          <Latest
            title="Biggest dues"
            href="/app/dues"
            empty="Everyone has paid."
            rows={[...dues].sort((a, b) => b.outstandingPaise - a.outstandingPaise).slice(0, 5).map((d) => ({ id: d.tenancyId, tenantId: d.tenantId, name: d.name, note: `Room ${d.roomName} · since ${formatDisplayDate(d.oldestDueDate)}`, paise: d.outstandingPaise }))}
            tone="text-red-600 dark:text-red-400"
          />
        )}
        {can.collections.canView && (
          <Latest
            title="Latest payments"
            href="/app/collections"
            empty="No payments yet."
            rows={payments.filter((p) => !p.voided).slice(0, 5).map((p) => ({ id: p.txnId, tenantId: p.tenantId, name: p.tenantName, note: `Room ${p.roomName} · ${formatDisplayDate(p.receivedAt.slice(0, 10))}`, paise: p.amountPaise }))}
            tone="text-emerald-600 dark:text-emerald-400"
          />
        )}
      </div>
    </div>
  );
}

function Latest({ title, href, empty, rows, tone }: { title: string; href: string; empty: string; tone: string; rows: { id: string; tenantId: string; name: string; note: string; paise: number }[] }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between border-b py-2 pr-2 pl-4">
        <h2 className="text-sm font-medium">{title}</h2>
        <Button asChild variant="ghost" size="sm"><Link href={href}>See all</Link></Button>
      </div>
      {rows.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{empty}</p>}
      <div className="divide-y">
        {rows.map((r) => (
          <Link key={r.id} href={`/app/tenants/${r.tenantId}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm transition-colors hover:bg-muted/60">
            <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.note}</span></span>
            <span className={cn("font-medium tabular-nums", tone)}>{formatPaise(r.paise)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
