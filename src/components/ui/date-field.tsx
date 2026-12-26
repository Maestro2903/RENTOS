"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, daysInMonth, todayIST } from "@/lib/dates";
import { readDay, showDay } from "@/lib/typed";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { TextInput } from "./text-input";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** A date you can type ("27 Aug", "27/8", "tomorrow") or pick. It reports YYYY-MM-DD, as `<input type="date">` does. */
export function DateField({ value, onChange, min, max, className, disabled, ...props }: React.ComponentProps<"input">) {
  const day = String(value ?? "");
  const [text, setText] = React.useState(() => showDay(day));
  const [seen, setSeen] = React.useState(day);
  const [bad, setBad] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  if (day !== seen) {
    setSeen(day);
    setText(showDay(day));
    setBad(false);
  }
  const allowed = (d: string) => (!min || d >= String(min)) && (!max || d <= String(max));

  function choose(d: string) {
    setText(showDay(d));
    setBad(false);
    if (d !== day) report(d);
  }
  const report = (d: string) => onChange?.({ target: { value: d } } as React.ChangeEvent<HTMLInputElement>);
  function finish() {
    if (!text.trim()) return choose("");
    const read = readDay(text, todayIST());
    if (read && allowed(read)) choose(read);
    else {
      // never keep the old date behind words that are not one
      setBad(true);
      setSeen("");
      if (day) report("");
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn("relative", className)}>
        <TextInput
          {...props}
          type="text"
          autoComplete="off"
          disabled={disabled}
          aria-invalid={bad || undefined}
          className="pr-9"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setBad(false);
          }}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={finish}
          onKeyDown={(e) => e.key === "Enter" && finish()}
        />
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label="Open the calendar" className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground active:not-aria-[haspopup]:-translate-y-1/2 max-sm:size-10">
            <CalendarDays className="size-4" />
          </Button>
        </PopoverTrigger>
        {bad && <p className="mt-1 text-xs text-destructive">{min && readDay(text, todayIST()) ? `Pick ${showDay(String(min))} or later` : "Write a date like 27 Aug 2026"}</p>}
      </div>
      <PopoverContent align="end" className="w-[17.5rem] gap-0 p-3">
        <Month
          key={day}
          day={day}
          allowed={allowed}
          pick={(d) => {
            choose(d);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function Month({ day, allowed, pick }: { day: string; allowed: (d: string) => boolean; pick: (d: string) => void }) {
  const today = todayIST();
  const [[y, m], setMonth] = React.useState(() => (day || today).split("-").map(Number));
  const move = (n: number) => setMonth(([yy, mm]) => [yy + Math.floor((mm - 1 + n) / 12), ((mm - 1 + n + 12) % 12) + 1]);
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const grid = React.useRef<HTMLDivElement>(null);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="pl-1.5 text-sm font-medium">{MONTHS[m - 1]} {y}</p>
        <div className="flex">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Month before" className="max-sm:size-11" onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Month after" className="max-sm:size-11" onClick={() => move(1)}><ChevronRight /></Button>
        </div>
      </div>
      <div
        ref={grid}
        className="grid grid-cols-7 text-center text-xs"
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
          const at = (e.target as HTMLElement).dataset.day;
          if (!by || !at) return;
          e.preventDefault();
          const to = addDays(at, by), [ny, nm] = to.split("-").map(Number);
          if (ny !== y || nm !== m) setMonth([ny, nm]);
          requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus());
        }}
      >
        {WEEK.map((w) => <span key={w} className="py-1.5 text-muted-foreground">{w}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={i} />)}
        {Array.from({ length: daysInMonth(y, m) }, (_, i) => {
          const d = iso(y, m, i + 1), on = d === day;
          return (
            <button
              key={d}
              type="button"
              data-day={d}
              disabled={!allowed(d)}
              aria-pressed={on}
              aria-label={showDay(d)}
              onClick={() => pick(d)}
              className={cn(
                "mx-auto flex size-9 items-center justify-center rounded-md text-sm tabular-nums outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-35 max-sm:size-11",
                d === today && !on && "font-semibold text-primary",
                on && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between border-t pt-2">
        <Button type="button" variant="ghost" size="sm" disabled={!allowed(today)} onClick={() => pick(today)}>Today</Button>
        <Button type="button" variant="ghost" size="sm" disabled={!allowed(addDays(today, 1))} onClick={() => pick(addDays(today, 1))}>Tomorrow</Button>
      </div>
    </div>
  );
}
