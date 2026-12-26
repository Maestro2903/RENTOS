"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { DataTable } from "@/components/ui/data-table";
import { deleteExpenseAction } from "@/server/actions/expenses";
import type { ExpenseRow } from "@/server/services/expenses";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";

export function ExpensesList({ expenses }: { expenses: ExpenseRow[] }) {
  const router = useRouter();
  const { execute: del } = useAction(deleteExpenseAction, {
    onSuccess() {
      toast.success("Expense deleted");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const bin = (e: ExpenseRow) => (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Delete ${e.description || e.category}`}
      className="text-muted-foreground max-sm:size-11"
      onClick={async () => {
        if (await ask({ title: "Delete this expense?", text: `${e.description || e.category}, ${formatPaise(e.amountPaise)}. This cannot be undone.`, action: "Delete" })) del({ id: e.id });
      }}
    >
      <Trash2 />
    </Button>
  );

  return (
    <DataTable
      rows={expenses}
      id={(e) => e.id}
      search={(e) => `${e.description ?? ""} ${e.category} ${e.vendor ?? ""} ${e.paidBy ?? ""}`}
      empty="No expenses yet. Add one to see what the property costs you."
      columns={[
        { key: "what", label: "Expense", cell: (e) => <span className="font-medium">{e.description || <span className="capitalize">{e.category}</span>}</span> },
        { key: "kind", label: "Category", cell: (e) => <Badge variant="secondary" className="capitalize">{e.category}</Badge> },
        { key: "to", label: "Paid to", cell: (e) => <span className="text-muted-foreground">{e.vendor}</span> },
        { key: "by", label: "Paid by", cell: (e) => <span className="text-muted-foreground">{e.paidBy}</span> },
        { key: "date", label: "Date", cell: (e) => <span className="whitespace-nowrap text-muted-foreground">{formatDisplayDate(e.expenseDate)}</span> },
        { key: "sum", label: "Amount", end: true, cell: (e) => <span className="font-medium">{formatPaise(e.amountPaise)}</span> },
        { key: "do", label: "", end: true, className: "w-14", cell: bin },
      ]}
      card={(e) => (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{e.description || <span className="capitalize">{e.category}</span>}</p>
            <p className="text-xs text-muted-foreground"><span className="capitalize">{e.category}</span> · {formatDisplayDate(e.expenseDate)}</p>
          </div>
          <span className="font-medium tabular-nums">{formatPaise(e.amountPaise)}</span>
          {bin(e)}
        </div>
      )}
    />
  );
}
