import { span, stepsOf } from "./memory";
import type { CardHistory } from "./ore";

/** What a rating showed about his memory (D-new-memory-line), said once he has rated and never before: `held` recalled it across
 *  a gap of days, `back` passed the longest gap he had before he missed it, `longest` the longest gap he has recalled
 *  anything across, `applied` solved it as a new case for the first time, `miss` a miss on one he once held a week or
 *  more, which says what he proved and never that it is lost. A first look, or a second one the same day, says nothing. */
export type Moment = { kind: "held" | "back" | "longest" | "applied" | "miss"; line: string; /** Empty when this rating added nothing to the line: a second go the same day. */ reviews: CardHistory["reviews"]; /** `back`: the gap he has just passed. */ past?: number };

/** A miss names the gap held before only from here up: "Held 2 days before" is no comfort. */
const WORTH_NAMING = 7;
const DAY = 86_400_000;

/** Whole days since he last saw it; 0 for one he never has. */
export const daysSince = (history: CardHistory | undefined, now: number): number => {
  const ts = history?.reviews.at(-1)?.ts;
  return ts ? Math.floor((now - Date.parse(ts)) / DAY) : 0;
};

/** `longest`: the longest gap he recalled something across earlier this session, which the history of an exercise
 *  fetched ahead may not have yet. `remix`: he answered a new case of it (D66). */
export function momentFor(history: CardHistory | undefined, rating: 1 | 2 | 3 | 4, o: { remix?: boolean; now?: number; longest?: number } = {}): Moment | null {
  if (!history) return null;
  const now = o.now ?? Date.now();
  const reviews = [...history.reviews, { ts: new Date(now).toISOString(), rating }];
  const before = stepsOf(history.reviews), after = stepsOf(reviews);
  const was = before.at(-1), is = after.at(-1)!;
  const say = (kind: Moment["kind"], line: string): Moment => ({ kind, line, reviews: after.length > before.length ? reviews : [] });
  if (rating === 1) return was && was.held > 0 && was.best >= WORTH_NAMING ? say("miss", `Held ${span(was.best)} before`) : null;
  if (o.remix && rating >= 3 && !history.applied) return say("applied", "Solved a new case");
  if (!was || after.length === before.length) return null;
  if (was.held < was.best && is.held >= was.best && was.best >= WORTH_NAMING) {
    const n = after.length - 1 - after.findLastIndex((s) => s.rating === 1);
    return { ...say("back", `Past ${span(was.best)} again, in ${n} ${n === 1 ? "review" : "reviews"}`), past: was.best };
  }
  const gap = daysSince(history, now);
  if (gap >= 21 && gap > Math.max(history.longest_days, o.longest ?? 0)) return say("longest", `Longest gap yet · ${span(gap)}`);
  return say("held", `Held ${span(is.gap)}`);
}
