// A list row's swipes on the iPhone, once for every list (sources, the Feed's posts): Mail's rows.
import { useEffect, useRef, useState, type RefObject } from "react";
import { useLite } from "../Lite";
import { holdMenu } from "../Menu";
import { trackDrag, type Drag } from "./drag";
import { tick } from "./haptics";

export function useHorizontalDrag(ref: RefObject<HTMLElement | null>, drag: Drag) {
  const now = useRef(drag);
  now.current = drag;
  // WithMenu replaces the button when the row becomes interactive. Bind to the new node.
  const lite = useLite();
  useEffect(() => (!lite && ref.current ? trackDrag(ref.current, () => now.current) : undefined), [ref, lite]);
}

/** A row with Mail's swipes: it follows the finger, and past 40% of the row (or with a flick) letting go runs
 *  `act` for that side; otherwise it springs back. A still half second opens the row's menu instead (iOS's own
 *  half second, not the menu library's 700 ms, D145.4). The left edge stays the drawer's and the back swipe's.
 *  `side`: the side showing under the row while it moves; `swiped`: this touch was a swipe or a hold, never a tap. */
export function useRowSwipe(ref: RefObject<HTMLElement | null>, o: { /** Whether a touch may swipe or hold now (not while he renames it, or picks rows). */ on: () => boolean; /** The swipes this row has: a way it doesn't go comes back as 0. */ only?: (dx: number) => number; act: (side: "left" | "right") => void }) {
  const swiped = useRef(false);
  const cleanup = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(cleanup.current), []);
  /** The swipe is past the point where letting go acts. */
  const past = useRef(false);
  const [side, setSide] = useState<"left" | "right" | null>(null);
  const only = (dx: number) => (o.only ? o.only(dx) : dx);
  useHorizontalDrag(ref, {
    accept: (t) => ((swiped.current = false), o.on() && t.clientX > 24),
    // Radix's trigger opens on contextmenu, and clears its own timer.
    hold: (_, y) => {
      swiped.current = true; // Letting go after the menu opened is not a tap on the row.
      holdMenu(ref.current!, y);
    },
    begin: (dx) => {
      if (!only(dx)) return false;
      clearTimeout(cleanup.current);
      swiped.current = true;
      past.current = false;
      ref.current!.style.transition = "none";
    },
    move: (raw) => {
      const dx = only(raw);
      setSide(dx < 0 ? "left" : "right");
      ref.current!.style.transform = `translateX(${dx}px)`;
      // A tick as it passes the point where letting go acts, as Mail's rows give.
      const now = Math.abs(dx) > ref.current!.offsetWidth * 0.4;
      if (now && !past.current) tick.mark();
      past.current = now;
    },
    end: (raw, flick, cancelled) => {
      const dx = only(raw);
      const el = ref.current!;
      const w = el.offsetWidth;
      const go = !cancelled && dx !== 0 && (Math.abs(dx) > w * 0.4 || Math.abs(flick) > 0.5);
      const settle = () => {
        el.style.transition = "";
        el.style.transform = "";
        setSide(null);
      };
      const act = () => o.act(dx < 0 ? "left" : "right");
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        settle();
        if (go) act();
        return;
      }
      el.style.transition = "transform var(--t-3) var(--ease-out)";
      el.style.transform = go ? `translateX(${dx < 0 ? -w : w}px)` : "";
      // Grabbing the row again cancels the old drawing, never the action he already committed.
      cleanup.current = setTimeout(settle, 200);
      if (go) setTimeout(act, 200);
    },
  });
  return { side, swiped };
}
