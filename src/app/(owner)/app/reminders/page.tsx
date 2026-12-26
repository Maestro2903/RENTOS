import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import { getSessionContext } from "@/server/context";
import { listReminders } from "@/server/services/notifications";
import { RemindersClient } from "./reminders-client";

export const metadata = { title: "Reminders — RentOS" };

export default async function RemindersPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.dues.canView) notFound();
  const reminders = await listReminders(ctx.orgId);

  return (
    <Page title="Reminders" about="Written every day for tenants with dues. You send them from your own WhatsApp.">
      <RemindersClient
        reminders={reminders.map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          waUrl: r.waDeeplinkUrl,
          status: r.status,
          createdAt:
            r.createdAt instanceof Date
              ? r.createdAt.toISOString()
              : String(r.createdAt),
        }))}
      />
    </Page>
  );
}
