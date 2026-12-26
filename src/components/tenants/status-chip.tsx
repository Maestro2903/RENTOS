import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const tone: Record<string, string> = {
  verified: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  signed: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  pending: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  submitted: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  sent: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  rejected: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  not_started: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400",
};

const labels: Record<string, string> = {
  verified: "Verified",
  signed: "Signed",
  pending: "Pending",
  submitted: "Submitted",
  sent: "Sent",
  rejected: "Rejected",
  not_started: "Not started",
};

export function StatusChip({
  prefix,
  status,
}: {
  prefix: string;
  status: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-normal", tone[status])}>
      {prefix}: {labels[status] ?? status}
    </Badge>
  );
}
