import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listAnnouncements } from "@/server/services/announcements";
import { AnnouncementsClient } from "./announcements-client";

export const metadata = { title: "Announcements — RentOS" };

export default async function AnnouncementsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.announcements.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const items = await listAnnouncements(ctx.orgId, { propertyId });

  return (
    <Page title="Announcements" about="Every tenant of the property sees these on their page.">
      <AnnouncementsClient
        items={items}
        propertyId={active.mode === "one" ? active.propertyId : null}
      />
    </Page>
  );
}
