import { Building2 } from "lucide-react";

export default function TenantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-svh bg-muted/30">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-4">
        <Building2 className="size-5 text-primary" />
        <span className="font-semibold">RentOS</span>
      </header>
      <main className="mx-auto max-w-md p-4">{children}</main>
    </div>
  );
}
