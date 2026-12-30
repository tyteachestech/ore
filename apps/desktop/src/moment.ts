import { about, stepsOf } from "./memory";
import type { CardHistory } from "./ore";

/** What a rating showed about his memory (D479), once he has rated and never before: `held` recalled it days later,
 *  `back` passed the longest gap he had before he missed it, `applied` solved it as a new case for the first time,
 *  `miss` a miss on one he once held a week or more. A first look, or a second one the same day, shows nothing. */
export type Moment = {
  kind: "held" | "back" | "applied" | "miss";
  /** One number: the days this recall adds to how long it stays strong. A miss has none, only its line. */
  line: string;
  /** How long it should stay strong in all, for a hover or a tap. */
  total?: string;
  /** Empty when this rating added nothing to the line: a second go the same day. */
  reviews: CardHistory["reviews"];
  decay: number;
  /** `back`: the gap he has just passed. */
  past?: number;
};

/** A miss shows its line only when he once held it this many days. */
const WORTH_SHOWING = 7;

export const strongFor = (days: number) => `Strong for about ${about(days)}`;

/** `remix`: he answered a new case of it (D66). */
export function momentFor(history: CardHistory | undefined, rating: 1 | 2 | 3 | 4, o: { remix?: boolean; now?: number } = {}): Moment | null {
  if (!history) return null;
  const strong = history.strong[rating];
  const reviews = [...history.reviews, { ts: new Date(o.now ?? Date.now()).toISOString(), rating, strong }];
  const before = stepsOf(history.reviews), after = stepsOf(reviews);
  const was = before.at(-1), is = after.at(-1)!, rose = after.length > before.length;
  const say = (kind: Moment["kind"], line: string): Moment => ({ kind, line, ...(line && rose ? { total: strongFor(strong) } : {}), reviews: rose ? reviews : [], decay: history.decay });
  if (rating === 1) return was && was.held > 0 && was.best >= WORTH_SHOWING && rose ? say("miss", "") : null;
  if (o.remix && rating >= 3 && !history.applied) return say("applied", "Solved a new case");
  const more = was && rose ? about(strong - was.strong) : "";
  if (!was || !more) return null;
  if (was.held < was.best && is.held >= was.best && was.best >= WORTH_SHOWING) return { ...say("back", `+${more}`), past: was.best };
  return say("held", `+${more}`);
}
