import { useState } from "react";
import { RATINGS } from "./DayLine";
import { Hint } from "./Hint";
import { span, stepsOf, type Step } from "./memory";
import { PHONE, type CardHistory } from "./ore";
import { count } from "./util";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** The last reviews that fit; an old exercise's first ones are the least of its story. */
const SHOWN = 8;
/** The row under an answer. It is never wider than an iPhone's column. */
const HIGH = 56, WIDEST = 300;
const log = (days: number) => Math.log1p(Math.max(0, days));

/** Where the line stands at each review: up by the longest gap held, so a new longest always rises past everything before it,
 *  and along by the days between, squeezed so an early week still shows beside a late month. After a miss it keeps part of
 *  its height: something learned well and missed is not back at nothing. */
function place(steps: readonly Step[], high: number) {
  const best = Math.max(1, ...steps.map((s) => s.best));
  const share = (held: number) => 0.16 + 0.84 * (held / best) ** 0.6;
  const tall = steps.map((s) => (s.rating === 1 ? 0.45 * share(s.best) : share(s.held)));
  const wide = steps.map((s, i) => (i ? (high / 56) * (12 + 14 * log(s.gap)) : 0));
  const k = Math.min(1, (WIDEST - 8) / (wide.reduce((n, w) => n + w, 0) || 1));
  const up = (t: number) => high - 4 - t * (high - 8);
  let x = 4;
  const at = steps.map((_, i) => ({ x: (x += wide[i]! * k), y: up(tall[i]!) }));
  // Between two reviews it slips a little, less the longer it has lasted (an estimate), then the recall lifts it.
  const parts = at.slice(1).map((p, i) => {
    const from = at[i]!, days = steps[i]!.held, slip = up(tall[i]! * (0.72 + 0.24 * Math.min(1, log(days) / log(60))));
    const foot = p.x - Math.min(9, (p.x - from.x) * 0.45), low = steps[i + 1]!.rating === 1 ? Math.max(slip, p.y) : slip;
    return `C${from.x + (foot - from.x) * 0.3} ${from.y + (slip - from.y) * 0.75} ${foot - (foot - from.x) * 0.3} ${slip} ${foot} ${slip}C${foot + 4} ${slip} ${p.x - 4} ${low === slip ? p.y : low} ${p.x} ${p.y}`;
  });
  return { at, parts, wide: x + 4, up: (held: number) => up(share(held)) };
}

/** One exercise's memory as a line that builds up (D-new-memory-line): each recall lifts it, the slope after it is gentler each
 *  time, and what he has built stays filled in under it. The dots are his reviews; the slopes are estimates. `fresh`: the
 *  last rise is drawn in. `past`: the longest he held before he missed it, a mark the new rise passes. */
export function MemoryLine({ steps, high = HIGH, fresh, past }: { steps: readonly Step[]; high?: number; fresh?: boolean; past?: number }) {
  const { at, parts, wide, up } = place(steps, high);
  const last = steps.at(-1)!, end = at.at(-1)!, mark = past ?? (last.held < last.best ? last.best : 0);
  const start = `M${at[0]!.x} ${at[0]!.y}`, before = at.at(-2);
  const drawn = fresh && before ? parts.slice(0, -1) : parts;
  return (
    <svg className="memory-line" width={wide} height={high} viewBox={`0 0 ${wide} ${high}`} data-fresh={fresh || undefined} data-back={past ? true : undefined} aria-hidden="true">
      {parts.length > 0 && <path className="memory-fill" d={`${start}${parts.join("")}V${high}H${at[0]!.x}Z`} />}
      {mark > 0 && <line className="memory-best" x1={at[0]!.x} x2={end.x} y1={up(mark)} y2={up(mark)} />}
      {drawn.length > 0 && <path className="memory-path" d={start + drawn.join("")} />}
      {fresh && before && <path className="memory-path" data-now="" pathLength={1} d={`M${before.x} ${before.y}${parts.at(-1)}`} />}
      {at.map((p, i) => <circle key={i} className="memory-dot" data-missed={steps[i]!.rating === 1 || undefined} data-now={(i > 0 && i === at.length - 1) || undefined} cx={p.x} cy={p.y} r={high < HIGH ? 2.5 : 3} />)}
    </svg>
  );
}

/** How an exercise has gone (D149): its memory line, each review named on hover. It shows the past only: what a rating would
 *  win waits until he has rated (D246). Nothing animates: he sees this on every exercise. */
export function Timeline({ history }: { history: CardHistory }) {
  const steps = stepsOf(history.reviews).slice(-SHOWN);
  // A touch has no hover: on the phone a tap on the row lists each review's rating and date under it (Codex UX sweep 9).
  const [listed, setListed] = useState(false);
  const said = steps.map((s) => `${RATINGS[s.rating - 1]} · ${day(s.ts)}${s.gap && s.rating > 1 ? ` · after ${span(s.gap)}` : ""}`);
  const { at } = place(steps, HIGH);
  const { best, held } = steps.at(-1)!;
  // What he has proved, in words: the line has no scale of its own.
  const proved = best ? <span className="timeline-held" aria-hidden="true">Held {span(best)}{held < best && " before"}</span> : null;
  const label = `${count(history.reviews.length, "review")}${best ? `. Longest held: ${span(best)}` : ""}`;
  const line = (
    <span className="timeline" role="img" aria-label={label}>
      <MemoryLine steps={steps} />
      {!PHONE && at.map((p, i) => <Hint key={i} text={said[i]!} side="top"><i style={{ left: p.x, top: p.y }} /></Hint>)}
    </span>
  );
  if (!PHONE) return <>{line}{proved}</>;
  return (
    <>
      <button className="timeline-tap" aria-expanded={listed} aria-label={`${label}. ${listed ? "Hide" : "Show"} each one's rating and date`} onClick={() => setListed((v) => !v)}>
        {line}{proved}
      </button>
      {listed && <p className="timeline-list">{said.join(", ")}</p>}
    </>
  );
}
