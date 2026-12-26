import { notFound } from "next/navigation";
import { Figure, Figures, Page } from "@/components/shell/page";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import { listDues } from "@/server/services/collections";
import { getMoneySummary } from "@/server/services/collections";
import { formatPaise } from "@/lib/money";
import { monthBounds, todayIST } from "@/lib/dates";
import { DuesList } from "./dues-list";
import { PostRentButton } from "./post-rent-button";
import { BulkChargeButton } from "./bulk-charge-dialog";
import { BulkRemindButton } from "./bulk-remind";

export const metadata = { title: "Dues — RentOS" };

export default async function DuesPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.dues.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const dues = await listDues(ctx.orgId, { propertyId });
  const summary = await getMoneySummary(ctx.orgId, {
    propertyId,
    monthStartISO: monthBounds(todayIST()).start,
  });

  return (
    <Page
      title="Dues"
      fill
      actions={
        <>
          <BulkRemindButton dues={dues} />
          {active.mode === "one" && (
            <BulkChargeButton propertyId={active.propertyId} today={todayIST()} />
          )}
          <PostRentButton propertyId={propertyId} />
        </>
      }
    >
      <Figures>
        <Figure label="Total pending dues" value={formatPaise(summary.totalOutstandingPaise)} tone="bad" />
        <Figure label="Collected this month" value={formatPaise(summary.collectedThisMonthPaise)} tone="good" />
      </Figures>
      <DuesList dues={dues} />
    </Page>
  );
}
