"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { markHandedOff } from "@/server/services/notifications";
import { queueRentReminders } from "@/server/services/notifications/reminders";
import { todayIST } from "@/lib/dates";
import { authorize } from "@/server/authz/authorize";
import { authActionClient } from "./safe-action";

export const markReminderSentAction = authActionClient
  .inputSchema(z.object({ id: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "dues", "edit");
    await markHandedOff(ctx.orgId, parsedInput.id);
    revalidatePath("/app/reminders");
    return { ok: true };
  });

/** Manually regenerate today's reminder queue (owner button). */
export const generateRemindersAction = authActionClient
  .action(async ({ ctx }) => {
    authorize(ctx, "dues", "edit");
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
    const queued = await queueRentReminders(ctx.orgId, todayIST(), appUrl);
    revalidatePath("/app/reminders");
    return { queued };
  });
