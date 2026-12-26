import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { getPropertySettings } from "@/server/services/inventory";
import { db } from "@/server/db";
import { properties } from "@/server/db/schema";
import { and, eq } from "drizzle-orm";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings — RentOS" };

export default async function SettingsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.settings.canView) notFound();
  const active = await getActiveProperty(ctx);

  if (active.mode === "none") {
    return (
      <div className="mx-auto max-w-2xl py-24 text-center">
        <p className="mb-4 text-sm text-muted-foreground">
          Add a property first to configure its settings.
        </p>
        <Button asChild>
          <Link href="/app/onboarding">Add property</Link>
        </Button>
      </div>
    );
  }

  if (active.mode === "all") {
    return (
      <div className="mx-auto max-w-2xl py-24 text-center text-sm text-muted-foreground">
        Settings are per property — pick one from the switcher above.
      </div>
    );
  }

  const [property] = await db
    .select()
    .from(properties)
    .where(
      and(eq(properties.id, active.propertyId), eq(properties.orgId, ctx.orgId)),
    );
  const settings = await getPropertySettings(ctx.orgId, active.propertyId);

  if (!property || !settings) return null;

  return (
    <Page title="Settings" about={property.name}>
      <SettingsForm
        property={{
          id: property.id,
          name: property.name,
          addressLine: property.addressLine ?? "",
          city: property.city ?? "",
          pincode: property.pincode ?? "",
        }}
        settings={{
          rentCycleType:
            settings.rentCycleType === "doj_anniversary"
              ? "doj_anniversary"
              : "month_start",
          gracePeriodDays: settings.gracePeriodDays,
          lateFineEnabled: settings.lateFineEnabled,
          lateFineRupeesPerDay: settings.lateFinePaisePerDay / 100,
          noticePeriodDays: settings.noticePeriodDays,
          onlinePaymentsEnabled: settings.onlinePaymentsEnabled,
          cashPaymentsEnabled: settings.cashPaymentsEnabled,
          partialPaymentsAllowed: settings.partialPaymentsAllowed,
          gstin: settings.gstin ?? "",
          receiptTerms: settings.receiptTerms ?? "",
        }}
      />
    </Page>
  );
}
