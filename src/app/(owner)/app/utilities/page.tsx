import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listMeters, listRoomsForMeter } from "@/server/services/meters";
import { AddMeterButton, UtilitiesClient } from "./utilities-client";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "Utilities — RentOS" };

export default async function UtilitiesPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.utilities.canView) notFound();
  const active = await getActiveProperty(ctx);

  if (active.mode !== "one") {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <h1 className="text-xl font-semibold">Utilities</h1>
        <p className="text-sm text-muted-foreground">
          {active.mode === "none"
            ? "Add a property first."
            : "Select a single property to manage its meters."}
        </p>
        {active.mode === "none" && (
          <Button asChild>
            <Link href="/app/onboarding">Add property</Link>
          </Button>
        )}
      </div>
    );
  }

  const [meters, rooms] = await Promise.all([
    listMeters(ctx.orgId, active.propertyId),
    listRoomsForMeter(ctx.orgId, active.propertyId),
  ]);

  return (
    <Page title="Utilities" about="Record a reading and the bill is split between the people in the room." actions={<AddMeterButton propertyId={active.propertyId} rooms={rooms} />}>
      <UtilitiesClient meters={meters} today={todayIST()} />
    </Page>
  );
}
