import { notFound } from "next/navigation";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listLeads } from "@/server/services/leads";
import { Page } from "@/components/shell/page";
import { AddLeadButton, LeadsClient } from "./leads-client";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "Leads — RentOS" };

export default async function LeadsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.leads.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const leads = await listLeads(ctx.orgId, propertyId);

  const one = active.mode === "one" ? active.propertyId : null;
  return (
    <Page title="Leads" about="People who asked about a bed." fill actions={<AddLeadButton propertyId={one} today={todayIST()} />}>
      <LeadsClient leads={leads} />
    </Page>
  );
}
