import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OccupancyCard } from "@/components/inventory/occupancy-card";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import {
  getInventoryTree,
  getOccupancySummary,
} from "@/server/services/inventory";
import { RoomsGrid } from "./rooms-grid";
import { AddFloorButton } from "./add-dialogs";
import { RoomsImport } from "./rooms-import";

export const metadata = { title: "Rooms & Beds — RentOS" };

export default async function RoomsPage() {
  const ctx = await getSessionContext();
  const active = await getActiveProperty(ctx);

  if (active.mode === "none") {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 py-24 text-center">
        <Building2 className="size-10 text-muted-foreground" />
        <div>
          <h1 className="text-lg font-semibold">No property yet</h1>
          <p className="text-sm text-muted-foreground">
            Set up your first property with floors, rooms and beds.
          </p>
        </div>
        <Button asChild>
          <Link href="/app/onboarding">Add property</Link>
        </Button>
      </div>
    );
  }

  if (active.mode === "all") {
    // Rooms are managed per property; under "All properties" show each
    // property's occupancy summary with a hint to switch.
    const summaries = await Promise.all(
      active.properties.map(async (p) => ({
        property: p,
        summary: await getOccupancySummary(ctx.orgId, p.id),
      })),
    );
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Rooms & Beds</h1>
          <Button asChild variant="outline">
            <Link href="/app/onboarding">Add property</Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Select a property from the switcher above to manage its rooms.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {summaries.map(({ property, summary }) => (
            <div key={property.id}>
              <p className="mb-1 text-sm font-medium">{property.name}</p>
              <OccupancyCard summary={summary} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const [tree, summary] = await Promise.all([
    getInventoryTree(ctx.orgId, active.propertyId),
    getOccupancySummary(ctx.orgId, active.propertyId),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Rooms & Beds</h1>
        <div className="flex gap-2">
          <RoomsImport propertyId={active.propertyId} />
          <AddFloorButton propertyId={active.propertyId} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <RoomsGrid floors={tree} />
        <div className="order-first lg:sticky lg:top-18 lg:order-last lg:self-start">
          <OccupancyCard summary={summary} />
        </div>
      </div>
    </div>
  );
}
