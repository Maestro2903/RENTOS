"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { TextInput } from "./text-input";

export type Column<T> = {
  key: string;
  label: string;
  cell: (row: T) => React.ReactNode;
  /** numbers sit on the right */
  end?: boolean;
  className?: string;
};
export type Tab<T> = { key: string; label: string; test: (row: T) => boolean; empty: string };

const SIZES = [10, 25, 50];

/**
 * Every list in the app. On a computer: tabs and search on top, a table where only the rows scroll, paging below.
 * On a phone: the same rows as cards (`card`), and the page scrolls.
 */
export function DataTable<T>({
  rows,
  id,
  columns,
  card,
  tabs,
  search,
  href,
  empty,
  summary,
}: {
  rows: T[];
  id: (row: T) => string;
  columns: Column<T>[];
  card: (row: T) => React.ReactNode;
  tabs?: Tab<T>[];
  /** the words a row is found by */
  search: (row: T) => string;
  href?: (row: T) => string;
  empty: string;
  summary?: React.ReactNode;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState(tabs?.[0].key);
  const [q, setQ] = React.useState("");
  const [size, setSize] = React.useState(10);
  const [page, setPage] = React.useState(0);

  const current = tabs?.find((t) => t.key === tab);
  const inTab = current ? rows.filter(current.test) : rows;
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? inTab.filter((r) => words.every((w) => search(r).toLowerCase().includes(w))) : inTab;
  const pages = Math.max(1, Math.ceil(found.length / size)), at = Math.min(page, pages - 1);
  const shown = found.slice(at * size, at * size + size);
  const open = (e: React.MouseEvent, row: T) => {
    if (!href || (e.target as HTMLElement).closest("a, button, [role=combobox], [role=menuitem], [role=option], [data-radix-popper-content-wrapper]")) return;
    router.push(href(row));
  };
  const nothing = words.length ? `Nothing matches “${q.trim()}”.` : (current?.empty ?? empty);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3", tabs && "md:border-b")}>
        {tabs && (
          <div role="tablist" className="flex gap-5 max-md:w-full max-md:border-b">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={t.key === tab}
                onClick={() => { setTab(t.key); setPage(0); }}
                className={cn("-mb-px border-b-2 border-transparent py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary", t.key === tab && "border-foreground text-foreground")}
              >
                {t.label} <span className="ml-0.5 font-normal text-muted-foreground tabular-nums">{rows.filter(t.test).length}</span>
              </button>
            ))}
          </div>
        )}
        {summary && <div className="text-sm text-muted-foreground max-md:order-last max-md:w-full">{summary}</div>}
        <div className={cn("relative w-full md:w-64", tabs && "md:mb-2 md:ml-auto")}>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <TextInput type="search" aria-label="Search this list" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="pl-8 max-sm:pl-9" />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border px-6 py-16 text-center text-sm text-muted-foreground">{nothing}</p>
      ) : (
        <>
          <div className="hidden min-h-0 flex-initial overflow-auto rounded-xl border bg-card md:block">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted text-left text-xs text-muted-foreground">
                <tr>{columns.map((c) => <th key={c.key} scope="col" className={cn("h-9 px-3.5 font-medium whitespace-nowrap", c.end && "text-right", c.className)}>{c.label || <span className="sr-only">Actions</span>}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((r) => (
                  <tr key={id(r)} onClick={(e) => open(e, r)} className={cn("transition-colors hover:bg-muted/50", href && "cursor-pointer")}>
                    {columns.map((c) => <td key={c.key} className={cn("h-13 px-3.5 align-middle", c.end && "text-right tabular-nums", c.className)}>{c.cell(r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {shown.map((r) => (
              <li key={id(r)} className={cn("p-3.5", href && "active:bg-muted/60")} onClick={(e) => open(e, r)}>{card(r)}</li>
            ))}
          </ul>
        </>
      )}

      {found.length > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap max-sm:sr-only">Rows per page</span>
            <Select value={String(size)} onValueChange={(v) => { setSize(Number(v)); setPage(0); }}>
              <SelectTrigger size="sm" className="w-16" aria-label="Rows per page"><SelectValue /></SelectTrigger>
              <SelectContent>{SIZES.map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="mr-1.5 tabular-nums">{at * size + 1}–{Math.min(found.length, at * size + size)} of {found.length}</span>
            <Button variant="outline" size="icon" aria-label="Page before" disabled={at === 0} onClick={() => setPage(at - 1)} className="max-sm:size-10"><ChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Next page" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className="max-sm:size-10"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
