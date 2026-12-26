import { Building2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { getJoinContext } from "@/server/services/join";
import { getTenancyBalance } from "@/server/services/ledger";
import { getOpenChargesForTenancy } from "@/server/services/dues";
import { PublicPayCard } from "./public-pay-card";

export const metadata = { title: "Pay rent — RentOS" };

export default async function PublicPayPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ctx = await getJoinContext(token);

  return (
    <div className="min-h-svh bg-muted/30">
      <header className="flex h-14 items-center gap-2 border-b bg-background px-4">
        <Building2 className="size-5 text-primary" />
        <span className="font-semibold">RentOS</span>
      </header>
      <main className="mx-auto max-w-md p-4">
        {!ctx ? (
          <Card className="mt-8">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              This payment link is invalid or has expired.
            </CardContent>
          </Card>
        ) : (
          <PayInner token={token} tenancyId={ctx.tenancyId} name={ctx.name} property={ctx.propertyName} />
        )}
      </main>
    </div>
  );
}

async function PayInner({
  token,
  tenancyId,
  name,
  property,
}: {
  token: string;
  tenancyId: string;
  name: string;
  property: string;
}) {
  const [balance, openCharges] = await Promise.all([
    getTenancyBalance(tenancyId),
    getOpenChargesForTenancy(tenancyId),
  ]);

  return (
    <PublicPayCard
      token={token}
      name={name}
      propertyName={property}
      outstandingPaise={balance.outstandingPaise}
      openCharges={openCharges}
    />
  );
}
