import { expect, test } from "bun:test";
import { explanationPair } from "../src/then-now.ts";
import type { Review } from "../src/reviews.ts";

const r = (card: string, day: number, answer: string, extra = {}) => ({ card, ts: new Date(Date.UTC(2025, 0, 1) + day * 864e5).toISOString(), answer, question_hash: "q", rating: 3, ...extra }) as Review;
test("first and latest own explanations, longest interval rather than oldest first date", () => {
  const all = [r("a", 0, "first a"), r("b", 10, "first b"), r("a", 190, "latest a"), r("b", 220, "latest b"), r("b", 215, "earlier b")];
  const pair = explanationPair(all, () => "Question");
  expect(pair).toMatchObject({ card: "b", then: "first b", now: "latest b" });
  expect(explanationPair([r("a", 0, "first"), r("a", 179, "latest")], () => "Question")).toBeUndefined();
});
test("no pair from blank answers, different questions or different cases; current explanation required", () => {
  const first = r("a", 0, "first");
  for (const last of [r("a", 200, " "), r("a", 200, "now", { question_hash: "changed" }), r("a", 200, "now", { variant: "v" })]) {
    expect(explanationPair([first, last], () => "Question")).toBeUndefined();
  }
  expect(explanationPair([first, r("a", 200, "now")], () => undefined)).toBeUndefined();
});
