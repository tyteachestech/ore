import { useEffect, useRef, useState } from "react";
import { chanceAfter } from "../../../packages/core/src/strong";
import { RATINGS } from "./DayLine";
import { Hint } from "./Hint";
import { about, heightOf, heightsOf, span, stepsOf, type Step } from "./memory";
import { strongFor, type Moment } from "./moment";
import { PHONE, type CardHistory } from "./ore";
import { count } from "./util";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** The last reviews that fit; an old exercise's first ones are the least of its story. */
const SHOWN = 8;
/** The row under an answer. It is never wider than an iPhone's column. */
const HIGH = 56, WIDEST = 300;
/** How far along a stretch of days goes: by its square root, so an early week still shows beside a late year. */
const along = (days: number, least: number) => Math.max(least, 7 * Math.sqrt(Math.max(0, days)));

/** Where the line stands at each review: up by `heightsOf`, and along by the days between. Between two reviews it falls as
 *  FSRS says his chance of recalling it does, then the recall lifts it. `ahead`: on to the day it stops being strong. */
function place(steps: readonly Step[], high: number, decay: number, ahead = false) {
  const tall = heightsOf(steps), last = steps.at(-1)!, size = high / HIGH;
  // The small line needs room for its dots.
  const least = 16 / size - 2;
  const on = ahead && last.rating > 1 && last.strong > 0 ? along(last.strong, least) : 0;
  const wide = steps.map((s, i) => (i ? along(s.gap, least) : 0));
  const k = size * Math.min(1, (WIDEST - 8) / (wide.reduce((n, w) => n + w, on) || 1));
  const up = (t: number) => high - 4 - t * (high - 8);
  let x = 4;
  const at = steps.map((_, i) => ({ x: (x += wide[i]! * k), y: up(tall[i]!) }));
  const fall = (i: number, days: number, to: number) =>
    Array.from({ length: 12 }, (_, n) => `L${at[i]!.x + ((to - at[i]!.x) * (n + 1)) / 12} ${up(tall[i]! * chanceAfter((days * (n + 1)) / 12, steps[i]!.strong, decay))}`).join("");
  const parts = at.slice(1).map((p, i) => {
    const days = steps[i + 1]!.gap, foot = p.x - Math.min(6, (p.x - at[i]!.x) * 0.4);
    return `${fall(i, days, foot)}C${(foot + p.x) / 2} ${up(tall[i]! * chanceAfter(days, steps[i]!.strong, decay))} ${(foot + p.x) / 2} ${p.y} ${p.x} ${p.y}`;
  });
  const end = x + on * k;
  return { at, parts, next: on ? fall(at.length - 1, last.strong, end) : "", end, wide: end + 4, up: (held: number) => up(heightOf(held, steps)) };
}

/** One exercise's memory as a line that builds up (D479): each recall lifts it, the slope after it is gentler each
 *  time, and what he has built stays filled in under it. The dots are his reviews and their height the gaps he recalled it
 *  across; the slopes are FSRS's estimate. `fresh`: the last rise is drawn in, then how long it should stay strong
 *  stretches out ahead of it, dotted. `past`: the longest he held before he missed it, a mark the new rise passes. */
export function MemoryLine({ steps, decay, high = HIGH, fresh, past }: { steps: readonly Step[]; decay: number; high?: number; fresh?: boolean; past?: number }) {
  const { at, parts, next, end: until, wide, up } = place(steps, high, decay, fresh);
  const last = steps.at(-1)!, end = at.at(-1)!, mark = past ?? (last.held < last.best ? last.best : 0);
  const start = `M${at[0]!.x} ${at[0]!.y}`, before = at.at(-2);
  const drawn = fresh && before ? parts.slice(0, -1) : parts;
  return (
    <svg className="memory-line" width={wide} height={high} viewBox={`0 0 ${wide} ${high}`} data-fresh={fresh || undefined} data-back={past ? true : undefined} aria-hidden="true">
      {next && (
        <g className="memory-ahead">
          <path className="memory-fill" d={`M${end.x} ${end.y}${next}V${high}H${end.x}Z`} />
          <path className="memory-path" d={`M${end.x} ${end.y}${next}`} />
          <line className="memory-best" x1={until} x2={until} y1={high} y2={next.slice(next.lastIndexOf(" ") + 1)} />
        </g>
      )}
      {parts.length > 0 && <path className="memory-fill" d={`${start}${parts.join("")}V${high}H${at[0]!.x}Z`} />}
      {mark > 0 && <line className="memory-best" x1={at[0]!.x} x2={end.x} y1={up(mark)} y2={up(mark)} />}
      {drawn.length > 0 && <path className="memory-path" d={start + drawn.join("")} />}
      {fresh && before && <path className="memory-path" data-now="" pathLength={1} d={`M${before.x} ${before.y}${parts.at(-1)}`} />}
      {at.map((p, i) => <circle key={i} className="memory-dot" data-missed={steps[i]!.rating === 1 || undefined} data-now={(i > 0 && i === at.length - 1) || undefined} cx={p.x} cy={p.y} r={high < HIGH ? 2.5 : 3} />)}
    </svg>
  );
}

/** What a rating showed (moment.ts), in the head bar: the line's newest rise and one number. How long the memory should stay
 *  strong in all is a hover away on the Mac, a tap on the iPhone; it waits while he looks. */
export function MomentChip({ moment, short, onGone }: { moment: Moment & { color?: string }; /** Room for the newest rise only. */ short: boolean; onGone: () => void }) {
  const [over, setOver] = useState(false), [open, setOpen] = useState(false), [leaving, setLeaving] = useState(false);
  const { kind, line, total, reviews, decay, past } = moment;
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (over) return;
    const go = setTimeout(() => setLeaving(true), kind === "miss" ? 4700 : 3200);
    const end = setTimeout(() => gone.current(), kind === "miss" ? 5000 : 3500);
    return () => (clearTimeout(go), clearTimeout(end), setLeaving(false));
  }, [over, open, kind]);
  const chip = (
    <div className="review-moment" data-kind={kind} data-color={moment.color} data-leaving={leaving || undefined} role="status" onPointerEnter={(e) => e.pointerType === "mouse" && setOver(true)} onPointerLeave={() => setOver(false)}>
      {reviews.length > 0 && <MemoryLine steps={stepsOf(reviews).slice(short ? -2 : -4)} decay={decay} high={28} past={past} fresh />}
      {line && <span className="moment-why">{open && total ? total : line}</span>}
      {(total || !line) && !open && <span className="sr-only">{total ?? "Missed"}</span>}
      {PHONE && total && <button className="moment-more" aria-label={total} aria-expanded={open} onClick={() => setOpen((v) => !v)} />}
    </div>
  );
  return !PHONE && total ? <Hint text={total}>{chip}</Hint> : chip;
}

/** How an exercise has gone (D149): its memory line, each review named on hover. It shows the past only: what a rating would
 *  win waits until he has rated (D246). Nothing animates: he sees this on every exercise. */
export function Timeline({ history }: { history: CardHistory }) {
  const steps = stepsOf(history.reviews).slice(-SHOWN);
  // A touch has no hover: on the phone a tap on the row lists each review's rating and date under it (Codex UX sweep 9).
  const [listed, setListed] = useState(false);
  const said = steps.map((s) => `${s.day.map((r) => RATINGS[r.rating - 1]).join(", then ")} · ${day(s.ts)}${s.gap && s.rating > 1 ? ` · after ${span(s.gap)}` : ""}${!PHONE && s.rating > 1 && about(s.strong) ? ` · ${strongFor(s.strong).toLowerCase()}` : ""}`);
  const { at } = place(steps, HIGH, history.decay);
  const last = steps.at(-1)!;
  const label = `${count(history.reviews.length, "review")}${last.best ? `. Longest gap recalled: ${span(last.best)}` : ""}`;
  const line = (
    <span className="timeline" role="img" aria-label={label}>
      <MemoryLine steps={steps} decay={history.decay} />
      {!PHONE && at.map((p, i) => <Hint key={i} text={said[i]!} side="top"><i style={{ left: p.x, top: p.y }} /></Hint>)}
    </span>
  );
  if (!PHONE) return line;
  return (
    <>
      <button className="timeline-tap" aria-expanded={listed} aria-label={`${label}. ${listed ? "Hide" : "Show"} each one's rating and date`} onClick={() => setListed((v) => !v)}>
        {line}
      </button>
      {listed && <p className="timeline-list">{said.join(", ")}</p>}
    </>
  );
}
