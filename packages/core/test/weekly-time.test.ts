import { afterEach, expect, setSystemTime, test } from "bun:test";
import { writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { endSession, reopenSession, startSession } from "../src/sessions.ts";
import { recordReview, undoReview } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";

afterEach(() => setSystemTime());

// F-new-weekly-undo-clock. The end screen uses the clock, even when the log has to
// put this session's replacement one tick beyond the event that reopened it.
for (const { name, otherEnd, undoAt, expected } of [
  { name: "first nonempty session in the same tick", otherEnd: null, undoAt: 0, expected: 20 },
  { name: "earlier session before a clock correction", otherEnd: -20, undoAt: 60, expected: null },
  { name: "another device's end still in the future", otherEnd: 30, undoAt: 60, expected: 20 },
]) test(`weekly confidence after Undo: ${name}`, async () => {
  const at = (seconds: number) => new Date(2026, 10, 18, 12, 0, seconds);
  setSystemTime(at(0));
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
  const { meta: { id } } = writeNewCard(lib, { item: item.meta.id, skills: ["learning"], topics: [],
    kind: "prompt", content_type: "concept", question: "How do you space practice?", answer: "Leave a gap.", rubric: ["A gap"] });
  const ai = { vendor: "mock", model: "test", prompt_version: "grade@1" };
  for (let i = 0; i < 20; i++) {
    await recordReview(lib, id, { rating: 3, confidence: 3, answer: "Leave a gap.", ai_rating: 3, ai, now: at(i - 80) });
  }

  await startSession(lib, at(-40));
  expect((await endSession(lib, at(-39), "check")).calibration).toBeNull();
  if (otherEnd !== null) {
    await startSession(lib, at(-30));
    await recordReview(lib, id, { rating: 3, now: at(-25) });
    await endSession(lib, at(otherEnd));
  }
  const session = await startSession(lib, at(-10));
  const review = await recordReview(lib, id, { rating: 3, now: at(-5) });
  await endSession(lib, at(undoAt));
  setSystemTime(at(undoAt));
  await undoReview(lib, id, review.ts, at(undoAt));
  await reopenSession(lib, session.id);
  setSystemTime(at(0));
  await recordReview(lib, id, { rating: 3, now: at(0) });
  const replacement = await endSession(lib, at(0), "check");
  expect(replacement.reviews).toBe(1);
  expect(replacement.calibration?.sure_n ?? null).toBe(expected);
});
