// A bottom sheet on the iPhone closes with a swipe down, as iOS sheets do: it follows the finger, and let go
// past a quarter of its height (or with a flick) it slides away, otherwise it springs back. One with a long
// list pulls up to the top of the screen too.
import { useEffect, useRef, type ReactElement, type RefObject } from "react";
import { createPortal } from "react-dom";
import { PHONE } from "../ore";

/** A bottom sheet's layer on the phone: on the body, so it covers the whole screen it opened from, the reader's
 *  reading tools included (inside that screen it could sit below the bar), and
 *  above toasts (styles.css). On the Mac it stays where it is. */
export const sheetLayer = (sheet: ReactElement) => (PHONE ? createPortal(sheet, document.body) : sheet);

/** The motion tokens (DESIGN.md "Motion"); nothing slides under Reduce Motion. */
const ease = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "0s" : "var(--t-3) var(--ease-out)");

/** Lets a bottom sheet down the way it came (D331): it slides off the foot of the screen from
 *  where it is, the dimming clears with it, and then it closes. On the Mac, and under Reduce Motion, it closes at once. */
export function letDown(el: HTMLElement | null, close: () => void) {
  if (!PHONE || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return close();
  // Once: a second tap on the dimmed page while it goes is the same closing.
  if (el.dataset.going) return;
  el.dataset.going = "true";
  el.style.transition = `transform ${ease()}`;
  el.style.transform = `translateY(${el.offsetHeight}px)`;
  const veil = el.closest<HTMLElement>(".overlay");
  if (veil) {
    veil.style.transition = `background-color ${ease()}`;
    veil.style.backgroundColor = "transparent";
  }
  setTimeout(close, 180);
}

/** With `pull`, a sheet whose list is longer than it shows also pulls up (D316), as an iOS sheet goes from its
 *  medium height to its large one: the list grows under the finger to the top of the screen, and from there a
 *  short pull down brings it back, a long one or a flick closes. */
export function useSwipeDown(ref: RefObject<HTMLElement | null>, onClose: () => void, on: boolean, pull = false, onClosing?: () => void) {
  const close = useRef({ onClose, onClosing });
  close.current = { onClose, onClosing };
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    let x0 = 0, y0 = 0, t0 = 0, dy = 0, low = 0, full = 0, canLower = false;
    let list: HTMLElement | null = null;
    // Once it follows the finger it must settle, even when the finger returns inside the 6pt threshold.
    let phase: "idle" | "pending" | "lower" | "grow" = "idle";
    const tall = () => el.dataset.tall === "true";
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return end(e);
      phase = "pending";
      list = (e.target as HTMLElement).closest<HTMLElement>(".pick-list, [cmdk-list]") ?? el.querySelector<HTMLElement>(".pick-list");
      // The sheet itself, a list or a long paste in Add must scroll back to the top first.
      const text = (e.target as HTMLElement).closest?.("textarea, .add-link .phone-error");
      canLower = el.scrollTop <= 0 && !(list && list.scrollTop > 0 && list.contains(e.target as Node)) && !(text && text.scrollTop > 0);
      [x0, y0, t0, dy] = [e.touches[0]!.clientX, e.touches[0]!.clientY, e.timeStamp, 0];
      if (list && !tall()) {
        low = list.offsetHeight;
        // Up to the status bar: the screen less the sheet's own head and foot.
        full = window.innerHeight - (el.offsetHeight - low) - 56;
      }
    };
    const move = (e: TouchEvent) => {
      if (phase === "idle") return;
      if (e.touches.length !== 1) return end(e);
      const finger = e.touches[0]!;
      dy = finger.clientY - y0;
      if (phase === "pending") {
        // A sideways gesture or a scroll keeps the touch, even if the finger later turns down.
        const across = Math.abs(finger.clientX - x0);
        if (Math.max(across, Math.abs(dy)) < 6) return;
        if (across > Math.abs(dy)) phase = "idle";
        else if (dy > 0 && canLower) phase = "lower";
        else if (dy < 0 && pull && list && !tall() && list.scrollHeight > list.clientHeight + 1 && full > low + 40) {
          phase = "grow";
          list.style.overflowY = "hidden";
        } else phase = "idle";
        if (phase === "idle") return;
      }
      if (e.cancelable) e.preventDefault();
      if (phase === "grow" && list) {
        list.style.transition = "none";
        list.style.maxHeight = `${Math.max(low, Math.min(full, low - dy))}px`;
        return;
      }
      dy = Math.max(0, dy);
      el.style.transition = "none";
      el.style.transform = `translateY(${dy}px)`;
    };
    const end = (e: Event) => {
      const was = phase;
      phase = "idle";
      // System interruptions and extra fingers cancel the whole pull, including a change of height.
      const released = e.type === "touchend" && !(e as TouchEvent).touches.length;
      const fast = Math.abs(dy) / Math.max(1, e.timeStamp - t0) > 0.5;
      if (was === "grow" && list) {
        const up = released && (-dy > 40 || (dy < 0 && fast));
        list.style.transition = `max-height ${ease()}`;
        // Its full height in the screen's own units, so a turned phone or a moved keyboard keeps the sheet's head in reach.
        list.style.maxHeight = up ? `calc(100dvh - ${window.innerHeight - full}px)` : "";
        list.style.overflowY = "";
        if (up) el.dataset.tall = "true";
        return;
      }
      if (was !== "lower") return;
      // From full height a short pull is back to where it opened; a long one or a flick closes, as from there.
      const go = released && dy >= 6 && (dy > el.offsetHeight / 4 || fast);
      const shrink = released && tall() && !go && dy > 40;
      if (!go) {
        el.style.transition = `transform ${ease()}`;
        el.style.transform = "";
      }
      if (shrink && list) {
        list.style.transition = `max-height ${ease()}`;
        list.style.maxHeight = "";
        delete el.dataset.tall;
      }
      if (go) {
        close.current.onClosing?.();
        letDown(el, () => close.current.onClose());
      }
    };
    document.addEventListener("visibilitychange", end);
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      document.removeEventListener("visibilitychange", end);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [ref, on, pull]);
}

/** The shadcn trial: a bottom sheet's look (shadcn's Drawer: the background, a top edge, rounded top corners and
 *  its grab bar), on the phone's own sheets, whose gestures stay the ones above. */
export const SHEET_LOOK = "bg-background text-foreground border-t border-border rounded-t-2xl shadow-lg before:!h-1.5 before:!w-12 before:!rounded-full before:!bg-muted";
