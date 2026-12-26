import type { BedStatus } from "@/server/db/schema";

export const bedStatusMeta: Record<
  BedStatus,
  { label: string; dot: string; chip: string }
> = {
  occupied: {
    label: "Occupied",
    dot: "bg-emerald-500",
    chip: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  },
  vacant: {
    label: "Vacant",
    dot: "bg-red-500",
    chip: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  },
  booked: {
    label: "Booked",
    dot: "bg-blue-500",
    chip: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  },
  under_notice: {
    label: "Under notice",
    dot: "bg-amber-500",
    chip: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  },
  under_notice_with_booking: {
    label: "Notice + booked",
    dot: "bg-violet-500",
    chip: "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
  },
  disabled: {
    label: "Blocked",
    dot: "bg-zinc-400",
    chip: "border-zinc-300 bg-zinc-100 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400",
  },
};
