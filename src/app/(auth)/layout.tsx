import { Building2 } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-muted/40 p-4">
      <div className="mb-6 flex items-center gap-2 text-xl font-semibold">
        <Building2 className="size-6 text-primary" />
        RentOS
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
