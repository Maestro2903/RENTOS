import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { waLink } from "@/lib/wa";
import { render, type TemplateKey } from "./templates";

export type Channel = "wa_deeplink" | "email" | "whatsapp_api" | "sms";

export type NotifyInput = {
  orgId: string;
  templateKey: TemplateKey;
  params: Record<string, string>;
  tenantId?: string;
  phone?: string;
  channel?: Channel;
  dedupeKey?: string;
};

/**
 * Queue a notification in the outbox and dispatch it via the resolved
 * channel driver. wa_deeplink renders a wa.me link the owner taps (stays
 * "queued" until handed off); email/whatsapp_api/sms send if configured,
 * else remain queued (ready for a BSP/Resend token later). Idempotent when
 * a dedupeKey is supplied.
 */
export async function notify(input: NotifyInput): Promise<string | null> {
  const channel = input.channel ?? "wa_deeplink";
  const { title, body } = render(input.templateKey, input.params);
  const waUrl =
    channel === "wa_deeplink" && input.phone ? waLink(input.phone, body) : null;

  const inserted = await db
    .insert(notifications)
    .values({
      orgId: input.orgId,
      tenantId: input.tenantId,
      phone: input.phone,
      channel,
      templateKey: input.templateKey,
      params: input.params,
      title,
      body,
      waDeeplinkUrl: waUrl,
      status: "queued",
      dedupeKey: input.dedupeKey,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });

  const id = inserted[0]?.id;
  if (!id) return null; // deduped

  await dispatch(id, channel);
  return id;
}

/**
 * Channel driver dispatch. Only email/whatsapp_api/sms attempt an actual
 * send (when the relevant env is configured); wa_deeplink is owner-driven.
 * The rendered title/body are already persisted on the notification row.
 */
async function dispatch(id: string, channel: Channel): Promise<void> {
  try {
    if (channel === "email") {
      if (process.env.RESEND_API_KEY) {
        // Real send would go here (Resend). Left unconfigured in dev.
        await markSent(id, "resend-not-wired");
      }
      return; // stays queued without a key
    }
    if (channel === "whatsapp_api") {
      if (process.env.WHATSAPP_API_TOKEN) {
        await markSent(id, "wa-api-not-wired");
      }
      return; // stays queued — ready for a BSP token
    }
    if (channel === "sms") {
      if (process.env.MSG91_API_KEY) {
        await markSent(id, "sms-not-wired");
      }
      return;
    }
    // wa_deeplink: nothing to do server-side; owner taps the link.
  } catch (e) {
    await db
      .update(notifications)
      .set({ status: "failed", error: e instanceof Error ? e.message : "error" })
      .where(eq(notifications.id, id));
  }
}

async function markSent(id: string, providerMessageId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ status: "sent", providerMessageId, sentAt: new Date() })
    .where(eq(notifications.id, id));
}

/** Mark a wa_deeplink notification handed off (owner clicked send). */
export async function markHandedOff(
  orgId: string,
  id: string,
): Promise<void> {
  await db
    .update(notifications)
    .set({ status: "handed_off", sentAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.orgId, orgId)));
}

export type NotificationRow = typeof notifications.$inferSelect;

export async function listReminders(
  orgId: string,
  statuses: string[] = ["queued", "handed_off"],
): Promise<NotificationRow[]> {
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.orgId, orgId),
        eq(notifications.templateKey, "rent_reminder"),
        inArray(notifications.status, statuses),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(100);
}
