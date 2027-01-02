import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { easeStep } from "./glide";
import { onlyMoved } from "./Hint";
import { Letters } from "./Letters";
import type { CardHistory } from "./ore";
import { still } from "./still";

/* The days ahead as a line of ticks, today at its left (D467: "On the line" and "Look ahead"). A rating is
   the day it brings an exercise back, so Review rates on it, and the end of a session shows where the exercises landed.
   Near days have more room than far ones (a log scale), and the ticks keep every day in its true place. */

const DAY = 86_400_000;
const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** Whole days from today to `iso`, by his calendar: 09:00 tomorrow is one, at 22:55 too (F182). */
export const daysTo = (iso: string, now = Date.now()) => Math.max(0, Math.round((midnight(Date.parse(iso)) - midnight(now)) / DAY));

/** "Today", "Tomorrow", "Sat, Jan 2" (each stands alone, never in a sentence), and past ten months the month and its year. */
export function dayName(iso: string, now = Date.now()): string {
  const d = daysTo(iso, now);
  if (d < 2) return d ? "Tomorrow" : "Today";
  return new Date(iso).toLocaleDateString(undefined, d > 300 ? { month: "short", year: "numeric" } : { weekday: "short", month: "short", day: "numeric" });
}

const log = (d: number) => Math.log1p(d);
/** Where each of `days` (in order) stands on a line `width` wide that ends `end` days out, no two nearer than `gap`. */
export function placeDays(days: readonly number[], end: number, width: number, gap = 0): number[] {
  // From the first of them, not from today: an exercise that comes back in a week at the soonest uses the whole line.
  const from = log(Math.min(days[0]!, end)), all = log(Math.max(1, end)) - from, even = width / Math.max(1, days.length - 1);
  const room = all ? Math.min(gap, even) : even;
  const xs = days.map((d) => ((log(Math.min(d, end)) - from) / (all || 1)) * width);
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i]!, xs[i - 1]! + room);
  for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i]!, width - (xs.length - 1 - i) * room);
  return xs;
}

/** Where day `d` falls between the days already placed. */
export function dayX(d: number, days: readonly number[], xs: readonly number[]): number {
  let i = days.findIndex((x) => x >= d);
  if (i < 0) return xs.at(-1)!;
  if (days[i] === d || i === 0) return xs[i]!;
  i--;
  const at = (log(d) - log(days[i]!)) / (log(days[i + 1]!) - log(days[i]!));
  return xs[i]! + at * (xs[i + 1]! - xs[i]!);
}

/** The days that get a tick: each day of the first month, then each month, then each year. */
export const tickDays = (end: number) => {
  const out: number[] = [];
  for (let d = 0; d <= end; d += d < 30 ? 1 : d < 360 ? 30 : 360) out.push(d);
  return out;
};

/** Days nearer to the next than this fade as they crowd, so a far line's days never run together into a bar. */
const TICK_GAP = 7;
type Tick = { x: number; key: boolean; faint?: number };
function ticksOf(days: readonly number[], xs: readonly number[], end: number): Tick[] {
  const out: Tick[] = xs.map((x) => ({ x, key: true }));
  let last = -Infinity;
  for (const d of tickDays(end)) {
    const x = dayX(d, days, xs), gap = x - last;
    if (gap < 2) continue;
    last = x;
    if (xs.every((k) => Math.abs(k - x) >= 3)) out.push({ x, key: false, faint: Math.min(1, gap / TICK_GAP) });
  }
  return out.sort((a, b) => a.x - b.x);
}

const BASE = 40, SHORT = 5, TALL = 9;
/** The ticks as they stand; `raise` says how much taller each is while something is near. */
const Ticks = ({ ticks }: { ticks: Tick[] }) => ticks.map((t, i) => <line key={i} className="day-tick" data-key={t.key || undefined} strokeOpacity={t.faint} x1={t.x} x2={t.x} y1={BASE} y2={BASE - (t.key ? TALL : SHORT)} />);
function raise(svg: SVGSVGElement, ticks: Tick[], by: (x: number) => number) {
  svg.querySelectorAll<SVGLineElement>(".day-tick").forEach((el, i) => {
    const t = ticks[i];
    if (t) el.setAttribute("y2", String(+(BASE - (t.key ? TALL : SHORT) - by(t.x)).toFixed(2)));
  });
}
const near = (d: number, w: number) => Math.exp(-((d / w) ** 2));

/** The width of `ref`'s box, kept as it changes. */
function useWidth(ref: React.RefObject<HTMLElement | null>, first: number) {
  const [w, setW] = useState(first);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => el.clientWidth && setW(el.clientWidth);
    read();
    const seen = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    seen?.observe(el);
    return () => seen?.disconnect();
  }, []);
  return w;
}

export const RATINGS = ["Again", "Hard", "Good", "Easy"] as const;
/** How long a rating is seen to land before the next exercise comes. */
export const LAND_MS = 140;
/** Room at each end for the first and last names; iOS's larger text needs more. */
const PAD = 20;
/** The pointer holds to a rating's day this near it, and trails it further out. */
const HOLD = 26;

/** The four ratings on the days they would bring the exercise back: a dot rests on the one offered, follows the pointer
 *  or a finger along the line, and `landed` drops onto its day. `button` draws each rating's own button (its hint, its
 *  guard); together they cover the line, so a press anywhere takes the nearest. */
export function RateLine({ next, at, landed, color, onAim, onPick, children }: { next: CardHistory["next"] | null; /** The rating the dot rests on, 1 to 4. */ at: number; landed?: number; color?: string; onAim: (rating: number | undefined) => void; onPick: (rating: number) => void; children: (place: (i: number) => CSSProperties) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), label = useRef<HTMLSpanElement>(null);
  const type = Number(document.documentElement.style.getPropertyValue("--type")) || 1;
  const wide = useWidth(box, 480), pad = Math.round(PAD + 40 * Math.max(0, type - 1)), W = wide - pad * 2;
  // One with no schedule to show (its history went away) keeps its four in an even row, with no days claimed.
  const days = next ? ([1, 2, 3, 4] as const).map((r) => daysTo(next[r])) : [0, 1, 2, 3];
  for (let i = 1; i < 4; i++) days[i] = Math.max(days[i]!, days[i - 1]!);
  const end = Math.max(1, days[3]!);
  const xs = next ? placeDays(days, end, W, 68 * Math.max(1, type)) : [0, 1, 2, 3].map((i) => (i * W) / 3);
  const ticks = next ? ticksOf(days, xs, end) : xs.map((x) => ({ x, key: true }));
  // What the loop below reads: where to, how lively the ticks are, and since when it has been landing.
  const to = useRef({ x: xs[at - 1]!, lift: 0, landed: 0, ticks });
  const run = useRef<() => void>(() => {});
  const hand = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  to.current.ticks = ticks;
  if (!hand.current?.moved) to.current.x = xs[(landed ?? at) - 1]!;

  useEffect(() => {
    let x = to.current.x, v = 0, lift = 0, frame = 0, last = 0;
    const dot = () => svg.current?.querySelector<SVGCircleElement>(".day-dot");
    const draw = (t?: number) => {
      const s = to.current, el = svg.current;
      if (!el) return;
      // No frame time under Reduce Motion: land at once, without a wave.
      const elapsed = s.landed && t !== undefined ? Math.max(0, t - s.landed) : 0;
      const down = s.landed && t === undefined ? 1 : Math.min(1, elapsed / 120), wave = elapsed / (LAND_MS + 120);
      dot()?.setAttribute("cx", x.toFixed(2));
      dot()?.setAttribute("cy", String(BASE + 10 * (1 - (1 - down) ** 3)));
      dot()?.setAttribute("r", String(5 - 2 * down));
      raise(el, s.ticks, (tx) => near(tx - x, 34) * 13 * lift * (1 - down) + (wave > 0 && wave < 1 ? near(Math.abs(tx - x) - wave * 220, 26) * 9 * (1 - wave) : 0));
      if (label.current) label.current.style.transform = `translateX(${Math.max(0, Math.min(wide - label.current.offsetWidth, x + pad - label.current.offsetWidth / 2))}px)`;
    };
    const step = (t: number) => {
      const s = to.current, dt = Math.min(0.032, last ? (t - last) / 1000 : 0.016);
      last = t;
      for (let i = 0; i < 2; i++) (v += ((s.x - x) * 420 - v * 38) * (dt / 2)), (x += v * (dt / 2));
      lift += (s.lift - lift) * easeStep(0.16, dt * 1000);
      draw(t);
      const rest = Math.abs(s.x - x) < 0.1 && Math.abs(v) < 1 && Math.abs(s.lift - lift) < 0.01 && !s.landed;
      if (rest) (x = s.x), (v = 0), (lift = s.lift), (frame = last = 0), draw(t);
      else frame = requestAnimationFrame(step);
    };
    run.current = () => {
      if (still()) {
        cancelAnimationFrame(frame);
        frame = last = v = lift = 0;
        x = to.current.x;
        return draw();
      }
      if (!frame) frame = requestAnimationFrame(step);
    };
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, [wide, pad]);
  useEffect(() => {
    // A rating that couldn't be saved lifts off again, to be given once more.
    to.current.landed = landed ? performance.now() : 0;
    if (landed) (hand.current = null), (to.current.x = xs[landed - 1]!);
    run.current();
  }, [at, landed, wide, next]);

  const nearest = (px: number) => xs.reduce((b, x, i) => (Math.abs(x - px) < Math.abs(xs[b]! - px) ? i : b), 0);
  const aim = (e: React.PointerEvent) => {
    if (landed || !box.current) return;
    const px = Math.max(0, Math.min(W, e.clientX - box.current.getBoundingClientRect().left - pad)), i = nearest(px), off = px - xs[i]!;
    to.current.x = xs[i]! + Math.sign(off) * Math.max(0, Math.abs(off) - HOLD) * 0.55;
    to.current.lift = 1;
    onAim(i + 1);
    run.current();
  };
  const rest = () => {
    hand.current = null;
    to.current.lift = 0;
    to.current.x = xs[at - 1]!;
    onAim(undefined);
    run.current();
  };
  const shown = (landed ?? at) - 1;
  return (
    <div
      ref={box}
      className="review-rate"
      aria-busy={landed ? true : undefined}
      role="group"
      aria-label="How well did you remember it?"
      data-color={color}
      onPointerMove={(e) => {
        const h = hand.current;
        if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) h.moved = true;
        // A pointer that only had the screen change under it has aimed at nothing.
        onlyMoved(e);
        if (!e.defaultPrevented) aim(e);
      }}
      onPointerDown={(e) => void (e.pointerType !== "mouse" && (hand.current = { x: e.clientX, y: e.clientY, moved: false }))}
      // A finger that slid along the line rates where it lifts; one that slid off it takes nothing.
      onPointerUp={(e) => {
        const h = hand.current, b = box.current?.getBoundingClientRect();
        if (!h?.moved || !b) return void (hand.current = null);
        const on = e.clientY > b.top - 40 && e.clientY < b.bottom + 40, i = nearest(e.clientX - b.left - pad);
        rest();
        if (on) onPick(i + 1);
      }}
      onPointerCancel={rest}
      onPointerLeave={(e) => void (e.pointerType === "mouse" && rest())}
      onBlur={(e) => void (!e.currentTarget.contains(e.relatedTarget) && onAim(undefined))}
    >
      <svg ref={svg} className="day-line" width={wide} height={56} viewBox={`${-pad} 0 ${wide} 56`} aria-hidden="true">
        <Ticks ticks={ticks} />
        <circle className="day-dot" cx={to.current.x} cy={BASE} r={5} />
      </svg>
      {next && (
        <span ref={label} className="day-label" aria-hidden="true">
          <Letters text={dayName(next[(shown + 1) as 1 | 2 | 3 | 4])} />
        </span>
      )}
      {children((i) => {
        const left = i ? (xs[i - 1]! + xs[i]!) / 2 + pad : 0, right = i < 3 ? (xs[i]! + xs[i + 1]!) / 2 + pad : wide;
        return { left, width: right - left, "--at": `${xs[i]! + pad - left}px` } as CSSProperties;
      })}
    </div>
  );
}

/** Where the exercises of a session went: a dot under the day each comes back, landing one after another. */
export function AheadLine({ dues, colorOf, go }: { dues: { due: string; skill: string }[]; colorOf: (skill: string) => string | undefined; go: boolean }) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const wide = useWidth(box, 420), W = wide - 12;
  const rows = dues.map((d) => ({ ...d, n: daysTo(d.due) })).sort((a, b) => a.n - b.n);
  const end = Math.max(7, rows.at(-1)?.n ?? 0), last = new Date(Date.now() + end * DAY).toISOString();
  const days = [0, end], xs = [0, W];
  const ticks = ticksOf(days, xs, end);
  // Exercises of one day stand under each other, closer once a day has more than a dozen: every one is there to count.
  const seen = new Map<number, number>();
  const dots = rows.map((r) => {
    const x = Math.round(dayX(r.n, days, xs)), k = [...seen].find(([at]) => Math.abs(at - x) < 7)?.[0] ?? x, row = seen.get(k) ?? 0;
    seen.set(k, row + 1);
    return { x: k, row, color: colorOf(r.skill) };
  });
  const low = dots.reduce((n, d) => Math.max(n, d.row), 0);
  const pitch = Math.min(8, 96 / Math.max(1, low));
  const gap = Math.min(55, 900 / Math.max(1, dots.length));
  useEffect(() => {
    if (!go || still() || !svg.current) return;
    const el = svg.current, t0 = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const p = (t - t0) / 1100;
      raise(el, ticks, (x) => (p < 1 ? near(x - p * W, 34) * 13 * Math.min(1, p * 5, (1 - p) * 5) : 0));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => (cancelAnimationFrame(frame), raise(el, ticks, () => 0));
  }, [go, wide]);
  return (
    <div ref={box} className="ahead" data-go={go || undefined}>
      <svg ref={svg} className="day-line" width={wide} height={BASE + 16 + low * pitch} viewBox={`-6 0 ${wide} ${BASE + 16 + low * pitch}`} aria-hidden="true">
        <Ticks ticks={ticks} />
        {dots.map((d, i) => <circle key={i} className="day-dot" data-color={d.color} cx={d.x} cy={BASE + 10 + d.row * pitch} r={3} style={{ "--after": `${Math.round(i * gap)}ms` } as CSSProperties} />)}
      </svg>
      <div className="ahead-ends" aria-hidden="true"><span>Today</span><span>{dayName(last)}</span></div>
    </div>
  );
}
