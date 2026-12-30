import { findCard } from "./cards.ts";
import { findVariant } from "./remix.ts";
import { questionHash, type Review } from "./reviews.ts";
import type { Library } from "./library.ts";
import { reviewDay } from "./ids.ts";

export interface ExplanationPair { card: string; question: string; then_ts: string; then: string; now: string }
export const THEN_NOW_BACK_DAYS = 180;

/** What he recalled: the first answer to an exercise each day, when it was not a miss. A retry comes minutes after he
 *  saw the answer, so it shows nothing. `reviews` in time order. */
export function recalledFirst(reviews: readonly Review[]): Set<Review> {
  return new Set(firstAnswers(reviews).filter((r) => r.rating > 1));
}

/** Each exercise's first answer of the day, in time order. One soon after a miss is its retry, even past midnight and
 *  after a retry rated Hard. */
export function firstAnswers<R extends Pick<Review, "card" | "ts" | "rating" | "tz">>(reviews: readonly R[]): R[] {
  const last = new Map<string, R>(), retry = retries(reviews);
  return reviews.filter((r) => {
    const before = last.get(r.card);
    last.set(r.card, r);
    return !before || (reviewDay(before) !== reviewDay(r) && !retry.has(r));
  });
}

/** The answers that came within six hours of a miss of the same exercise: he had just seen the answer. */
export function retries<R extends Pick<Review, "card" | "ts" | "rating">>(reviews: readonly R[]): Set<R> {
  const missed = new Map<string, number>(), out = new Set<R>();
  for (const r of reviews) {
    const at = Date.parse(r.ts), miss = missed.get(r.card);
    if (miss !== undefined && at - miss < 6 * 3_600_000) out.add(r);
    if (r.rating === 1) missed.set(r.card, at);
  }
  return out;
}

/** First written answer and the last one in `latest` to the same idea; the longest interval wins. */
export function explanationPair(reviews: readonly Review[], question: (r: Review) => string | undefined, latest: ReadonlySet<Review>): ExplanationPair | undefined {
  const groups = new Map<string, Review[]>();
  for (const r of reviews) {
    // A line edited by hand can hold a number, and its rating still counts.
    if (typeof r.answer !== "string" || !r.answer.trim() || !r.question_hash) continue;
    const key = JSON.stringify([r.card, r.variant, r.question_hash]);
    const group = groups.get(key) ?? [];
    group.push(r);
    groups.set(key, group);
  }
  let pair: ExplanationPair | undefined, longest = THEN_NOW_BACK_DAYS * 864e5 - 1;
  for (const group of groups.values()) {
    group.sort((a, b) => a.ts.localeCompare(b.ts));
    const first = group[0]!, last = group.findLast((r) => latest.has(r));
    if (!last) continue;
    const gap = Date.parse(last.ts) - Date.parse(first.ts);
    if (gap <= longest) continue;
    const q = question(last);
    if (!q) continue;
    longest = gap;
    pair = { card: last.card, question: q, then_ts: first.ts, then: first.answer!.trim(), now: last.answer!.trim() };
  }
  return pair;
}

export function explanationQuestion(lib: Library, r: Review): string | undefined {
  try {
    const c = findCard(lib, r.card);
    if (c.meta.kind !== "prompt" || c.meta.figure) return;
    const question = r.variant ? findVariant(lib, r.card, r.variant).question : c.question;
    if (questionHash(question) === r.question_hash) return question;
  } catch { /* A removed exercise has nothing to compare. */ }
}
