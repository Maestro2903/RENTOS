import { notFound } from "next/navigation";
import { Figure, Figures, Page } from "@/components/shell/page";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { getTicketCounts, listTickets } from "@/server/services/complaints";
import { ComplaintsList } from "./complaints-list";

export const metadata = { title: "Complaints — RentOS" };

export default async function ComplaintsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.complaints.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const [tickets, counts] = await Promise.all([
    listTickets(ctx.orgId, { propertyId }),
    getTicketCounts(ctx.orgId, propertyId),
  ]);

  return (
    <Page title="Complaints" fill>
      <Figures>
        <Figure label="Total" value={counts.total} />
        <Figure label="Open" value={counts.open + counts.inProgress} />
        <Figure label="Urgent" value={counts.urgent} tone={counts.urgent > 0 ? "bad" : undefined} />
      </Figures>
      <ComplaintsList tickets={tickets} />
    </Page>
  );
}
