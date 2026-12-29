import { expect, test } from "bun:test";
import { shown } from "../src/today";
import type { CardRow } from "../src/db";
import type { Review } from "../src/reviews";
const cards = [{ id: "p", kind: "prompt", skills: ["s"], state: "retired" }, { id: "f", kind: "card", skills: ["s"] }] as CardRow[];
const r = (card: string, ts: string, rating = 3, variant?: string) => ({ card, ts, rating, variant }) as Review;
test("shown counts distinct delayed explanations and first passed cases, including retired exercises", () => {
  const reviews = [r("p", "2026-12-01T10:00:00"), r("p", "2026-12-01T11:00:00"), r("p", "2026-12-02T09:00:00", 2), r("p", "2026-12-03T09:00:00"), r("p", "2026-12-04T09:00:00", 4, "v"), r("p", "2026-12-05T09:00:00", 1), r("f", "2026-12-06T09:00:00", 3, "v")];
  expect(shown(cards, reviews, "s")).toEqual({ explained: 1, applied: 2, used: 0, habit: 0, history: [{ date: "2026-12-03", total: 1 }, { date: "2026-12-04", total: 2 }, { date: "2026-12-06", total: 3 }] });
  expect(shown(cards, reviews.slice(0, 3), "s").explained).toBe(0);
  expect(shown(cards, reviews, "other").history).toEqual([]);
});
test("a calendar day, not 24 hours, qualifies; same-day gains share one history point", () => {
  const reviews = [r("p", "2026-12-01T23:59:00"), r("p", "2026-12-02T00:01:00", 3, "v"), r("p", "2026-12-03T00:01:00", 4, "v")];
  expect(shown(cards, reviews, "s").history).toEqual([{ date: "2026-12-02", total: 2 }]);
});

test("a pass minutes after a miss proves nothing; the next day's first answer does", () => {
  const reviews = [r("p", "2026-12-01T10:00:00"), r("p", "2026-12-08T10:00:00", 1), r("p", "2026-12-08T10:05:00"), r("f", "2026-12-08T10:06:00", 1, "v"), r("f", "2026-12-08T10:11:00", 3, "v")];
  expect(shown(cards, reviews, "s")).toMatchObject({ explained: 0, applied: 0, history: [] });
  expect(shown(cards, [...reviews, r("p", "2026-12-09T10:00:00")], "s").explained).toBe(1);
  // Nor when midnight falls between the miss and its retry.
  expect(shown(cards, [r("p", "2026-12-01T10:00:00"), r("p", "2026-12-08T23:57:00", 1), r("p", "2026-12-09T00:04:00")], "s").explained).toBe(0);
});

import { tempLibrary } from "./helpers";
import { addSnippet } from "../src/ingest";
import { writeNewCard } from "../src/cards";
import { recordReview } from "../src/study";
import { startSession, endSession } from "../src/sessions";
test("receipts count the first delayed explanation once and write no memory gems", async () => {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "A principle to explain." });
  const c = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why?", answer: "Because.", rubric: [] });
  await recordReview(lib, c.meta.id, { rating: 3, now: new Date("2026-12-01T12:00:00") });
  const s = await startSession(lib, new Date("2026-12-02T12:00:00"));
  await recordReview(lib, c.meta.id, { rating: 3, session: s.id, now: new Date("2026-12-02T12:01:00") });
  const end = await endSession(lib, new Date("2026-12-02T12:02:00"), false, s.id);
  expect(end).toMatchObject({ explained: 1, applied: 0 });
  expect(end.cut).toBeUndefined();
  const next = await startSession(lib, new Date("2026-12-03T12:00:00"));
  await recordReview(lib, c.meta.id, { rating: 4, session: next.id, now: new Date("2026-12-03T12:01:00") });
  expect(await endSession(lib, new Date("2026-12-03T12:02:00"), false, next.id)).toMatchObject({ explained: 0, applied: 0 });
});

test("then and now leaves out one he missed first and got right on its retry", async () => {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "A principle to explain." });
  const make = (question: string) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question, answer: "Because.", rubric: [] }).meta.id;
  const old = make("Why?"), other = make("How?");
  await recordReview(lib, old, { rating: 3, answer: "first words", now: new Date("2026-01-01T12:00:00") });
  await recordReview(lib, other, { rating: 3, now: new Date("2026-08-01T12:00:00") });
  const s = await startSession(lib, new Date("2026-08-02T12:00:00"));
  await recordReview(lib, other, { rating: 3, session: s.id, now: new Date("2026-08-02T12:01:00") });
  await recordReview(lib, old, { rating: 1, answer: "wrong", session: s.id, now: new Date("2026-08-02T12:02:00") });
  await recordReview(lib, old, { rating: 3, answer: "just read it", session: s.id, now: new Date("2026-08-02T12:08:00") });
  expect((await endSession(lib, new Date("2026-08-02T12:09:00"), false, s.id)).then_now).toBeUndefined();
  const next = await startSession(lib, new Date("2026-08-09T12:00:00"));
  await recordReview(lib, old, { rating: 3, answer: "my own words", session: next.id, now: new Date("2026-08-09T12:01:00") });
  expect((await endSession(lib, new Date("2026-08-09T12:02:00"), false, next.id)).then_now).toMatchObject({ then: "first words", now: "my own words" });
});

import { addTry, markTried } from "../src/tries";
import { skillReport } from "../src/study";
import { today } from "../src/today";
import { setItemArchived } from "../src/items";
test("real use counts tries, not uses, and archived sources keep their proofs", async () => {
  const lib = await tempLibrary();
  const { tried, item } = await addTry(lib, { skill: "learning", plan: "Explain the idea in a meeting" });
  await markTried(lib, tried.id, { reflection: "It helped", next: "Try it again" });
  expect(skillReport(lib, "learning")!.shown).toMatchObject({ used: 1, habit: 0 });
  await markTried(lib, tried.id, { reflection: "I do this now" });
  await setItemArchived(lib, item.meta.id, true);
  expect(skillReport(lib, "learning")!.shown).toMatchObject({ used: 1, habit: 1 });
  expect(today(lib).skills.find((s) => s.skill === "learning")!.shown).toMatchObject({ used: 1, habit: 1 });
});

import { loadSkills, removeSkill, restoreSkill } from "../src/skills";
test("removing and restoring a skill no longer writes a memory peak", async () => {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "An idea." });
  const c = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why?", answer: "Because.", rubric: [] });
  let now = new Date("2026-01-01T12:00:00");
  for (let i = 0; i < 5; i++) now = new Date((await recordReview(lib, c.meta.id, { rating: 3, now })).due_next);
  const { removed } = await removeSkill(lib, "learning");
  expect(removed.skill.earned_peak).toBeUndefined();
  await restoreSkill(lib, removed);
  expect(loadSkills(lib).skills.find((s) => s.id === "learning")!.earned_peak).toBeUndefined();
});
