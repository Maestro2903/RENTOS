import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getTenantSession } from "@/server/tenant-auth";
import { getTenantHome } from "@/server/services/tenant-portal";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";
import { passbookLines } from "@/lib/fines";

export const metadata = { title: "Payments — RentOS" };

export default async function TenantPaymentsPage() {
  const session = await getTenantSession();
  if (!session) redirect("/t/login");
  const home = await getTenantHome(session.orgId, session.tenantId);
  if (!home) redirect("/t");

  const payments = home.passbook.filter(
    (e) => e.kind === "transaction" && e.txnType === "payment",
  );
  const dues = passbookLines(home.passbook.filter((e) => e.kind === "charge"));

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/t">
          <ArrowLeft className="size-4" /> Back
        </Link>
      </Button>
      <h1 className="text-lg font-semibold">Payments & receipts</h1>

      <Tabs defaultValue="history">
        <TabsList>
          <TabsTrigger value="history">Payments</TabsTrigger>
          <TabsTrigger value="dues">Charges</TabsTrigger>
        </TabsList>
        <TabsContent value="history" className="space-y-2">
          {payments.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              No payments yet.
            </Card>
          ) : (
            payments.map((p) => (
              <Card
                key={p.id}
                className={`flex-row items-center gap-3 p-3 ${p.voided ? "opacity-50" : ""}`}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`font-medium ${p.voided ? "line-through" : ""}`}>
                      {formatPaise(p.amountPaise)}
                    </p>
                    {p.paymentMode && (
                      <Badge variant="secondary" className="capitalize">
                        {p.paymentMode.replace("_", " ")}
                      </Badge>
                    )}
                    {p.voided && <Badge variant="outline">Voided</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(p.date.slice(0, 10))}
                  </p>
                </div>
                {!p.voided && (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={`/api/receipts/${p.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Download className="size-4" /> Receipt
                    </a>
                  </Button>
                )}
              </Card>
            ))
          )}
        </TabsContent>
        <TabsContent value="dues" className="space-y-2">
          {dues.map((d) => (
            <Card
              key={d.id}
              className={`flex-row items-center justify-between p-3 ${d.voided ? "opacity-50" : ""}`}
            >
              <div>
                <p className={d.voided ? "line-through" : ""}>{d.label}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDisplayDate(d.date.slice(0, 10))}
                </p>
              </div>
              <span className="tabular-nums text-red-600">
                {formatPaise(d.amountPaise)}
              </span>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
