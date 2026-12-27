import { useEffect, useRef } from "react";
import { still } from "./still";

/* The lamp (D263): how a thing that is running right now says so. Its icon turns amber inside a thin ring that breathes
   with a real signal; off, it is grey and still. The radio's button (Radio.tsx) follows the sound's level; a thing with
   no level to read (the Mac's voice, a reply being written) calls `pulse` each time something really happens (a word
   spoken, words arriving) and its ring follows `glow`, which fades between pulses. */

const last = new Map<string, number>();
/** Something just happened in the running thing `id`. */
export const pulse = (id: string, now = performance.now()) => void last.set(id, now);
/** How lately `id` pulsed: 1 at a pulse, fading to 0 over `fade` ms. */
export const glow = (id: string, fade = 400, now = performance.now()) => {
  const t = last.get(id);
  return t === undefined ? 0 : Math.max(0, 1 - (now - t) / fade);
};

/** The ring round a small round control, at its edge, brightening with `level` (0 to 1). Reduce Motion: it is lit and still. */
export function LampRing({ level }: { level: () => number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const read = useRef(level);
  read.current = level;
  useEffect(() => {
    if (still()) return;
    let raf = 0, lv = 0;
    const tick = () => {
      lv += (read.current() - lv) * 0.12;
      ref.current?.style.setProperty("opacity", String(0.25 + 0.75 * Math.min(1, lv)));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <span ref={ref} className="lamp-ring" aria-hidden="true" />;
}
