import { FocusScope } from "@radix-ui/react-focus-scope";
import { useEffect, useRef, type MouseEvent, type ReactElement } from "react";
import { usable } from "./util";

/** Keeps Tab and ⇧Tab inside a modal panel, looping at its ends (a Mac sheet, Radix Dialog). Focus on
 *  open and close stays with the panel's own code (useFocusWhileMounted); a Radix popover opened from
 *  inside pauses the trap while it is up. `off` lets go while the panel is hidden (Review paused on a source). */
export function Trap({ children, off = false }: { children: ReactElement; off?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = ref.current;
    if (off || !panel) return;
    const onKey = (e: KeyboardEvent) => wrap(e, panel);
    panel.addEventListener("keydown", onKey);
    return () => panel.removeEventListener("keydown", onKey);
  }, [off]);
  return (
    <FocusScope asChild ref={ref} data-trap="" trapped={!off} loop={!off} onMountAutoFocus={(e) => e.preventDefault()} onUnmountAutoFocus={(e) => e.preventDefault()}>
      {children}
    </FocusScope>
  );
}

/** A sheet's backdrop: a press on it closes the sheet, but first the field he was typing in saves, as a click
 *  anywhere else would (D211). Closed at once, the field was gone before it lost focus and his typing went with it
 *  (Edit skill's name, Codex sweep 5). `commit` saves the field itself and says whether it took: one that fails
 *  validation keeps the sheet open, the caret still in it, with the reason it gave. Without one, the field is
 *  blurred so its own click-away save runs. */
export const onBackdrop = (close: () => void, commit?: () => Promise<boolean> | boolean) => (e: MouseEvent) => {
  if (e.target !== e.currentTarget) return;
  if (!commit) {
    (document.activeElement as HTMLElement | null)?.blur?.();
    return close();
  }
  e.preventDefault(); // focus stays in the field while it saves
  void Promise.resolve(commit()).then((ok) => ok && close());
};

const CONTROLS = "a[href], button, input, select, textarea, [tabindex], [contenteditable=true]";

// A roving tab's neighbours and inert pages can still have bounds, but Tab must pass them by.
function edge(panel: HTMLElement, last: boolean) {
  const all = [...panel.querySelectorAll<HTMLElement>(CONTROLS)];
  const reachable = (el: HTMLElement) =>
    (!el.hasAttribute("tabindex") || el.tabIndex >= 0) && usable(el) && getComputedStyle(el).visibility !== "hidden";
  return last ? all.findLast(reachable) : all.find(reachable);
}

function wrap(e: KeyboardEvent, panel: HTMLElement) {
  if (e.key !== "Tab" || e.metaKey || e.ctrlKey || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
  const back = e.shiftKey;
  // Radix loops plain Tab only. At a button on either end, ⌥Tab can leave focus stuck on
  // that same button in WebKit. Loop before the browser moves it, without taking editing keys.
  if (e.altKey && e.target instanceof HTMLButtonElement && e.target.closest("[data-trap]") === panel && e.target === edge(panel, !back)) {
    e.preventDefault();
    edge(panel, back)?.focus();
    return;
  }
  // If WebKit skipped an implicit stop and landed on the page, re-enter at the far end.
  setTimeout(() => {
    if (!panel.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
    edge(panel, back)?.focus();
  });
}
