"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { mobileTabs, navGroups } from "./nav-items";

/** On a phone: the four main pages at the bottom, and every other page under More. */
export function MobileTabs({ visibleModules }: { visibleModules: string[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const allowed = new Set(visibleModules);
  const tabs = mobileTabs.filter((t) => !t.module || allowed.has(t.module));
  const groups = navGroups
    .map((g) => ({ ...g, items: g.items.filter((i) => (!i.module || allowed.has(i.module)) && !tabs.some((t) => t.href === i.href)) }))
    .filter((g) => g.items.length > 0);
  const at = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const item = "flex flex-col items-center gap-1 py-2 text-[0.6875rem] font-medium text-muted-foreground";

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={at(tab.href) ? "page" : undefined} className={cn(item, at(tab.href) && "text-primary")}>
          <tab.icon className="size-5" />
          {tab.title}
        </Link>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger className={cn(item, groups.some((g) => g.items.some((i) => at(i.href))) && "text-primary")}>
          <Menu className="size-5" />
          More
        </DialogTrigger>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogTitle className="sr-only">More pages</DialogTitle>
          <DialogDescription className="sr-only">Every other page</DialogDescription>
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-2 text-xs text-muted-foreground">{g.label}</p>
              <div className="grid grid-cols-3 gap-2">
                {g.items.map((i) => (
                  <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={at(i.href) ? "page" : undefined} className={cn("flex min-h-19 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center text-xs font-medium active:bg-muted", at(i.href) && "border-primary text-primary")}>
                    <i.icon className="size-5" />
                    {i.title}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </nav>
  );
}
