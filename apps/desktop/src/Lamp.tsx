import { useEffect, useRef } from "react";
import { easeStep } from "./glide";
import { still } from "./still";

/* The lamp (D263): how a thing that is running right now says so. Its icon turns amber inside a thin ring that breathes
   with a real signal; off, it is grey and still. The radio's button (Radio.tsx) follows the sound's level; a thing with
   no level to read (the Mac's voice, a reply being written) calls `pulse` each time something really happens (a word
   spoken, words arriving) and its ring follows `glow`, which fades between pulses. */

const last = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();
/** A sleeping lamp can wait for real activity instead of polling once per frame. */
export function onPulse(id: string, wake: () => void) {
  const group = listeners.get(id) ?? new Set<() => void>();
  group.add(wake);
  listeners.set(id, group);
  return () => {
    group.delete(wake);
    if (!group.size) listeners.delete(id);
  };
}
/** Something just happened in the running thing `id`. */
export function pulse(id: string, now = performance.now()) {
  last.set(id, now);
  listeners.get(id)?.forEach((wake) => wake());
}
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
    let raf = 0, lv = 0, last = performance.now();
    const tick = (now: number) => {
      lv += (read.current() - lv) * easeStep(0.12, now - last);
      last = now;
      ref.current?.style.setProperty("opacity", String(0.25 + 0.75 * Math.min(1, lv)));
      raf = requestAnimationFrame(tick);
    };
    tick(last);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <span ref={ref} className="lamp-ring" aria-hidden="true" />;
}
