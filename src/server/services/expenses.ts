import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { expenses, properties } from "@/server/db/schema";

export type ExpenseRow = {
  id: string;
  category: string;
  description: string | null;
  amountPaise: number;
  paidBy: string | null;
  vendor: string | null;
  expenseDate: string;
  propertyName: string;
};

export async function listExpenses(
  orgId: string,
  opts: { propertyId?: string } = {},
): Promise<ExpenseRow[]> {
  const rows = await db
    .select({
      id: expenses.id,
      category: expenses.category,
      description: expenses.description,
      amountPaise: expenses.amountPaise,
      paidBy: expenses.paidBy,
      vendor: expenses.vendor,
      expenseDate: expenses.expenseDate,
      propertyName: properties.name,
    })
    .from(expenses)
    .innerJoin(properties, eq(properties.id, expenses.propertyId))
    .where(
      and(
        eq(expenses.orgId, orgId),
        opts.propertyId ? eq(expenses.propertyId, opts.propertyId) : undefined,
      ),
    )
    .orderBy(desc(expenses.expenseDate));

  return rows.map((r) => ({ ...r }));
}

export async function getExpenseTotalThisMonth(
  orgId: string,
  monthStartISO: string,
  propertyId?: string,
): Promise<number> {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${expenses.amountPaise}),0)::bigint`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.orgId, orgId),
        sql`${expenses.expenseDate} >= ${monthStartISO}`,
        propertyId ? eq(expenses.propertyId, propertyId) : undefined,
      ),
    );
  return Number(row?.total ?? 0);
}
