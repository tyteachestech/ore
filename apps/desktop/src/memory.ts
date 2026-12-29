import type { CardHistory } from "./ore";

// What he has shown he can remember, from his reviews alone (D-new-memory-line): the gaps he recalled an exercise
// across. No estimate counts here, so a line drawn from it never claims more than he did.

type Rated = CardHistory["reviews"][number];
/** One review on its exercise's line. `gap`: whole days since the one before. `held`: the longest gap he has recalled it
 *  across since he last missed it, 0 on a miss. `best`: the longest he ever had, this review included. */
export type Step = Rated & { gap: number; held: number; best: number };

const DAY = 86_400_000;
const midnight = (ts: string | number) => new Date(ts).setHours(0, 0, 0, 0);
/** Days between two reviews on his calendar: an evening and the next morning are a day apart. */
const daysBetween = (a: string, b: string) => Math.max(0, Math.round((midnight(b) - midnight(a)) / DAY));

/** The line's steps, oldest first. A second go on the same day (the relearn pass after a miss) is no gap held, so it
 *  adds no step; it leaves the miss standing. */
export function stepsOf(reviews: readonly Rated[]): Step[] {
  const out: Step[] = [];
  for (const r of reviews) {
    const was = out.at(-1), gap = was ? daysBetween(was.ts, r.ts) : 0;
    if (was && !gap) {
      // Missed on a second look that day: the day ends on a miss.
      if (r.rating === 1) out[out.length - 1] = { ...was, rating: 1, held: 0 };
      continue;
    }
    const held = r.rating === 1 ? 0 : Math.max(was?.held ?? 0, gap);
    out.push({ ...r, gap, held, best: Math.max(was?.best ?? 0, held) });
  }
  return out;
}

/** "12 days", "8 weeks", "5 months": a gap in the unit a person would say, rounded down so it never says more than he held. */
export function span(days: number): string {
  const [n, unit] = days < 14 ? [days, "day"] : days < 61 ? [Math.floor(days / 7), "week"] : days < 730 ? [Math.floor(days / 30.44), "month"] : [Math.floor(days / 365), "year"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
