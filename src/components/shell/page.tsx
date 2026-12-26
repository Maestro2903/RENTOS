import { cn } from "@/lib/utils";

/** A page: its name, its actions, and what is in it. `fill` is for lists: on a computer only their rows scroll. */
export function Page({ title, about, actions, fill, children }: { title: React.ReactNode; about?: string; actions?: React.ReactNode; fill?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-7xl flex-col gap-5", fill && "md:h-[calc(100svh-6rem)]")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {about && <p className="mt-0.5 text-sm text-muted-foreground">{about}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** One figure in a row of figures. */
export function Figure({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "bad" | "good" }) {
  return (
    <div className="min-w-0 bg-card px-4 py-3.5">
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl", tone === "bad" && "text-red-600 dark:text-red-400", tone === "good" && "text-emerald-600 dark:text-emerald-400")}>{value}</p>
    </div>
  );
}
export function Figures({ children }: { children: React.ReactNode }) {
  return <div className="grid shrink-0 auto-cols-fr grid-flow-col gap-px overflow-hidden rounded-xl border bg-border">{children}</div>;
}
