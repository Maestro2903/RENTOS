import { listDues } from "@/server/services/collections";
import { formatPaise } from "@/lib/money";
import { notify } from "./index";

/**
 * Queue a rent reminder for every tenant with outstanding dues. Idempotent
 * per (tenancy, date) via dedupeKey, so the daily cron won't double-queue.
 * Returns how many fresh reminders were queued.
 */
export async function queueRentReminders(
  orgId: string,
  asOf: string,
  appUrl: string,
): Promise<number> {
  const dues = await listDues(orgId);
  let queued = 0;
  for (const d of dues) {
    const id = await notify({
      orgId,
      templateKey: "rent_reminder",
      tenantId: d.tenantId,
      phone: d.phone,
      channel: "wa_deeplink",
      dedupeKey: `reminder:${d.tenancyId}:${asOf}`,
      params: {
        tenantName: d.name,
        amount: formatPaise(d.outstandingPaise),
        propertyName: d.propertyName,
        payUrl: `${appUrl}/t`, // their own page: they sign in with their PIN and pay there
      },
    });
    if (id) queued++;
  }
  return queued;
}
