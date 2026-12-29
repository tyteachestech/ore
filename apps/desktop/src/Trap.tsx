import { FocusScope } from "@radix-ui/react-focus-scope";
import { useEffect, useRef, type MouseEvent, type ReactElement, type RefObject } from "react";
import { escTaken } from "./Hint";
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

/** Esc closes a sheet from any control in it, and from the body: Radix hands focus back a tick after a picker
 *  unmounts, so an Esc in that tick lands on the body. One from inside a popover (its portal sits outside the
 *  sheet) is Radix's, which closes the popover. One that only closed a hint still closes the sheet. */
export function useEscCloses(ref: RefObject<HTMLElement | null>, onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const panel = ref.current;
      const t = e.target as Node | null;
      if (e.key !== "Escape" || e.isComposing || e.keyCode === 229 || escTaken(e) || !panel || !(t === document.body || panel.contains(t))) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ref, onClose]);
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

/** Radix loops only at the controls it counts as ends, on a plain Tab. WebKit's plain Tab skips buttons and its ⌥Tab
 *  reaches them, so either one could step off the last control onto the page (Codex sweep 3, a11y). Once the browser
 *  has moved focus, if it fell off onto the page it comes back at the far end. */
function wrap(e: KeyboardEvent, panel: HTMLElement) {
  if (e.key !== "Tab" || e.metaKey || e.ctrlKey) return;
  const back = e.shiftKey;
  setTimeout(() => {
    if (!panel.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
    // A roving tab's neighbours and inert pages can still have bounds, but Tab must pass them by.
    const all = [...panel.querySelectorAll<HTMLElement>(CONTROLS)];
    const reachable = (el: HTMLElement) =>
      (!el.hasAttribute("tabindex") || el.tabIndex >= 0) && usable(el) && getComputedStyle(el).visibility !== "hidden";
    (back ? all.findLast(reachable) : all.find(reachable))?.focus();
  });
}
