import { useEffect, useRef, type RefObject } from "react";
import { tick } from "./haptics";

/** Pull down at the top of a list to search (Obsidian). The icon under the bar shows it is coming; let go past the mark to open. */
export function usePullToSearch(mainRef: RefObject<HTMLElement | null>, cueRef: RefObject<HTMLElement | null>, onPull: () => void) {
  const pull = useRef(onPull);
  pull.current = onPull;
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const MARK = 72;
    let x0 = 0, y0 = 0, dy = 0, live = false, past = false;
    const cue = (v: number) => cueRef.current?.style.setProperty("--pull", String(v));
    const cancel = () => {
      live = false;
      cue(0);
    };
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1) return cancel();
      live = main.scrollTop <= 1; // A short list has one point to scroll, so iOS gives it its bounce.
      [x0, y0, dy, past] = [t?.clientX ?? 0, t?.clientY ?? 0, 0, false];
    };
    const move = (e: TouchEvent) => {
      if (!live) return;
      if (e.touches.length !== 1) return cancel();
      const t = e.touches[0];
      dy = (t?.clientY ?? y0) - y0;
      // A swipe sideways (a row, the drawer) or a scroll up is not a pull.
      if (dy < 0 || Math.abs((t?.clientX ?? x0) - x0) > Math.max(10, dy)) return cancel();
      cue(Math.min(1, dy / MARK));
      if (dy >= MARK !== past) (past = dy >= MARK) && tick.mark();
    };
    const end = (e: TouchEvent) => {
      const go = live && dy >= MARK && e.type === "touchend" && !e.touches.length;
      cancel();
      if (go) pull.current();
    };
    document.addEventListener("visibilitychange", cancel);
    main.addEventListener("touchstart", start, { passive: true });
    main.addEventListener("touchmove", move, { passive: true });
    main.addEventListener("touchend", end);
    main.addEventListener("touchcancel", end);
    return () => {
      document.removeEventListener("visibilitychange", cancel);
      main.removeEventListener("touchstart", start);
      main.removeEventListener("touchmove", move);
      main.removeEventListener("touchend", end);
      main.removeEventListener("touchcancel", end);
    };
  }, [mainRef, cueRef]);
}
