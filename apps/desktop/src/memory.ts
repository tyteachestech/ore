import type { CardHistory } from "./ore";

// An exercise's memory from its reviews (D479): the gaps he recalled it across, which set how high its line stands, and
// how long FSRS expects it to stay strong after each (strong.ts), which sets how it slopes.

type Rated = CardHistory["reviews"][number];
/** One review on its exercise's line. `gap`: whole days since the one before. `held`: the longest gap he has recalled it
 *  across since he last missed it, 0 on a miss. `best`: the longest he ever had, this review included. `day`: this
 *  review and any second look the same day. */
export type Step = Rated & { gap: number; held: number; best: number; day: Rated[] };

const DAY = 86_400_000;
const midnight = (ts: string | number) => new Date(ts).setHours(0, 0, 0, 0);
/** Less than this between two reviews is a second look, even across midnight. */
const SECOND_LOOK = 4 * 3_600_000;
/** Days between two reviews on his calendar: an evening and the next morning are a day apart. */
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a) < SECOND_LOOK ? 0 : Math.max(0, Math.round((midnight(b) - midnight(a)) / DAY)));

/** The line's steps, oldest first. A second go on the same day (the relearn pass after a miss) is no gap held, so it
 *  adds no step; it leaves the miss standing. */
export function stepsOf(reviews: readonly Rated[]): Step[] {
  const out: Step[] = [];
  for (const r of reviews) {
    const was = out.at(-1), gap = was ? daysBetween(was.ts, r.ts) : 0;
    if (was && !gap) {
      // Missed on a second look that day: the day ends on a miss.
      out[out.length - 1] = { ...was, ...(r.rating === 1 ? { rating: 1, held: 0 } : {}), strong: r.strong, day: [...was.day, r] };
      continue;
    }
    const held = r.rating === 1 ? 0 : Math.max(was?.held ?? 0, gap);
    out.push({ ...r, gap, held, best: Math.max(was?.best ?? 0, held), day: [r] });
  }
  return out;
}

export const heightOf = (held: number, steps: readonly Step[]) => 0.16 + 0.84 * (held / Math.max(1, ...steps.map((s) => s.best))) ** 0.6;
/** How high the line stands at each step, 0 to 1: up by the longest gap held, against the longest he ever held, so a new
 *  longest always rises past everything before it. After a miss it keeps part of its height (something learned well and
 *  missed is not back at nothing), and the recall after it always lifts it. */
export function heightsOf(steps: readonly Step[]): number[] {
  return steps.map(s => {
    const miss = 0.45 * heightOf(s.best, steps);
    if (s.rating === 1) return miss;
    // Still recovering, even if the miss is off the left edge. Keep the first lift until the gap earns more.
    return Math.max(heightOf(s.held, steps), s.held < s.best ? miss + 0.08 : 0);
  });
}

/** "12 days", "8 weeks", "5 months": a gap in the unit a person would say, rounded down so it never says more than he held. */
export function span(days: number): string {
  const [n, unit] = days < 14 ? [days, "day"] : days < 61 ? [Math.floor(days / 7), "week"] : days < 730 ? [Math.floor(days / 30.44), "month"] : [Math.floor(days / 365), "year"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** An estimate in the same units, to the nearest; "" under half a day. */
export function about(days: number): string {
  const unit = days < 13.5 ? 1 : days < 61 ? 7 : days < 730 ? 30.44 : 365;
  return days < 0.5 ? "" : span(Math.ceil(Math.round(days / unit) * unit));
}
