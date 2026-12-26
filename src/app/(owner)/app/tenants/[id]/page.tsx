import { Figure, Figures } from "@/components/shell/page";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Phone } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusChip } from "@/components/tenants/status-chip";
import { getSessionContext } from "@/server/context";
import { getTenantDetail, listVacantBeds } from "@/server/services/tenants";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate, todayIST } from "@/lib/dates";
import { Passbook } from "./passbook";
import { RecordPaymentButton } from "./record-payment";
import { KycControls } from "./kyc-controls";
import { StayTab } from "./stay-tab";

export default async function TenantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getSessionContext();
  if (!ctx.permissions.tenants.canView) notFound();
  const detail = await getTenantDetail(ctx.orgId, id);
  if (!detail) notFound();

  const { tenant, tenancy, balance } = detail;
  const openCharges = await getOpenChargesForTenancy(tenancy.id);
  const vacantBeds =
    tenancy.status === "active"
      ? await listVacantBeds(ctx.orgId, detail.propertyId)
      : [];

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/app/tenants">
          <ArrowLeft className="size-4" /> Tenants
        </Link>
      </Button>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center">
          <Avatar className="size-14">
            {tenant.photoUrl && (
              <AvatarImage src={tenant.photoUrl} alt={tenant.name} />
            )}
            <AvatarFallback className="text-lg">
              {tenant.name
                .split(" ")
                .map((p) => p[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h1 className="text-lg font-semibold">{tenant.name}</h1>
            <p className="text-sm text-muted-foreground">
              {detail.propertyName} · Room {detail.roomName} · Bed{" "}
              {detail.bedLabel} · Joined {formatDisplayDate(tenancy.doj)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              <StatusChip prefix="KYC" status={tenant.kycStatus} />
              <StatusChip prefix="Agreement" status={tenant.agreementStatus} />
              <StatusChip
                prefix="Police"
                status={tenant.policeVerificationStatus}
              />
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={`tel:${tenant.phone}`}>
              <Phone className="size-4" /> {tenant.phone}
            </a>
          </Button>
        </CardContent>
      </Card>

      <Figures>
        <Figure label="Rent / month" value={formatPaise(tenancy.rentPaise)} />
        <Figure
          label="Deposit held"
          value={formatPaise(balance.depositHeldPaise)}
        />
        <Figure
          label="Outstanding"
          value={formatPaise(balance.outstandingPaise)}
          tone={balance.outstandingPaise > 0 ? "bad" : undefined}
        />
      </Figures>

      <Tabs defaultValue="passbook">
        <TabsList>
          <TabsTrigger value="passbook">Passbook</TabsTrigger>
          <TabsTrigger value="stay">Stay</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>

        <TabsContent value="passbook" className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              {balance.advancePaise > 0 && (
                <p className="text-sm text-emerald-600">
                  Advance credit: {formatPaise(balance.advancePaise)}
                </p>
              )}
            </div>
            <RecordPaymentButton
              tenancyId={tenancy.id}
              tenantId={tenant.id}
              outstandingPaise={balance.outstandingPaise}
              openCharges={openCharges}
            />
          </div>
          <Passbook entries={detail.passbook} tenantId={tenant.id} />
        </TabsContent>

        <TabsContent value="stay" className="space-y-3">
          <StayTab
            tenancyId={tenancy.id}
            tenantId={tenant.id}
            status={tenancy.status}
            doj={tenancy.doj}
            noticeDate={tenancy.noticeDate}
            expectedLeaveDate={tenancy.expectedLeaveDate}
            actualLeaveDate={tenancy.actualLeaveDate}
            roomBed={`Room ${detail.roomName} · Bed ${detail.bedLabel}`}
            rentPaise={tenancy.rentPaise}
            vacantBeds={vacantBeds}
            today={todayIST()}
          />
        </TabsContent>

        <TabsContent value="profile" className="space-y-3">
          <KycControls
            tenantId={tenant.id}
            kycStatus={tenant.kycStatus}
            agreementStatus={tenant.agreementStatus}
            policeVerificationStatus={tenant.policeVerificationStatus}
            kycRejectReason={tenant.kycRejectReason}
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Detail label="Phone" value={tenant.phone} />
              <Detail label="Email" value={tenant.email} />
              <Detail label="Guardian" value={tenant.guardianName} />
              <Detail label="Guardian phone" value={tenant.guardianPhone} />
              <Detail label="Occupation" value={tenant.occupation} />
              <Detail
                label="Permanent address"
                value={tenant.permanentAddress}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words">{value || <span className="text-muted-foreground">Not given</span>}</p>
    </div>
  );
}
