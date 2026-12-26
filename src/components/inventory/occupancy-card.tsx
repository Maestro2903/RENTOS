import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { OccupancySummary } from "@/server/services/inventory";
import { bedStatusMeta } from "./bed-status";
import { cn } from "@/lib/utils";

const rows = [
  ["occupied", "occupied"],
  ["vacant", "vacant"],
  ["booked", "booked"],
  ["underNotice", "under_notice"],
  ["underNoticeWithBooking", "under_notice_with_booking"],
  ["disabled", "disabled"],
] as const;

export function OccupancyCard({ summary }: { summary: OccupancySummary }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>Occupancy</CardDescription>
        <CardTitle className="text-3xl tabular-nums">
          {summary.occupancyRate === null ? "—" : `${summary.occupancyRate}%`}
        </CardTitle>
        <CardDescription>
          {summary.occupied} of {summary.total - summary.disabled} rentable
          beds occupied
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-3 flex h-2 w-full overflow-hidden rounded-full bg-muted">
          {rows.map(([key, status]) => {
            const count = summary[key];
            if (!count || !summary.total) return null;
            return (
              <div
                key={status}
                className={bedStatusMeta[status].dot}
                style={{ width: `${(count / summary.total) * 100}%` }}
              />
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
          {rows.map(([key, status]) => (
            <div key={status} className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  bedStatusMeta[status].dot,
                )}
              />
              <span className="text-muted-foreground">
                {bedStatusMeta[status].label}
              </span>
              <span className="ml-auto font-medium tabular-nums">
                {summary[key]}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
