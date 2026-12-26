import { redirect } from "next/navigation";
import Link from "next/link";
import { FileText, UserRound, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getTenantSession } from "@/server/tenant-auth";
import { getTenantHome } from "@/server/services/tenant-portal";
import { listAnnouncements } from "@/server/services/announcements";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { passbookLines } from "@/lib/fines";
import { TenantPayCard } from "./pay-card";
import { LogoutButton } from "./logout-button";

export const metadata = { title: "My stay — RentOS" };

export default async function TenantHomePage() {
  const session = await getTenantSession();
  if (!session) redirect("/t/login");

  const home = await getTenantHome(session.orgId, session.tenantId);
  const announcements = await listAnnouncements(session.orgId, { limit: 3 });
  if (!home) {
    return (
      <Card className="mt-8">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          We couldn&apos;t find an active stay for your account.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-lg font-semibold">Hi, {session.name.split(" ")[0]}</p>
          <p className="text-sm text-muted-foreground">
            {home.propertyName} · {home.roomBed}
          </p>
        </div>
        <LogoutButton />
      </div>

      <TenantPayCard
        outstandingPaise={home.balance.outstandingPaise}
        advancePaise={home.balance.advancePaise}
        openCharges={home.openCharges}
      />

      {announcements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Announcements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id}>
                <p className="text-sm font-medium">{a.title}</p>
                <p className="text-sm text-muted-foreground">{a.body}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDisplayDate(a.createdAt.slice(0, 10))}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Button asChild variant="outline" className="h-auto flex-col gap-1 py-4">
          <Link href="/t/payments">
            <FileText className="size-5" />
            <span className="text-xs">Payments</span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto flex-col gap-1 py-4">
          <Link href="/t/complaints">
            <Wrench className="size-5" />
            <span className="text-xs">Complaints</span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto flex-col gap-1 py-4">
          <Link href="/t/profile">
            <UserRound className="size-5" />
            <span className="text-xs">Profile</span>
          </Link>
        </Button>
      </div>

      {home.passbook.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {passbookLines(home.passbook).slice(0, 5).map((e) => (
              <div
                key={`${e.kind}-${e.id}`}
                className="flex items-center justify-between text-sm"
              >
                <div>
                  <p className={e.voided ? "line-through" : ""}>{e.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(e.date.slice(0, 10))}
                  </p>
                </div>
                <span
                  className={
                    e.kind === "charge" ? "text-red-600" : "text-emerald-600"
                  }
                >
                  {e.kind === "charge" ? "+" : "−"}
                  {formatPaise(e.amountPaise)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
