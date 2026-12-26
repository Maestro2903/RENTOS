import { notFound } from "next/navigation";
import { Page } from "@/components/shell/page";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listTenants, listVacantBeds } from "@/server/services/tenants";
import { todayIST } from "@/lib/dates";
import { AddTenantButton } from "./add-tenant-dialog";
import { TenantsImport } from "./tenants-import";
import { TenantsList } from "./tenants-list";

export const metadata = { title: "Tenants — RentOS" };

export default async function TenantsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.tenants.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const [activeTenants, formerTenants] = await Promise.all([
    listTenants(ctx.orgId, { propertyId, status: "active" }),
    listTenants(ctx.orgId, { propertyId, status: "moved_out" }),
  ]);

  const vacantBeds =
    active.mode === "one"
      ? await listVacantBeds(ctx.orgId, active.propertyId)
      : [];

  return (
    <Page
      title="Tenants"
      about={active.mode === "one" ? undefined : "Pick one property at the top to add tenants."}
      fill
      actions={
        active.mode === "one" && (
          <>
            <TenantsImport propertyId={active.propertyId} />
            <AddTenantButton vacantBeds={vacantBeds} today={todayIST()} />
          </>
        )
      }
    >
      <TenantsList active={activeTenants} former={formerTenants} />
    </Page>
  );
}
