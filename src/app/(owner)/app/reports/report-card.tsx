"use client";

import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReportType } from "@/server/services/reports";

export function ReportCard({
  type,
  label,
  description,
  hasPdf,
  propertyId,
}: {
  type: ReportType;
  label: string;
  description: string;
  hasPdf: boolean;
  propertyId?: string;
}) {
  const qs = (format: string) => {
    const p = new URLSearchParams();
    p.set("format", format);
    if (propertyId) p.set("propertyId", propertyId);
    return `/api/reports/${type}?${p.toString()}`;
  };

  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
        <FileText className="size-5 shrink-0 text-muted-foreground max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <Button asChild variant="outline" size="sm" className="max-sm:h-10">
          <a href={qs("csv")} download>
            <Download className="size-4" /> CSV
          </a>
        </Button>
        {hasPdf && (
          <Button asChild variant="outline" size="sm" className="max-sm:h-10">
            <a href={qs("pdf")} target="_blank" rel="noreferrer">
              PDF
            </a>
          </Button>
        )}
    </div>
  );
}
