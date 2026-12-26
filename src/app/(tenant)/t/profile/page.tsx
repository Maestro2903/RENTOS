import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getTenantSession } from "@/server/tenant-auth";
import { getTenantHome } from "@/server/services/tenant-portal";
import { formatPaise } from "@/lib/money";
import { GiveNoticeCard } from "./give-notice";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "My profile — RentOS" };

export default async function TenantProfilePage() {
  const session = await getTenantSession();
  if (!session) redirect("/t/login");
  const home = await getTenantHome(session.orgId, session.tenantId);
  if (!home) redirect("/t");

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/t">
          <ArrowLeft className="size-4" /> Back
        </Link>
      </Button>
      <h1 className="text-lg font-semibold">My profile</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Stay details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <Row label="Name" value={session.name} />
          <Row label="Property" value={home.propertyName} />
          <Row label="Room / bed" value={home.roomBed} />
          <Row label="Rent" value={`${formatPaise(home.rentPaise)}/month`} />
          <Row
            label="Deposit held"
            value={formatPaise(home.balance.depositHeldPaise)}
          />
        </CardContent>
      </Card>

      <GiveNoticeCard
        noticeDate={home.noticeDate}
        expectedLeaveDate={home.expectedLeaveDate}
        today={todayIST()}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
