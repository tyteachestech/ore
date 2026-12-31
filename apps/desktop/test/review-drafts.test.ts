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
const { joinDrafts, reviewDrafts }: typeof import("../src/review-drafts") = await import("../src/review-drafts");
const { kept, flushKept }: typeof import("../src/util") = await import("../src/util?review-drafts-test" as string);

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

test("how sure he is, set in a window he hasn't typed in, leaves the words typed in the other one", () => {
  const [review, quiz] = windows();
  review.open(card);
  quiz.keep(card, "typed in the quiz");
  review.sure(card, "", 2);
  expect(quiz.answers(card).active).toMatchObject({ text: "typed in the quiz", conf: 2 });
  // Emptied there, the words still on screen here are his answer.
  review.keep(card, "abc");
  quiz.open(card);
  quiz.keep(card, "");
  review.sure(card, "abc", 2);
  expect(review.answers(card).active).toMatchObject({ text: "abc", conf: 2 });
  review.open(card);
  quiz.keep(card, "typed in the quiz");
  // Nor does rating what this window shows take them.
  review.clear(card.id);
  expect(quiz.answers(card).active?.text).toBe("typed in the quiz");
});

test("how sure he is of one wording never takes in, or takes away, an answer typed to another wording in the other window", () => {
  const [review, quiz] = windows();
  const other = { ...card, variant: "v1", question: "The same thing, asked another way?" };
  review.open(card);
  quiz.keep(other, "an answer to the other wording");
  review.sure(card, "", 2);
  expect(quiz.answers(other).active?.text).toBe("an answer to the other wording");
  expect(review.answers(card).active).toBeUndefined();
  review.sure(card, "his own words", 2);
  expect(review.answers(card).active).toMatchObject({ text: "his own words", conf: 2 });
});

test("words typed in one window just after the other rated that exercise stay, and a draft typed before it goes", async () => {
  // Two pages, each with its own copy of what is stored.
  const key = `t.review-drafts.pages`;
  const pages = [reviewDrafts(kept<never>(key)), reviewDrafts(kept<never>(key))] as const;
  const [main, quiz] = pages;
  main.keep(card, "the rated answer");
  await flushKept();
  w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
  quiz.open(card);
  main.clear(card.id);
  await Bun.sleep(3);
  quiz.keep(card, "typed right after");
  await flushKept(); // the clearing first, then the words
  w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
  expect(reviewDrafts(kept<never>(key)).answers(card).active?.text).toBe("typed right after");
  quiz.keep(card, "typed before the rating");
  main.open(card);
  await Bun.sleep(3);
  main.delete(card.id);
  await flushKept();
  expect(reviewDrafts(kept<never>(key)).answers(card).active).toBeUndefined();
});

test("a hint in one window never takes back words being typed in the other, whichever is stored first", async () => {
  for (const [i, before] of ["", "the first words", "", "the first words"].entries()) {
    const key = `t.review-drafts.hint.${i}`;
    // The page made first is stored first.
    const pages = [reviewDrafts(kept(key, undefined, joinDrafts)), reviewDrafts(kept(key, undefined, joinDrafts))];
    const [review, quiz] = i < 2 ? [pages[0]!, pages[1]!] : [pages[1]!, pages[0]!];
    const told = () => w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
    if (before) {
      quiz.keep(card, before, 1);
      await flushKept();
      told();
    }
    review.open(card, "retrieval");
    quiz.keep(card, "the words he is typing", 2);
    await Bun.sleep(3);
    review.hint(card, "retrieval", 1);
    await flushKept();
    told();
    await flushKept();
    for (const page of [review, quiz, reviewDrafts(kept(key, undefined, joinDrafts))])
      expect(page.answers(card).active).toMatchObject({ text: "the words he is typing", conf: 2, cue: { level: 1 } });
    // Words typed after the hint, in the window that gave it, are the newer ones.
    await Bun.sleep(3);
    review.keep(card, "typed after the hint");
    await flushKept();
    told();
    expect(quiz.answers(card).active).toMatchObject({ text: "typed after the hint", cue: { level: 1 } });
  }
});

test("Hint and More stay with an unfinished attempt, even before typing, through confidence, retry and Later", () => {
  const [review, quiz] = windows();
  const source = "Effortful retrieval";
  review.hint(card, source, 1);
  expect(quiz.open(card, source)?.cue?.level).toBe(1);
  quiz.keep(card, "practice");
  quiz.hint(card, source, 2);
  quiz.sure(card, "practice", 1);
  quiz.keep(card, "practice", 1, "practice");
  quiz.putOff(card.id, true);
  expect(review.open(card, source)).toMatchObject({ text: "practice", firstTry: "practice", conf: 1, cue: { level: 2 } });
  expect(review.open(card, "A different answer")?.cue).toBeUndefined();
  review.clear(card.id);
  expect(quiz.open(card, source)).toBeUndefined();
});

test("a hint leaves newer quiz words alone and does not follow them into a new attempt", () => {
  const [review, quiz] = windows();
  review.open(card);
  quiz.keep(card, "newer words");
  review.hint(card, "retrieval", 1);
  review.clear(card.id);
  expect(quiz.open(card, "retrieval")?.text).toBe("newer words");
  expect(quiz.open(card, "retrieval")?.cue).toBeUndefined();
});

test("a later rating or changed hint source retires the cue without renewing the words", () => {
  const [review, quiz] = windows();
  const at = Date.now() - 1000;
  for (const source of ["retrieval", "a different answer"]) {
    review.set(card.id, { asked: "\n" + card.question, text: "my draft", cue: { source: "retrieval", level: 1 } }, at);
    const rated = source === "retrieval" ? at + 1 : at - 1;
    expect(quiz.open(card, source, rated)?.cue).toBeUndefined();
    expect(review.answers(card).at).toBe(at);
    expect(review.open(card, "retrieval")?.text).toBe("my draft");
    expect(review.answers(card).active?.cue).toBeUndefined();
  }
});
