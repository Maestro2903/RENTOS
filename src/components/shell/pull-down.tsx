"use client";

import { useEffect } from "react";

const PHONE = "(max-width: 639px)";
const PANELS = "[data-slot=dialog-content], [data-slot=sheet-content], [data-slot=alert-dialog-content], [data-slot=dropdown-menu-content], [data-slot=select-content], [data-slot=popover-content]";

/** On a phone everything that opens comes from the bottom, and a pull down puts it away. Mounted once. */
export function PullDown() {
  useEffect(() => {
    const stop = new AbortController(), on = { passive: true, signal: stop.signal };
    let el: HTMLElement | null = null, x = 0, y = 0, t = 0, by = 0;
    const rest = () => {
      if (!el) return;
      el.style.transition = "transform 200ms cubic-bezier(0.23, 1, 0.32, 1)";
      el.style.transform = "";
      el = null;
    };
    document.addEventListener("touchstart", (e) => {
      const at = e.target as HTMLElement, panel = at.closest<HTMLElement>(PANELS);
      if (!panel || e.touches.length > 1 || !matchMedia(PHONE).matches || at.closest("textarea")) return;
      for (let n: HTMLElement | null = at; n; n = n === panel ? null : n.parentElement) if (n.scrollTop > 0) return; // that list scrolls first
      [el, x, y, t, by] = [panel, e.touches[0].clientX, e.touches[0].clientY, Date.now(), 0];
    }, on);
    document.addEventListener("touchmove", (e) => {
      if (!el) return;
      const dy = e.touches[0].clientY - y, dx = Math.abs(e.touches[0].clientX - x);
      if (by === 0 && (dy < 6 || dx > dy)) {
        if (dy < -6 || dx > 12) el = null; // scrolling up, or sideways
        return;
      }
      by = Math.max(0.1, dy);
      el.style.transition = "none";
      el.style.transform = `translateY(${by}px)`;
    }, on);
    document.addEventListener("touchend", () => {
      if (!el) return;
      const fast = by / Math.max(1, Date.now() - t) > 0.5 && by > 30;
      if (by <= Math.min(120, el.offsetHeight / 3) && !fast) return rest();
      const was = el;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      setTimeout(() => {
        if (el !== was) return;
        if (was.isConnected && was.dataset.state === "open") rest(); // it did not close, so it goes back
        else el = null;
      }, 80);
    }, on);
    document.addEventListener("touchcancel", rest, on);
    return () => stop.abort();
  }, []);
  return null;
}
