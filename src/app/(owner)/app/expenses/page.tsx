import { notFound } from "next/navigation";
import { Figure, Figures, Page } from "@/components/shell/page";
import { getActiveProperty } from "@/server/active-property";
import { getSessionContext } from "@/server/context";
import {
  getExpenseTotalThisMonth,
  listExpenses,
} from "@/server/services/expenses";
import { formatPaise } from "@/lib/money";
import { monthBounds, todayIST } from "@/lib/dates";
import { ExpensesList } from "./expenses-list";
import { AddExpenseButton } from "./add-expense-dialog";

export const metadata = { title: "Expenses — RentOS" };

export default async function ExpensesPage() {
  const ctx = await getSessionContext();
  if (!ctx.permissions.expenses.canView) notFound();
  const active = await getActiveProperty(ctx);
  const propertyId = active.mode === "one" ? active.propertyId : undefined;

  const [rows, monthTotal] = await Promise.all([
    listExpenses(ctx.orgId, { propertyId }),
    getExpenseTotalThisMonth(
      ctx.orgId,
      monthBounds(todayIST()).start,
      propertyId,
    ),
  ]);

  return (
    <Page
      title="Expenses"
      about={active.mode === "one" ? undefined : "Pick one property at the top to add an expense."}
      fill
      actions={active.mode === "one" && <AddExpenseButton propertyId={active.propertyId} today={todayIST()} />}
    >
      <Figures>
        <Figure label="Spent this month" value={formatPaise(monthTotal)} />
        <Figure label="Expenses recorded" value={rows.length} />
      </Figures>
      <ExpensesList expenses={rows} />
    </Page>
  );
}
