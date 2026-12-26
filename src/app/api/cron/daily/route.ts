import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { orgs } from "@/server/db/schema";
import { runRentEngine } from "@/server/services/rent-engine/post";
import { queueRentReminders } from "@/server/services/notifications/reminders";
import { todayIST } from "@/lib/dates";

/**
 * Daily rent + late-fine posting for every org. Idempotent at the DB layer
 * (deterministic source keys), so a missed or double run is harmless.
 * Protected by CRON_SECRET; wired to Vercel Cron in production.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
  }

  const asOf = todayIST();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://rentos.app";
  const allOrgs = await db.select({ id: orgs.id }).from(orgs);

  let rentChargesPosted = 0;
  let lateFinesPosted = 0;
  let remindersQueued = 0;
  const failedOrgs: string[] = [];
  // Isolate each org so one org's transient failure can't skip the rest.
  for (const org of allOrgs) {
    try {
      const res = await runRentEngine(org.id, { asOf });
      rentChargesPosted += res.rentChargesPosted;
      lateFinesPosted += res.lateFinesPosted;
      // Queue reminders after posting so today's new dues are included.
      remindersQueued += await queueRentReminders(org.id, asOf, appUrl);
    } catch (e) {
      failedOrgs.push(org.id);
      console.error(`cron: org ${org.id} failed`, e);
    }
  }

  return NextResponse.json({
    asOf,
    orgs: allOrgs.length,
    rentChargesPosted,
    lateFinesPosted,
    remindersQueued,
    failedOrgs,
  });
}
