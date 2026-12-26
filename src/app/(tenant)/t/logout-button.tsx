"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tenantLogoutAction } from "@/server/actions/tenant-portal";

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={async () => {
        await tenantLogoutAction();
        router.push("/t/login");
        router.refresh();
      }}
    >
      <LogOut className="size-4" />
    </Button>
  );
}
