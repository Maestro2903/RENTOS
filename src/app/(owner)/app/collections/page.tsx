import { notFound } from "next/navigation";
import { Page } from "@/components/shell/page";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listCollections } from "@/server/services/collections";
import { CollectionsList } from "./collections-list";

export const metadata = { title: "Collections — RentOS" };

export default async function CollectionsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.collections.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const collections = await listCollections(ctx.orgId, { propertyId });
  const total = collections
    .filter((c) => !c.voided)
    .reduce((s, c) => s + c.amountPaise, 0);

  return (
    <Page title="Collections" about="Every payment received, with its receipt." fill>
      <CollectionsList collections={collections} totalPaise={total} />
    </Page>
  );
}
