"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Building2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { setActivePropertyAction } from "@/server/actions/inventory";

export function PropertySwitcher({
  properties,
  value,
}: {
  properties: { id: string; name: string }[];
  value: string; // property id or "all"
}) {
  const router = useRouter();
  const { execute } = useAction(setActivePropertyAction, {
    onSuccess() {
      router.refresh();
    },
  });

  if (properties.length === 0) return null;

  return (
    <Select value={value} onValueChange={(v) => execute({ propertyId: v })}>
      <SelectTrigger size="sm" className="w-auto max-w-52 max-sm:h-10" aria-label="Property">
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {properties.length > 1 && (
          <SelectItem value="all">All properties</SelectItem>
        )}
        {properties.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
