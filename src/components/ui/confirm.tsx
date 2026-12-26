"use client";

import * as React from "react";
import { AlertDialog } from "radix-ui";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";

type Question = { title: string; text: string; action: string };
type Asked = Question & { answer: (yes: boolean) => void };

let asked: Asked | null = null;
const listeners = new Set<() => void>();
const set = (q: Asked | null) => {
  asked = q;
  listeners.forEach((f) => f());
};

/** Ask before something that cannot be undone: `if (await ask({ … })) remove()`. */
export const ask = (q: Question) =>
  new Promise<boolean>((resolve) => {
    asked?.answer(false);
    set({ ...q, answer: resolve });
  });

/** Mounted once, in the root layout. A click beside the question is not an answer. */
export function Confirmer() {
  const q = React.useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => asked,
    () => null,
  );
  const [last, setLast] = React.useState<Asked | null>(null); // keeps its words while it goes away
  if (q && q !== last) setLast(q);
  const done = (yes: boolean) => {
    q?.answer(yes);
    set(null);
  };
  return (
    <AlertDialog.Root open={!!q} onOpenChange={(o) => !o && done(false)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay data-slot="dialog-overlay" className="overlay z-[70]" />
        <AlertDialog.Content data-slot="alert-dialog-content" className="panel z-[70] sm:max-w-sm">
          <div className="space-y-1.5">
            <AlertDialog.Title className="text-base font-semibold">{last?.title}</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground">{last?.text}</AlertDialog.Description>
          </div>
          <div className="flex justify-end gap-2 max-sm:flex-col-reverse">
            <AlertDialog.Cancel className={cn(buttonVariants({ variant: "outline" }), "max-sm:h-11")}>Cancel</AlertDialog.Cancel>
            <AlertDialog.Action onClick={() => done(true)} className={cn(buttonVariants(), "bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600 max-sm:h-11")}>{last?.action}</AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
