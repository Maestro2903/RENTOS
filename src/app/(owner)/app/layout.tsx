import { SessionProvider } from "next-auth/react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { GlobalSearch } from "@/components/shell/global-search";
import { MobileTabs } from "@/components/shell/mobile-tabs";
import { PropertySwitcher } from "@/components/shell/property-switcher";
import { UserMenu } from "@/components/shell/user-menu";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";

export default async function OwnerAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getSessionContext();
  const active = await getActiveProperty(ctx);
  const visibleModules = Object.entries(ctx.permissions)
    .filter(([, p]) => p.canView)
    .map(([m]) => m);

  return (
    <SessionProvider>
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar orgName={ctx.orgName} visibleModules={visibleModules} />
          <SidebarInset>
            <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-4">
              <SidebarTrigger className="hidden md:flex" />
              <Separator
                orientation="vertical"
                className="hidden h-5 self-center! md:block"
              />
              <PropertySwitcher
                properties={active.properties}
                value={active.mode === "one" ? active.propertyId : "all"}
              />
              <div className="ml-auto flex items-center gap-2">
                <GlobalSearch />
                <UserMenu name={ctx.userName} />
              </div>
            </header>
            <main className="flex-1 p-4 pb-20 md:pb-6">{children}</main>
            <MobileTabs visibleModules={visibleModules} />
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </SessionProvider>
  );
}
