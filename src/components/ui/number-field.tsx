"use client";

import * as React from "react";
import { groupDigits, onlyNumber, pastedNumber } from "@/lib/typed";
import { TextInput } from "./text-input";

/**
 * A number the way people in India write it: digits only, with commas (1,25,000). Pasting "₹7.5 lakh" works.
 * It reports the plain number, as `<input type="number">` does, so it drops into the same place.
 */
export function NumberField({
  value,
  onChange,
  step,
  min,
  max,
  onFocus,
  ...props
}: React.ComponentProps<"input">) {
  const outside = value === undefined || value === null ? "" : String(value);
  const [text, setText] = React.useState(() => groupDigits(onlyNumber(outside)));
  const [seen, setSeen] = React.useState(outside);
  if (outside !== seen) {
    // the form changed it (a bed was picked, a reset): show that, but leave an unfinished "12." alone
    setSeen(outside);
    if (Number(outside || 0) !== Number(onlyNumber(text) || 0)) setText(groupDigits(onlyNumber(outside)));
  }
  const whole = step === 1 || step === "1";

  function take(next: string, e: React.SyntheticEvent<HTMLInputElement>) {
    const capped = max !== undefined && Number(next) > Number(max) ? String(max) : next;
    setText(groupDigits(capped));
    onChange?.({
      ...e,
      target: { ...e.currentTarget, value: capped },
    } as unknown as React.ChangeEvent<HTMLInputElement>);
  }

  return (
    <TextInput
      {...props}
      type="text"
      inputMode={whole ? "numeric" : "decimal"}
      autoComplete="off"
      aria-valuemin={min === undefined ? undefined : Number(min)}
      className={`tabular-nums ${props.className ?? ""}`}
      value={text}
      onFocus={(e) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onChange={(e) => take(onlyNumber(e.currentTarget.value, { whole }), e)}
      onPaste={(e) => {
        const pasted = e.clipboardData.getData("text");
        if (!/[a-z₹]/i.test(pasted)) return;
        e.preventDefault();
        take(pastedNumber(pasted, { whole }), e);
      }}
    />
  );
}
