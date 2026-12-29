import { findCard } from "./cards.ts";
import { findVariant } from "./remix.ts";
import { questionHash, type Review } from "./reviews.ts";
import type { Library } from "./library.ts";

export interface ExplanationPair { card: string; question: string; then_ts: string; then: string; now: string }
export const THEN_NOW_BACK_DAYS = 180;

/** First and latest written answers to the same idea; the longest interval wins. */
export function explanationPair(reviews: readonly Review[], question: (r: Review) => string | undefined, latest?: ReadonlySet<Review>): ExplanationPair | undefined {
  const groups = new Map<string, Review[]>();
  for (const r of reviews) {
    if (!r.answer?.trim() || !r.question_hash) continue;
    const key = JSON.stringify([r.card, r.variant, r.question_hash]);
    const group = groups.get(key) ?? [];
    group.push(r);
    groups.set(key, group);
  }
  let pair: ExplanationPair | undefined, longest = THEN_NOW_BACK_DAYS * 864e5 - 1;
  for (const group of groups.values()) {
    group.sort((a, b) => a.ts.localeCompare(b.ts));
    const first = group[0]!, last = group.at(-1)!;
    const gap = Date.parse(last.ts) - Date.parse(first.ts);
    if (gap <= longest || (latest && !latest.has(last))) continue;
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
