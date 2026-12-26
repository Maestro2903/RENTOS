"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { postRentNowAction } from "@/server/actions/rent";

export function PostRentButton({ propertyId }: { propertyId?: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(postRentNowAction, {
    onSuccess({ data }) {
      if (data) {
        const parts: string[] = [];
        if (data.rentChargesPosted)
          parts.push(`${data.rentChargesPosted} rent`);
        if (data.lateFinesPosted) parts.push(`${data.lateFinesPosted} fines`);
        toast.success(
          parts.length
            ? `Posted ${parts.join(" + ")}`
            : "Everything is up to date",
        );
      }
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Button
      variant="outline"
      disabled={isExecuting}
      onClick={() => execute({ propertyId })}
    >
      <RefreshCw className={`size-4 ${isExecuting ? "animate-spin" : ""}`} />
      Post rent
    </Button>
  );
}
