import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTenantSession } from "@/server/tenant-auth";
import { listTickets } from "@/server/services/complaints";
import { TenantComplaints } from "./tenant-complaints";

export const metadata = { title: "Complaints — RentOS" };

export default async function TenantComplaintsPage() {
  const session = await getTenantSession();
  if (!session) redirect("/t/login");

  const tickets = await listTickets(session.orgId, {
    tenantId: session.tenantId,
  });

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/t">
          <ArrowLeft className="size-4" /> Back
        </Link>
      </Button>
      <TenantComplaints tickets={tickets} />
    </div>
  );
}
