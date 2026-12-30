// The answers he typed and hasn't rated (review-drafts.ts), as Review and the quick quiz share them.
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const KEYS = ["window", "document", "localStorage", "addEventListener"] as const;
const prior = Object.fromEntries(KEYS.map((k) => [k, g[k]]));
afterAll(() => KEYS.forEach((k) => (g[k] = prior[k])));
g.window = w;
g.document = w.document;
g.localStorage = w.localStorage;
g.addEventListener = w.addEventListener.bind(w);
const { reviewDrafts }: typeof import("../src/review-drafts") = await import("../src/review-drafts");
const { kept }: typeof import("../src/util") = await import("../src/util?review-drafts-test" as string);

let n = 0;
/** Two windows' views of the same stored drafts. */
const windows = () => {
  const store = kept<never>(`t.review-drafts.${n++}`);
  return [reviewDrafts(store), reviewDrafts(store)] as const;
};
const card = { id: "a", variant: undefined, question: "Why does spacing work?" };

// F2976
test("rating an exercise clears its own answer, never a newer one typed in the other window", () => {
  const [review, quiz] = windows();
  review.open(card);
  review.keep(card, "the first answer", undefined, "the first answer");
  quiz.open(card);
  quiz.keep(card, "a longer, newer answer");
  review.clear(card.id);
  expect(quiz.answers(card).active?.text).toBe("a longer, newer answer");
  // The second try he was on is spent with that rating.
  expect(quiz.open(card)?.firstTry).toBeUndefined();
  quiz.clear(card.id);
  expect(quiz.answers(card).active).toBeUndefined();
});

test("an answer brought back or judged surer in the other window is cleared once it is rated", () => {
  const [review, quiz] = windows();
  review.keep(card, "half an answer", 2);
  expect(quiz.open(card)).toMatchObject({ text: "half an answer", conf: 2 });
  quiz.clear(card.id);
  expect(review.answers(card).active).toBeUndefined();
  // How sure he is, a missed first check or an emptied box in the other window is no other answer.
  review.keep(card, "again");
  quiz.open(card);
  quiz.keep(card, "again", 1, "again");
  review.clear(card.id);
  expect(quiz.answers(card).active).toBeUndefined();
  review.keep(card, "once more");
  quiz.keep(card, "");
  review.clear(card.id);
  expect(quiz.answers(card)).toEqual({});
});

test("the answer he broke off last is known, today's only, and not one with no words in it", () => {
  const [w] = windows();
  expect(w.newest()).toBeUndefined();
  const day = 24 * 3600_000, now = Date.now();
  w.set("old", { text: "Two days ago", asked: "" }, now - 2 * day);
  expect(w.newest()).toBeUndefined();
  w.set("first", { text: "He learns", asked: "" }, now - 2000);
  w.set("last", { text: "He learns that how", asked: "" }, now - 1000);
  w.set("bare", { text: " ", asked: "" }, now);
  expect(w.newest()).toBe("last");
  // Put off with Later it waits its turn; taken back, or typed in again, it is what he is doing.
  w.putOff("last", true);
  expect(w.newest()).toBe("first");
  w.putOff("last", false);
  expect(w.newest()).toBe("last");
  w.putOff("last", true);
  w.keep({ ...card, id: "last" }, "He learns that how much");
  expect(w.newest()).toBe("last");
});

test("a draft typed for another wording of the exercise is dropped as it opens", () => {
  const [review] = windows();
  review.keep(card, "an answer to the old words");
  expect(review.open({ ...card, question: "What does spacing do?" })).toBeUndefined();
  expect(review.open(card)).toBeUndefined();
});
