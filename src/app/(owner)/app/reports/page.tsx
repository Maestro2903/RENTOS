import { Page } from "@/components/shell/page";
import { notFound } from "next/navigation";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { REPORT_META, type ReportType } from "@/server/services/reports";
import { ReportCard } from "./report-card";

export const metadata = { title: "Reports — RentOS" };

export default async function ReportsPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.reports.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const types = Object.keys(REPORT_META) as ReportType[];

  return (
    <Page title="Reports" about={`${active.mode === "one" ? active.property.name : "All properties"}. CSV opens in Excel and Sheets.`}>
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        {types.map((t) => (
          <ReportCard
            key={t}
            type={t}
            label={REPORT_META[t].label}
            description={REPORT_META[t].description}
            hasPdf={REPORT_META[t].pdf}
            propertyId={propertyId}
          />
        ))}
      </div>
    </Page>
  );
}
