"use client";

import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { BedDouble, Snowflake } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { bedStatusMeta } from "@/components/inventory/bed-status";
import {
  addBedAction,
  toggleBedDisabledAction,
} from "@/server/actions/inventory";
import type { FloorNode } from "@/server/services/inventory";
import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/utils";
import { AddRoomButton, EditRoomButton } from "./add-dialogs";

const sharingLabel = (n: number, ac: boolean) =>
  `${["", "Single", "Double", "Triple", "Four", "Five", "Six"][n] ?? n} sharing${ac ? " · AC" : ""}`;

function BedChip({
  bed,
}: {
  bed: FloorNode["rooms"][number]["beds"][number];
}) {
  const meta = bedStatusMeta[bed.status];
  const { execute: toggle } = useAction(toggleBedDisabledAction, {
    onSuccess: () =>
      toast.success(bed.isDisabled ? "Bed unblocked" : "Bed blocked"),
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium max-sm:min-h-10 max-sm:px-3",
            meta.chip,
          )}
        >
          <BedDouble className="size-3" />
          {bed.label.split("-").pop()}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56" align="start">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Bed {bed.label}</p>
            <Badge variant="outline" className={meta.chip}>
              {meta.label}
            </Badge>
          </div>
          {bed.monthlyRentPaise != null && (
            <p className="text-sm text-muted-foreground">
              Rent override: {formatPaise(bed.monthlyRentPaise)}
            </p>
          )}
          {bed.status === "vacant" || bed.status === "disabled" ? (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() =>
                toggle({ bedId: bed.id, disabled: !bed.isDisabled })
              }
            >
              {bed.isDisabled ? "Unblock bed" : "Block bed"}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              This bed is taken. <Link href="/app/tenants" className="text-foreground underline underline-offset-2">Open Tenants</Link>
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function RoomsGrid({ floors }: { floors: FloorNode[] }) {
  const { execute: addBed } = useAction(addBedAction, {
    onSuccess: () => toast.success("Bed added"),
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  if (floors.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        No floors yet — add one to get started.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {floors.map((floor) => (
        <section key={floor.id}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {floor.name}
            </h2>
            <AddRoomButton floorId={floor.id} />
          </div>
          {floor.rooms.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              No rooms on this floor yet.
            </p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-3">
              {floor.rooms.map((room) => (
                <Card key={room.id} className="gap-3 py-4">
                  <CardHeader className="px-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold">Room {room.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
                          {room.hasAc && <Snowflake className="size-3" />}
                          {sharingLabel(room.sharingType, room.hasAc)}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">{formatPaise(room.monthlyRentPaise)} a bed</p>
                      </div>
                      <EditRoomButton room={room} />
                    </div>
                  </CardHeader>
                  <CardContent className="px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {room.beds.map((bed) => (
                        <BedChip key={bed.id} bed={bed} />
                      ))}
                      <button
                        onClick={() => addBed({ roomId: room.id })}
                        className="rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground hover:bg-muted max-sm:min-h-10 max-sm:px-3"
                      >
                        + bed
                      </button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
