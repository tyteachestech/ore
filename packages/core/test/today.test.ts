import { describe, expect, spyOn, test } from "bun:test";
import * as db from "../src/db.ts";
import * as reviews from "../src/reviews.ts";
import { chmodSync, copyFileSync, cpSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { findCard, writeCardContent, writeCardMeta, writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { findItem, listItems, setItemStatus } from "../src/items.ts";
import { appendJsonl } from "../src/fsutil.ts";
import { localDay } from "../src/ids.ts";
import { paths } from "../src/library.ts";
import { DEPTH_CAP_DAYS, endSession, firstEndThisWeek, reopenSession, startSession } from "../src/sessions.ts";
import { readReviews, reviewLogFiles, type Review } from "../src/reviews.ts";
import { calibration, raterStats } from "../src/stats.ts";
import { addSkill, archiveSkill, loadSkills, reviewSettings, setAiVendor, setReviewSettings, setSkillLook } from "../src/skills.ts";
import { NO_SKILL } from "../src/no-skill.ts";
import { cardHistory, dueQueue, libraryStats, orderedDue, recordReview, undoReview } from "../src/study.ts";
import { emptyState } from "../src/scheduler.ts";
import { level, nextLevelAt, reminderNote, reviewOpening, skillGrowth, skillStrength, SOLID_DAYS, today } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

/** Drafts wait until the day after they were written (D65), so queue checks run a day later. */
// Tomorrow at midday, not at this minute: a test that steps a few minutes on must stay in the same day. Run at
// 23:59:43 UTC, "two minutes later" was the day after and its new exercise no longer counted (F1053).
const T = () => new Date(new Date(Date.now() + 864e5).setHours(12, 0, 0, 0));

async function library(n: number, skills = ["learning"]) {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
  const cards = Array.from({ length: n }, (_, i) =>
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics: ["spacing"], content_type: "fact", question: `Q${i}?`, answer: "A", rubric: [] }));
  return { lib, item, cards };
}

test("Today carries the current picker labels only for skills with exercises due", async () => {
  const { lib } = await library(1, ["learning", "teaching"]);
  await setSkillLook(lib, "learning", { hook: "Don't send this to the picker.", color: "red" });
  const names = loadSkills(lib).skills.filter((k) => ["learning", "teaching"].includes(k.id));
  expect(names).toHaveLength(2);
  const now = T();
  const choices = () => today(lib, now).review_skills;
  expect(choices()).toEqual(names.map(({ id, name, icon, color, priority }) => ({ id, name, icon, color, priority })));
  await archiveSkill(lib, "teaching", true);
  expect(choices()?.map((s) => s.id)).toEqual(["learning"]);
  await setReviewSettings(lib, { new_per_day: 0 });
  expect(choices()).toEqual([]);
});

// Month rehearsal: what he rated at 9:09 last Monday came due at 9:09 today. His 9:00 review never offered it, and
// at 9:09 Home took back "today counts".
test("an exercise is due from the start of its day, so a day that counted stays counted", async () => {
  const { lib, cards } = await library(2);
  const at = (days: number, h: number, m = 0) => new Date(new Date(T().getTime() + days * 864e5).setHours(h, m, 0, 0));
  const [late, other] = cards.map((c) => c.meta.id) as [string, string];
  const { due_next } = await recordReview(lib, late, { rating: 3, confidence: 2, now: at(0, 21, 30) });
  await recordReview(lib, other, { rating: 3, confidence: 2, now: at(0, 21, 31) });
  const due = new Date(due_next);
  const morning = new Date(new Date(due).setHours(0, 1, 0, 0));
  expect(dueQueue(lib, new Date(new Date(due).setHours(0, 0, -60, 0))).map((e) => e.id)).toEqual([]);
  expect(dueQueue(lib, morning).map((e) => e.id).sort()).toEqual([late, other].sort());
  for (const id of [late, other]) await recordReview(lib, id, { rating: 3, confidence: 2, now: morning });
  for (const now of [morning, new Date(due.getTime() + 60_000)]) expect(today(lib, now)).toMatchObject({ met: true, caught_up: true, due: 0 });
});

/** A second device: a copy of the library that hasn't seen the first's reviews since. Its logs come back with `merge`. */
function offline(lib: { root: string }) {
  const phone = { root: `${lib.root}-phone` };
  cpSync(lib.root, phone.root, { recursive: true });
  const merge = () => {
    for (const f of reviewLogFiles(phone)) copyFileSync(f, join(paths.reviews(lib), basename(f)));
  };
  return { phone, merge };
}

/** Rates on the named device. */
async function on(device: string, rate: () => Promise<unknown>) {
  const was = process.env.ORE_DEVICE;
  process.env.ORE_DEVICE = device;
  try {
    await rate();
  } finally {
    if (was === undefined) delete process.env.ORE_DEVICE;
    else process.env.ORE_DEVICE = was;
  }
}

describe("daily review settings (D60)", () => {
  test("defaults, then set in skills.yaml keeping comments", async () => {
    const { lib } = await library(0);
    expect(reviewSettings(lib)).toEqual({ goal_minutes: 10, weekdays_only: false, new_per_day: 10, remix: true, ask_plans: true, plan: "", reminder: "" });
    expect(await setReviewSettings(lib, { goal_minutes: 15, weekdays_only: true })).toEqual({ goal_minutes: 15, weekdays_only: true, new_per_day: 10, remix: true, ask_plans: true, plan: "", reminder: "" });
    expect(readFileSync(paths.skills(lib), "utf8")).toContain("# Skills (D25)");
    await setReviewSettings(lib, { ask_plans: false });
    expect(reviewSettings(lib).ask_plans).toBe(false);
    await setReviewSettings(lib, { ask_plans: true });
    expect(reviewSettings(lib).ask_plans).toBe(true);
    await expect(setReviewSettings(lib, { goal_minutes: 0 })).rejects.toThrow();
  });
});

describe("daily plan and reminder (D67)", () => {
  test("one reminder, only when set, the day counts, the goal is unmet and cards wait", async () => {
    const { lib, cards } = await library(2);
    const later = T();
    expect(reminderNote(lib, later).notify).toBe(false); // no time set
    await setReviewSettings(lib, { reminder: "08:30", plan: "my morning coffee" });
    expect(reminderNote(lib, later)).toEqual({ notify: true, title: "After my morning coffee, I review.", body: "About 1 min, the most useful ones first." });
    await expect(setReviewSettings(lib, { reminder: "8:30" })).rejects.toThrow("HH:MM");
    await setReviewSettings(lib, { plan: "" });
    expect(reminderNote(lib, later).title).toBe("A short review, if you like");
    for (const c of cards) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: later }); // caught up: met
    expect(reminderNote(lib, later).notify).toBe(false);
  });
});

describe("calibration (D69)", () => {
  const r = (confidence: number, ai_rating: number | undefined, days = 1, in_head = false) =>
    ({ ts: new Date(Date.now() - days * 864e5).toISOString(), card: "C", confidence, ai_rating, in_head, rating: 3 }) as unknown as Review;
  test("Sure answers on typed Explain cards in the last 12 weeks, checked by the AI's marks; null below 20", () => {
    const rs = [...Array.from({ length: 17 }, () => r(3, 4)), ...Array.from({ length: 3 }, () => r(3, 2))];
    expect(calibration(rs.slice(0, 19), () => true)).toMatchObject({ sure_n: 19, sure_right: null });
    expect(calibration(rs, () => true)).toMatchObject({ sure_n: 20, sure_right: 0.85 });
    // Fact cards (no AI rating), in-head answers, other confidences and old reviews don't count.
    expect(calibration([...rs, r(3, undefined), r(3, 1, 1, true), r(2, 1), r(3, 1, 90)], () => true).sure_n).toBe(20);
    // A Fact checked by the AI after a near miss says nothing about his explanations.
    expect(calibration([...rs, { ...r(3, 1), card: "fact" }], (card) => card !== "fact").sure_n).toBe(20);
  });

  test("each confidence tap's share right, from 10 answers; Guess and Think so count by the same rules (D165)", () => {
    const rs = [
      ...Array.from({ length: 17 }, () => r(3, 4)), ...Array.from({ length: 3 }, () => r(3, 2)),
      ...Array.from({ length: 6 }, () => r(1, 3)), ...Array.from({ length: 4 }, () => r(1, 1)),
      ...Array.from({ length: 9 }, () => r(2, 3)),
      r(1, undefined), r(1, 4, 1, true), r(1, 4, 90),
    ];
    expect(calibration(rs, () => true).levels).toEqual([
      { confidence: 1, n: 10, right: 0.6 },
      { confidence: 2, n: 9, right: null },
      { confidence: 3, n: 20, right: 0.85 },
    ]);
  });

  test("shows on the week's first session end that had reviews", async () => {
    const { lib, cards } = await library(1);
    await startSession(lib);
    await endSession(lib); // left at once: no reviews
    expect(firstEndThisWeek(lib)).toBe(false);
    // Reviews of one card are one review per millisecond (a repeated log line is dropped), so the
    // second is a millisecond later, as a fast machine could otherwise write both in the same one.
    const t = Date.now();
    await startSession(lib);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: new Date(t) });
    await endSession(lib);
    expect(firstEndThisWeek(lib)).toBe(true);
    await startSession(lib);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: new Date(t + 1) });
    await endSession(lib);
    expect(firstEndThisWeek(lib)).toBe(false);
  });
});

describe("AI vendor setting", () => {
  test("sets ai: in skills.yaml keeping comments; rejects unknown vendors", async () => {
    const { lib } = await library(0);
    expect(loadSkills(lib).ai).toBe("claude");
    await setAiVendor(lib, "codex");
    expect(loadSkills(lib).ai).toBe("codex");
    expect(readFileSync(paths.skills(lib), "utf8")).toContain("# ai: claude | codex");
    await expect(setAiVendor(lib, "gpt" as "codex")).rejects.toThrow();
  });
});

describe("new-card limit and skill filter (D58, D60)", () => {
  test("Home includes a quick quiz miss that arrives as the index opens (F1567)", async () => {
    const { lib, cards } = await library(1);
    const now = T();
    const card = cards[0]!.meta.id;
    await recordReview(lib, card, { rating: 1, confidence: 1, now });
    const file = reviewLogFiles(lib)[0]!;
    renameSync(file, file + ".held");
    // Both the full search index and the focused scheduling read open the
    // database here. Make the file arrive before either can scan the logs.
    const open = db.openDb;
    const opening = spyOn(db, "openDb").mockImplementationOnce((lib, waitMs) => {
      renameSync(file + ".held", file);
      return open(lib, waitMs);
    });
    try {
      expect(today(lib, now)).toMatchObject({ due: 1, caught_up: false, new_today: 1 });
    } finally {
      opening.mockRestore();
    }
  });

  for (const view of ["Home", "Review"]) test(`${view} counts a Good that arrives after the index opens without queuing it again (F1878)`, async () => {
    const { lib, cards } = await library(1);
    const now = T();
    const card = cards[0]!.meta.id;
    await recordReview(lib, card, { rating: 3, confidence: 2, now: new Date(now.getTime() - 90 * 864e5) });
    await recordReview(lib, card, { rating: 3, confidence: 2, elapsed_ms: 60_000, now });
    const file = reviewLogFiles(lib).at(-1)!;
    renameSync(file, file + ".held");
    // One new file, one replacement with the same name.
    if (view === "Review") writeFileSync(file, "");
    expect(today(lib, now).due).toBe(1);
    const read = reviews.reviewHistory;
    const arrival = spyOn(reviews, "reviewHistory").mockImplementationOnce((lib) => {
      renameSync(file + ".held", file);
      return read(lib);
    });
    try {
      if (view === "Home") expect(today(lib, now)).toMatchObject({ active_ms: 60_000, due: 0 });
      else {
        const start = reviewOpening(lib, now, { start: true });
        expect(start.today).toMatchObject({ active_ms: 60_000, due: 0 });
        expect(start.queue).toEqual([]);
      }
    } finally {
      arrival.mockRestore();
    }
  });

  test("Home counts the same due exercise, retry and selected draft as Start review", async () => {
    const { lib, cards, item } = await library(4);
    const now = T();
    const past = new Date(now.getTime() - 30 * 864e5);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: past });
    await recordReview(lib, cards[1]!.meta.id, { rating: 1, confidence: 1, now });
    await setReviewSettings(lib, { new_per_day: 2 });
    const prompt = writeNewCard(lib, {
      kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "fact",
      question: "Explain spacing", answer: "Leave time between attempts.", rubric: [], from: "notes",
    });
    const queue = dueQueue(lib, now, { start: true });
    expect(queue.map((e) => e.id)).toEqual([cards[0]!.meta.id, prompt.meta.id, cards[1]!.meta.id]);
    const home = today(lib, now);
    expect(home).toMatchObject({ due: 3, no_skill_due: 1, new_today: 1, new_waiting: 2, estimate_ms: 130_000 });
    expect(home.skills.find((s) => s.skill === "learning")?.due).toBe(2);
  });

  test("at most new_per_day unseen drafts a day, counting drafts already finished today", async () => {
    const { lib, cards } = await library(14);
    const at = T();
    expect(dueQueue(lib, at)).toHaveLength(10);
    expect(dueQueue(lib, at, { newLimit: false })).toHaveLength(14);
    for (const c of cards.slice(0, 4)) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: at });
    expect(dueQueue(lib, at)).toHaveLength(6); // 10 − 4 introduced today
    await setReviewSettings(lib, { new_per_day: 0 });
    expect(dueQueue(lib, at)).toHaveLength(0);
  });

  test("one draft reviewed offline on two devices takes one of the day's new places (F566)", async () => {
    const { lib, cards } = await library(2);
    await setReviewSettings(lib, { new_per_day: 2 });
    const at = T();
    const { phone, merge } = offline(lib);
    await on("mac", () => recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: at }));
    await on("iphone", () => recordReview(phone, cards[0]!.meta.id, { rating: 3, confidence: 2, now: new Date(at.getTime() + 60_000) }));
    merge();
    const later = new Date(at.getTime() + 120_000);
    const t = today(lib, later);
    expect({ new_today: t.new_today, caught_up: t.caught_up }).toEqual({ new_today: 1, caught_up: false });
    expect(dueQueue(lib, later).map((e) => e.id)).toContain(cards[1]!.meta.id);
  });

  test("a draft waits until the day after it was written (D65)", async () => {
    const { lib } = await library(2);
    expect(dueQueue(lib)).toHaveLength(0);
    expect(dueQueue(lib, new Date(), { newLimit: false })).toHaveLength(2);
    expect(dueQueue(lib, T())).toHaveLength(2);
  });

  test("over a backlog of due cards, every fifth card is new, up to new_per_day (D144)", async () => {
    const { lib, cards } = await library(40);
    const day1 = T();
    for (const c of cards.slice(0, 30)) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: day1 });
    const later = new Date(day1.getTime() + 90 * 864e5); // all 30 are overdue: a backlog far past the goal
    const q = dueQueue(lib, later);
    const fresh = q.flatMap((e, i) => (e.due === null ? [i] : []));
    expect(fresh).toEqual([4, 9, 14, 19, 24, 29, 34, 37, 38, 39]); // 1 in 5 while due cards last, then the rest of the 10
    await setReviewSettings(lib, { new_per_day: 2 });
    expect(dueQueue(lib, later).filter((e) => e.due === null)).toHaveLength(2);
  });

  test("with nothing due, new drafts come up to new_per_day, whatever the goal (D144)", async () => {
    const { lib } = await library(20);
    await setReviewSettings(lib, { goal_minutes: 1 });
    expect(dueQueue(lib, T())).toHaveLength(10);
    await setReviewSettings(lib, { new_per_day: 200 });
    expect(dueQueue(lib, T())).toHaveLength(20);
  });

  test("a same-day restart brings Again back within three intervening reviews and before new exercises", async () => {
    const { lib, cards } = await library(12);
    const day1 = T();
    for (const c of cards.slice(0, 6)) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: day1 });
    const later = new Date(day1.getTime() + 90 * 864e5);
    later.setHours(12, 0, 0, 0);
    const at = (minute: number) => new Date(later.getTime() + minute * 60_000);
    const missed = cards[0]!.meta.id;
    const first = await startSession(lib, at(0));
    await recordReview(lib, missed, { rating: 1, confidence: 3, now: at(1), session: first.id });
    await endSession(lib, at(2), false, first.id);

    const second = await startSession(lib, at(3));
    const q = dueQueue(lib, at(3), { start: true });
    expect(q.map((e) => (e.relearn ? "R" : e.due === null ? "N" : "D")).join("")).toBe("DDDRDNDNNNNN");
    expect(q[3]!.id).toBe(missed);
    for (const [i, e] of q.slice(0, 3).entries()) await recordReview(lib, e.id, { rating: 3, confidence: 3, now: at(4 + i), session: second.id });
    await endSession(lib, at(7), false, second.id);

    const third = await startSession(lib, at(8));
    expect(dueQueue(lib, at(8), { start: true })[0]).toMatchObject({ id: missed, relearn: true });
    await recordReview(lib, missed, { rating: 3, confidence: 3, now: at(9), session: third.id });
    expect(dueQueue(lib, at(10)).some((e) => e.id === missed)).toBe(false);
  });

  test("a draft written today takes no fifth place; it gets one tomorrow (D65, D144)", async () => {
    const { lib, cards } = await library(6);
    const past = new Date(Date.now() - 90 * 864e5);
    for (const c of cards.slice(0, 5)) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: past });
    expect(dueQueue(lib).map((e) => e.due === null)).toEqual([false, false, false, false, false]);
    expect(dueQueue(lib, T()).map((e) => e.due === null)).toEqual([false, false, false, false, true, false]);
  });

  test("the new cards' own order is the freshest finished source first (D60), under the skill filter too", async () => {
    const { lib, item: a, cards } = await library(8);
    const { item: b } = await addSnippet(lib, { text: "Interleaving beats blocking." });
    const { item: c } = await addSnippet(lib, { text: "Testing beats rereading." });
    const draftOn = (item: string, skills: string[], q: string) => writeNewCard(lib, { kind: "card", item, skills, topics: ["spacing"], content_type: "fact", question: q, answer: "A", rubric: [] });
    const fromB = draftOn(b.meta.id, ["learning"], "B?");
    const fromC = draftOn(c.meta.id, ["learning"], "C?");
    const habit = draftOn(c.meta.id, ["habits"], "H?");
    await setItemStatus(lib, a.meta.id, "done", "2026-01-01T00:00:00Z");
    await setItemStatus(lib, b.meta.id, "done", "2026-03-01T00:00:00Z");
    await setItemStatus(lib, c.meta.id, "done", "2026-02-01T00:00:00Z");
    const day1 = T();
    for (const card of cards) await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now: day1 });
    const later = new Date(day1.getTime() + 90 * 864e5);
    const fresh = dueQueue(lib, later).filter((e) => e.due === null).map((e) => e.id);
    expect(fresh).toEqual([fromB.meta.id, fromC.meta.id, habit.meta.id]);
    // Only the picked skill's new cards take the fifth places; the other skill's wait for their own session.
    const picked = dueQueue(lib, later, { skills: ["learning"] });
    expect(picked.flatMap((e, i) => (e.due === null ? [i] : []))).toEqual([4, 9]);
    expect(picked.filter((e) => e.due === null).map((e) => e.id)).toEqual([fromB.meta.id, fromC.meta.id]);
    expect(dueQueue(lib, later, { skills: ["habits"] }).map((e) => e.id)).toEqual([habit.meta.id]);
  });

  test("a finished source marked done again keeps the day it was finished, so its exercises don't jump the line", async () => {
    const { lib, item } = await library(1);
    await setItemStatus(lib, item.meta.id, "done", "2026-01-01T00:00:00Z");
    expect((await setItemStatus(lib, item.meta.id, "done")).finished_at).toBe("2026-01-01T00:00:00.000Z");
  });

  test("Review this source: only that source's cards, its drafts past the day's limit, even under an archived skill", async () => {
    const { lib, item: a, cards } = await library(2);
    const { item: b } = await addSnippet(lib, { text: "Interleaving beats blocking." });
    const draftOn = (item: string, skills: string[], q: string) => writeNewCard(lib, { kind: "card", item, skills, topics: [], content_type: "fact", question: q, answer: "A", rubric: [] });
    const fromB = draftOn(b.meta.id, ["learning"], "B?");
    const old = await addSkill(lib, "Old");
    const shelved = draftOn(b.meta.id, [old.id], "Old?");
    await archiveSkill(lib, old.id, true);
    // Written today: the day's limits hold them back from every other session (D65).
    expect(dueQueue(lib).map((e) => e.id)).not.toContain(fromB.meta.id);
    const only = dueQueue(lib, new Date(), { item: b.meta.id, newLimit: false }).map((e) => e.id);
    expect(only.sort()).toEqual([fromB.meta.id, shelved.meta.id].sort());
    expect(dueQueue(lib, new Date(), { item: a.meta.id, newLimit: false }).map((e) => e.id).sort()).toEqual(cards.map((c) => c.meta.id).sort());
  });

  test("source practice queues only future reviews, soonest due first", async () => {
    const { lib, item, cards: [later, sooner, due, unseen, retired, retry] } = await library(6);
    const { item: other } = await addSnippet(lib, { text: "Another source." });
    const outside = writeNewCard(lib, { kind: "card", item: other.meta.id, skills: [], topics: [], content_type: "fact", question: "Other?", answer: "A", rubric: [] });
    const now = T();
    const old = new Date(now.getTime() - 35 * 864e5);
    await recordReview(lib, later!.meta.id, { confidence: 2, rating: 4, now });
    await recordReview(lib, sooner!.meta.id, { confidence: 2, rating: 3, now });
    await recordReview(lib, due!.meta.id, { confidence: 2, rating: 3, now: old });
    await recordReview(lib, retired!.meta.id, { confidence: 2, rating: 3, now });
    const retiredCard = findCard(lib, retired!.meta.id);
    writeCardMeta(retiredCard, { ...retiredCard.meta, state: "retired" });
    await recordReview(lib, retry!.meta.id, { confidence: 2, rating: 1, now });
    await recordReview(lib, outside.meta.id, { confidence: 2, rating: 3, now });
    const opts = { item: item.meta.id, newLimit: false, start: true };
    const ordinary = dueQueue(lib, now, opts).map((e) => e.id);
    expect(ordinary.sort()).toEqual([due!.meta.id, unseen!.meta.id, retry!.meta.id].sort());
    const early = { ...opts, early: true };
    expect(dueQueue(lib, now, early).map((e) => e.id)).toEqual([sooner!.meta.id, later!.meta.id]);
  });

  test("exercises filed under no skill: Today counts them apart, and a pick takes them only with NO_SKILL (D204)", async () => {
    const { lib, item } = await library(0);
    const draft = (skills: string[], q: string) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics: [], content_type: "fact", question: q, answer: "A", rubric: [] });
    const filed = draft(["learning"], "Filed?");
    const none = draft([], "Unfiled?");
    const ghost = draft(["no-such-skill"], "Under a skill that is gone?");
    const t = today(lib, T());
    // The picker's rows add up to the session with every row ticked: the skills' rows plus the no-skill row.
    expect(t.due).toBe(3);
    expect(t.skills.find((s) => s.skill === "learning")?.due).toBe(1);
    expect(t.no_skill_due).toBe(2);
    expect(dueQueue(lib, T(), { skills: ["learning"] }).map((e) => e.id)).toEqual([filed.meta.id]);
    expect(dueQueue(lib, T(), { skills: [NO_SKILL] }).map((e) => e.id).sort()).toEqual([none.meta.id, ghost.meta.id].sort());
    expect(dueQueue(lib, T(), { skills: ["learning", NO_SKILL] })).toHaveLength(3);
  });

  test("new cards from his own work come before the AI's: his notes, then his highlights, then the rest (D176)", async () => {
    const { lib, item: a } = await library(0);
    const { item: b } = await addSnippet(lib, { text: "Interleaving beats blocking." });
    await setItemStatus(lib, a.meta.id, "done", "2026-01-01T00:00:00Z");
    await setItemStatus(lib, b.meta.id, "done", "2026-03-01T00:00:00Z"); // the fresher source
    const draft = (item: string, q: string, over: object = {}) => writeNewCard(lib, { kind: "card", item, skills: ["learning"], topics: ["spacing"], content_type: "fact", question: q, answer: "A", rubric: [], ...over });
    const asked = draft(b.meta.id, "A prequestion's card?", { from: "prequestion", prequestion: 1 });
    const marked = draft(a.meta.id, "From his key point?", { annotation: "01M0000000000000000000000A" });
    const wrote = draft(a.meta.id, "From his note?", { from: "notes" });
    const markedFresh = draft(b.meta.id, "From a key point in the fresher source?", { annotation: "01M0000000000000000000000B" });
    const tomorrow = new Date(Date.now() + 864e5);
    expect(dueQueue(lib, tomorrow).map((e) => e.question)).toEqual([wrote, markedFresh, marked, asked].map((c) => c.question));
  });

  test("a source finished this week gets up to half the day's new exercises, ahead of older drafts from his notes (D279)", async () => {
    const { lib, item: old } = await library(0);
    const { item: just } = await addSnippet(lib, { text: "Attention needs word order." });
    const now = new Date();
    await setItemStatus(lib, old.meta.id, "done", new Date(now.getTime() - 40 * 864e5).toISOString());
    await setItemStatus(lib, just.meta.id, "done", now.toISOString());
    const draft = (item: string, q: string, over: object = {}) => writeNewCard(lib, { kind: "card", item, skills: ["learning"], topics: ["spacing"], content_type: "fact", question: q, answer: "A", rubric: [], ...over });
    const backlog = Array.from({ length: 12 }, (_, i) => draft(old.meta.id, `Old note ${i}?`, { from: "notes" }));
    const fresh = Array.from({ length: 8 }, (_, i) => draft(just.meta.id, `Just read ${i}?`, { from: "prequestion", prequestion: i + 1 }));
    const tomorrow = new Date(now.getTime() + 864e5);
    const q = dueQueue(lib, tomorrow).map((e) => e.question);
    // Ten new a day: five from what he just finished, his own older work for the rest. All one topic, so after three
    // from a source the other has a turn (D469).
    const [f, b] = [fresh, backlog].map((cs) => cs.slice(0, 5).map((c) => c.question)) as [string[], string[]];
    expect(q).toEqual([...f.slice(0, 3), b[0]!, f[3]!, f[4]!, ...b.slice(1, 4), b[4]!]);
    // A week on, the source is no longer fresh: his own work comes first again (D176).
    const later = new Date(now.getTime() + 9 * 864e5);
    expect(dueQueue(lib, later).map((e) => e.question).slice(0, 10)).toEqual(backlog.slice(0, 10).map((c) => c.question));
  });

  test("new exercises come three of one topic in a row at most while another has some (F2895)", async () => {
    const { lib, item, cards } = await library(6);
    for (let i = 0; i < 2; i++) writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: ["fibre"], content_type: "fact", question: `F${i}?`, answer: "A", rubric: [] });
    expect(dueQueue(lib, T()).map((e) => e.question)).toEqual(["Q0?", "Q1?", "Q2?", "F0?", "Q3?", "Q4?", "Q5?", "F1?"]);
    // The same at the fifth place, between exercises due: a day of one topic is broken by the other's.
    const day = T();
    for (const c of cards) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: day });
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: ["spacing"], content_type: "fact", question: "N?", answer: "A", rubric: [], from: "notes" });
    expect(dueQueue(lib, new Date(day.getTime() + 60 * 864e5)).map((e) => e.question)[4]).toBe("F0?");
  });

  test("over a backlog the session opens on the likeliest recall of its first ten (D176)", async () => {
    const { lib, cards } = await library(6);
    const day1 = T();
    // Five reviewed long ago, one a week later: on the day all are overdue, that one is the likeliest recall.
    for (const card of cards.slice(0, 5)) await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now: day1 });
    await recordReview(lib, cards[5]!.meta.id, { rating: 3, confidence: 2, now: new Date(day1.getTime() + 7 * 864e5) });
    const later = new Date(day1.getTime() + 60 * 864e5);
    const q = dueQueue(lib, later, { start: true });
    expect(q[0]!.id).toBe(cards[5]!.meta.id);
    expect(q[0]!.retrievability).toBeGreaterThan(q[1]!.retrievability);
    // A fetch mid-session (the quick quiz, the queue re-read when it closes) keeps most urgent first:
    // a second "likely recall" pulled forward would no longer be the card on screen.
    const mid = dueQueue(lib, later);
    expect(mid.at(-1)!.id).toBe(cards[5]!.meta.id);
    expect(q.slice(1).map((e) => e.id)).toEqual(mid.slice(0, -1).map((e) => e.id));
  });

  test("a review keeps the AI's stamp whatever the model is called: one with a space, or none (D176)", async () => {
    const { lib, cards } = await library(2);
    const review = async (card: string, by: string) => {
      const p = Bun.spawn(["bun", join(import.meta.dir, "../../cli/src/ore.ts"), "review", card, "--rating=3", "--confidence=2", "--ai-rating=3", `--ai-by=${by}`, "--json"], { env: { ...process.env, ORE_LIBRARY: lib.root }, stdout: "pipe", stderr: "pipe" });
      if ((await p.exited) !== 0) throw new Error(await new Response(p.stderr).text());
    };
    await review(cards[0]!.meta.id, "claude Sonnet 5 grade@4");
    await review(cards[1]!.meta.id, "codex  grade@4");
    expect(readReviews(lib).map((r) => r.ai)).toEqual([
      { vendor: "claude", model: "Sonnet 5", prompt_version: "grade@4" },
      { vendor: "codex", model: "", prompt_version: "grade@4" },
    ]);
  });

  // Review's Delete on a New card is `ore card retire`; its Undo is `ore card restore --state draft` (D144: answer approves, delete drops).
  test("a retired draft leaves the queue and can't be rated; restored as a draft it is new again, as live it is due", async () => {
    const { lib, cards } = await library(2);
    const ore = async (...args: string[]) => {
      const p = Bun.spawn(["bun", join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], { env: { ...process.env, ORE_LIBRARY: lib.root }, stdout: "pipe", stderr: "pipe" });
      if ((await p.exited) !== 0) throw new Error(await new Response(p.stderr).text());
    };
    const [a, b] = cards.map((c) => c.meta.id);
    const day1 = T();
    await ore("card", "retire", a!);
    expect(dueQueue(lib, day1).map((e) => e.id)).toEqual([b!]);
    await expect(recordReview(lib, a!, { rating: 3, confidence: 2, now: day1 })).rejects.toThrow(/retired/);
    await ore("card", "restore", a!, "--state", "draft");
    expect(dueQueue(lib, day1).map((e) => [e.id, e.due])).toEqual([[a!, null], [b!, null]]);
    // A live card retired and restored keeps its schedule: due again on its FSRS date.
    await recordReview(lib, b!, { rating: 3, confidence: 2, now: day1 });
    const later = new Date(day1.getTime() + 90 * 864e5);
    await ore("card", "retire", b!);
    expect(dueQueue(lib, later).map((e) => e.id)).toEqual([a!]);
    await ore("card", "restore", b!, "--state", "live");
    expect(dueQueue(lib, later).map((e) => [e.id, e.due !== null])).toEqual([[b!, true], [a!, false]]);
    await expect(ore("card", "restore", b!)).rejects.toThrow(/--state/);
  });

  test("--skill keeps only cards of the picked skills", async () => {
    const { lib, item } = await library(2, ["learning"]);
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["habits"], topics: ["cues"], content_type: "fact", question: "Cue?", answer: "A", rubric: [] });
    expect(dueQueue(lib, T(), { skills: ["habits"] }).map((e) => e.skills)).toEqual([["habits"]]);
    expect(dueQueue(lib, T(), { skills: ["learning", "habits"] })).toHaveLength(3);
  });
});

describe("today (D60)", () => {
  test("active time is capped per card; caught up with a review counts as met", async () => {
    const { lib, cards } = await library(2);
    const at = T();
    let t = today(lib, at);
    expect(t).toMatchObject({ due: 2, met: false, caught_up: false, active_ms: 0, goal_ms: 600_000, estimate_ms: 40_000 });
    await startSession(lib, at);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 10 * 60_000, now: at });
    t = today(lib, at);
    expect(t.active_ms).toBe(180_000);
    expect(t.met).toBe(false);
    await recordReview(lib, cards[1]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at });
    t = today(lib, at);
    expect(t).toMatchObject({ caught_up: true, met: true, days_met: 1, new_today: 2 });
    expect(t.week.filter((d) => d.status === "met")).toHaveLength(1);
    expect(await endSession(lib, at, true)).toMatchObject({ reviews: 2, kept: 2, rescued: 0, caught_up: true });
  });

  // F908
  test("Undo in another session removes stale caught-up credit after midnight", async () => {
    const { lib, cards } = await library(2);
    const monday = T();
    monday.setDate(monday.getDate() + (8 - monday.getDay()) % 7);
    monday.setHours(12, 0, 0, 0);
    const at = (seconds: number) => new Date(+monday + seconds * 1000);
    const tomorrow = at(86_400);
    const main = await startSession(lib, at(0));
    const [a, b] = cards.map((c) => c.meta.id);
    const review = await recordReview(lib, a!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(1), session: main.id });
    const quick = await startSession(lib, at(2), { stack: true });
    await recordReview(lib, b!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(3), session: quick.id });
    expect(dueQueue(lib, at(4))).toHaveLength(0);
    expect(await endSession(lib, at(4), "check", quick.id)).toMatchObject({ caught_up: true });
    expect(today(lib, tomorrow)).toMatchObject({ days_met: 1 });

    await undoReview(lib, a!, review.ts, at(5));
    await reopenSession(lib, main.id);
    expect(today(lib, at(6))).toMatchObject({ met: false, due: 1 });
    const later = today(lib, tomorrow);
    expect(later.week[0]).toMatchObject({ date: localDay(monday), active_ms: 30_000, status: "short" });
    expect(later.days_met).toBe(0);

    expect((await endSession(lib, at(6), "check", main.id)).caught_up).toBeUndefined();
    await reopenSession(lib, main.id);
    await recordReview(lib, a!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(7), session: main.id });
    expect(dueQueue(lib, at(8))).toHaveLength(0);
    expect(await endSession(lib, at(8), "check", main.id)).toMatchObject({ caught_up: true });
    expect(today(lib, tomorrow)).toMatchObject({ days_met: 1 });
  });

  test("a rating taken back and given again keeps the caught-up credit; one taken back across midnight revokes it (code review of #605)", async () => {
    const { lib, cards } = await library(2);
    const monday = T();
    monday.setDate(monday.getDate() + (8 - monday.getDay()) % 7);
    monday.setHours(23, 59, 0, 0);
    const at = (seconds: number) => new Date(+monday + seconds * 1000);
    const [a, b] = cards.map((c) => c.meta.id);
    const main = await startSession(lib, at(0));
    const first = await recordReview(lib, a!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(1), session: main.id });
    // The quick quiz ends caught up just after midnight, on Tuesday.
    const quick = await startSession(lib, at(62), { stack: true });
    await recordReview(lib, b!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(63), session: quick.id });
    expect(await endSession(lib, at(64), "check", quick.id)).toMatchObject({ caught_up: true });
    const wednesday = at(86_400 + 120);
    const tuesday = localDay(at(64));
    const credit = () => today(lib, wednesday).week.find((d) => d.date === tuesday)?.status;
    expect(credit()).toBe("met");
    // Monday's rating taken back after Tuesday's receipt: a card is due again, so the receipt no longer holds.
    await undoReview(lib, a!, first.ts, at(65));
    expect(credit()).not.toBe("met");
    // Given again on Tuesday (a redo): nothing is due, as the receipt saw.
    await recordReview(lib, a!, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at(66) });
    expect(credit()).toBe("met");
  });

  test("new cards held back by the daily limit are counted, so caught up doesn't hide them (D65)", async () => {
    const { lib } = await library(5);
    await setReviewSettings(lib, { new_per_day: 2 });
    const t = today(lib, T());
    expect(t).toMatchObject({ due: 2, new_waiting: 3 });
    expect(today(lib, new Date()).new_waiting).toBe(5); // drafted today: all wait for tomorrow
  });

  test("rescued means faded well below the card's own target, so on-time P3 reviews don't count", async () => {
    const { lib, cards } = await library(2, ["habits"]); // P3: aims at 0.80
    const at = T();
    const first = await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: at });
    await recordReview(lib, cards[1]!.meta.id, { rating: 3, confidence: 2, now: at });
    await startSession(lib, new Date(Date.parse(first.due_next)));
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: new Date(Date.parse(first.due_next)) }); // on time
    await recordReview(lib, cards[1]!.meta.id, { rating: 3, confidence: 2, now: new Date(Date.parse(first.due_next) + 60 * 864e5) }); // two months late
    expect(await endSession(lib, new Date(Date.parse(first.due_next) + 61 * 864e5))).toMatchObject({ kept: 2, rescued: 1 });
  });

  test("an exercise missed yesterday and answered today is on time, no rescue (F2894)", async () => {
    const { lib, cards } = await library(1);
    const at = T();
    for (const rating of [1, 1, 2] as const) await recordReview(lib, cards[0]!.meta.id, { rating, confidence: 2, now: at });
    const next = new Date(at.getTime() + 15 * 3600_000);
    await startSession(lib, next);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: next });
    expect(await endSession(lib, next)).toMatchObject({ kept: 1, rescued: 0 });
  });

  test("a source whose doc.md can't be read is named, every time, until it reads again (files-10)", async () => {
    const { lib, item } = await library(1);
    expect(today(lib).unreadable).toEqual([]);
    const good = readFileSync(item.docPath, "utf8");
    writeFileSync(item.docPath, "---\nid: [broken\n---\nText\n");
    for (const _ of [1, 2]) {
      // The index reports a bad file only on the sync that saw it change, so the second call checks it is still named.
      const [bad, ...rest] = today(lib).unreadable;
      expect(rest).toEqual([]);
      expect(bad).toMatchObject({ dir: item.dir });
      expect(bad!.error).not.toBe("");
    }
    writeFileSync(item.docPath, good);
    expect(today(lib).unreadable).toEqual([]);
  });

  test("opening a source whose doc.md can't be read says which file and what to fix", async () => {
    const { lib, item } = await library(1);
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace(/^title: .*$/m, 'title: "Unclosed title'));
    expect(() => findItem(lib, item.meta.id)).toThrow(/doc\.md can’t be read.*between the --- lines/);
  });

  test("away: two or more days with no review, something due, and none yet today (D365)", async () => {
    const { lib, cards } = await library(2);
    const at = T();
    const day = (n: number) => new Date(at.getTime() + n * 86_400_000);
    // Never reviewed is a first day, not a gap.
    expect(today(lib, at).away).toBe(false);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at });
    expect(today(lib, at).away).toBe(false);
    expect(today(lib, day(1)).away).toBe(false);
    // One day missed is not a gap yet.
    expect(today(lib, day(2)).away).toBe(false);
    expect(today(lib, day(3)).away).toBe(true);
    expect(today(lib, day(9)).away).toBe(true);
    // One review that day and the offer is gone: it is made once per gap.
    await recordReview(lib, cards[1]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: day(9) });
    expect(today(lib, day(9)).away).toBe(false);
    // A review dated ahead of today (a clock set wrong, then right) is not one he just made.
    expect(today(lib, day(5)).away).toBe(true);
  });

  test("a day he reviewed but fell short of the goal is short, not open (D362)", async () => {
    const { lib, cards } = await library(2);
    const at = T();
    const of = (t: ReturnType<typeof today>) => t.week.find((d) => d.date === localDay(at))!.status;
    expect(of(today(lib, at))).toBe("open");
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 30_000, now: at });
    expect(of(today(lib, at))).toBe("short");
    expect(today(lib, at)).toMatchObject({ met: false, days_met: 0 });
    // The day after, yesterday still reads short.
    const next = new Date(at.getTime() + 86_400_000);
    const y = today(lib, next).week.find((d) => d.date === localDay(at));
    if (y) expect(y.status).toBe("short");
  });

  test("weekdays only: a weekend day is off", async () => {
    const { lib } = await library(0);
    await setReviewSettings(lib, { weekdays_only: true });
    const sat = new Date("2026-10-24T12:00:00");
    const t = today(lib, sat);
    expect(t.counts).toBe(false);
    expect(t.week.map((d) => d.status).slice(5)).toEqual(["off", "off"]);
  });
});

describe("skill strength (D62)", () => {
  test("levels grow with solid memories", () => {
    expect([0, 4, 5, 19, 20, 45, 80].map(level)).toEqual([0, 0, 1, 1, 2, 3, 4]);
    expect(nextLevelAt(0)).toBe(5);
    expect(nextLevelAt(20)).toBe(45);
  });

  test("a card counts as solid once its stability reaches 21 days", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    let at = new Date("2026-01-01T09:00:00Z");
    for (let i = 0; i < 6; i++) {
      const r = await recordReview(lib, id, { rating: 3, confidence: 2, now: at });
      at = new Date(r.due_next);
    }
    expect(today(lib, at).skills.find((s) => s.skill === "learning")!.solid).toBe(1);
    const growth = skillGrowth(lib, "learning", at, 4);
    expect(growth).toHaveLength(4);
    expect(growth.at(-1)!.solid).toBe(1);
  });
});

describe("strength breakdown and peak level (D63)", () => {
  test("a forgotten memory lowers the count, not the level, and waits to be won back", async () => {
    const { lib, item, cards } = await library(1);
    const prompts = Array.from({ length: 5 }, (_, i) =>
      writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: `Why ${i}?`, answer: "A", rubric: ["a"] }));
    let at = new Date("2026-01-01T09:00:00Z");
    for (const c of prompts) {
      let t = at;
      for (let i = 0; i < 6; i++) t = new Date((await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: t })).due_next);
      if (t > at) at = t;
    }
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: at });
    let s = skillStrength(lib, "learning");
    expect(s).toMatchObject({ solid: 5, growing: 1, new: 0, win_back: 0, peak: 5, level: 1, next_level_at: 20 });
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Later?", answer: "A", rubric: [] });
    expect(skillStrength(lib, "learning").new).toBe(1);
    expect(s.explain).toHaveLength(5);

    await recordReview(lib, prompts[0]!.meta.id, { rating: 1, confidence: 3, now: new Date(at.getTime() + 864e5) });
    s = skillStrength(lib, "learning");
    expect(s).toMatchObject({ solid: 4, win_back: 1, peak: 5, level: 1 });
    expect(s.explain.map((e) => e.id)).not.toContain(prompts[0]!.meta.id);
    expect(today(lib, at).skills.find((k) => k.skill === "learning")).toMatchObject({ solid: 4, level: 1, win_back: 1 });
  });

  test("logs merged from a device that was offline keep the level his reviews earned, and what he missed waits to be won back (F565)", async () => {
    // Each device saved its own review's state; the merged history is what they replay to (D63).
    const { lib, cards } = await library(5);
    const { phone, merge } = offline(lib);
    for (const c of cards) {
      await on("mac", () => recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: new Date("2026-06-01T12:00:00Z") }));
      await on("iphone", () => recordReview(phone, c.meta.id, { rating: 3, confidence: 2, now: new Date("2026-06-12T12:00:00Z") }));
    }
    merge();
    const now = new Date("2026-06-13T12:00:00Z");
    expect(skillStrength(lib, "learning", now)).toMatchObject({ solid: 5, peak: 5, level: 1 });
    expect(skillGrowth(lib, "learning", new Date("2026-06-12T13:00:00Z"), 1)[0]!.solid).toBe(5);
    for (const c of cards) await on("mac", () => recordReview(lib, c.meta.id, { rating: 1, confidence: 2, now }));
    expect(skillStrength(lib, "learning", now)).toMatchObject({ solid: 0, win_back: 5, peak: 5, level: 1 });
    expect(cardHistory(lib, cards[0]!.meta.id, now).gem.kind).toBe("dull");
  });

  test("retiring a solid exercise lowers the count, not the level it earned (Codex sweep 3, numbers)", async () => {
    const { lib, item } = await library(0);
    const prompts = Array.from({ length: 5 }, (_, i) =>
      writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: `Why ${i}?`, answer: "A", rubric: ["a"] }));
    let at = new Date("2026-01-01T09:00:00Z");
    for (const c of prompts) {
      let t = at;
      for (let i = 0; i < 6; i++) t = new Date((await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: t })).due_next);
      if (t > at) at = t;
    }
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 5, peak: 5, level: 1 });
    const c = findCard(lib, prompts[0]!.meta.id);
    writeCardMeta(c, { ...c.meta, state: "retired" });
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 4, peak: 5, level: 1 });
  });

  test("an overdue exercise is one Good from solid when a Good today would make it so (Codex sweep 3, numbers)", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    let at = new Date("2026-01-01T09:00:00Z");
    at = new Date((await recordReview(lib, id, { rating: 3, confidence: 2, now: at })).due_next);
    // One more Good on its due day isn't enough (the test above), but months late it is.
    const late = new Date(at.getTime() + 120 * 864e5);
    expect(skillStrength(lib, "learning", late)).toMatchObject({ solid: 0, ready: 1, ready_today: 1 });
    const r = await recordReview(lib, id, { rating: 3, confidence: 2, now: late });
    expect(r.state_after.stability).toBeGreaterThanOrEqual(SOLID_DAYS);
  });

  test("ready: growing cards one Good review from solid; ready_today: those due by tonight; cut: cards that became solid this session (D90)", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    let at = new Date("2026-01-01T09:00:00Z");
    at = new Date((await recordReview(lib, id, { rating: 3, confidence: 2, now: at })).due_next);
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 0, growing: 1, ready: 0 }); // one more Good on its due day isn't enough yet
    at = new Date((await recordReview(lib, id, { rating: 3, confidence: 2, now: at })).due_next);
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 0, growing: 1, ready: 1, ready_today: 1 });
    expect(skillStrength(lib, "learning", new Date(at.getTime() - 3 * 864e5))).toMatchObject({ ready: 1, ready_today: 0 }); // due in three days
    await startSession(lib, at);
    await recordReview(lib, id, { rating: 3, confidence: 2, now: at });
    expect(skillStrength(lib, "learning")).toMatchObject({ solid: 1, growing: 0, ready: 0 });
    expect((await endSession(lib, at)).cut).toBeUndefined();
  });

  test("gem grades and depth (D197): a won-back gem is mended, one passed on a new case is polished, and a session says how much longer its memories now last", async () => {
    const { lib, item, cards } = await library(1);
    const id = cards[0]!.meta.id;
    const other = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why?", answer: "A", rubric: ["a"] }).meta.id;
    const solidify = async (card: string, from: Date) => {
      let t = from;
      for (let i = 0; i < 8 && (skillStrengthOf(card)) < SOLID_DAYS; i++) t = new Date((await recordReview(lib, card, { rating: 3, confidence: 2, now: t })).due_next);
      return t;
    };
    const skillStrengthOf = (card: string) => readReviews(lib).findLast((r) => r.card === card)?.state_after.stability ?? 0;
    let at = await solidify(id, new Date("2026-01-01T09:00:00Z"));
    at = new Date(Math.max(at.getTime(), (await solidify(other, new Date("2026-01-01T09:00:00Z"))).getTime()));
    let s = skillStrength(lib, "learning", at);
    expect(s).toMatchObject({ solid: 2, mended: 0, polished: 0 });
    expect(s.depth).toBe(Math.round(skillStrengthOf(id) + skillStrengthOf(other)));

    // Missed: it cracks. Won back in a later session: the gem is cut again, mended this time.
    await recordReview(lib, id, { rating: 1, confidence: 3, now: at });
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 1, win_back: 1, mended: 0 });
    await startSession(lib, at);
    const before = skillStrengthOf(id);
    at = await solidify(id, new Date(at.getTime() + 864e5));
    const end = await endSession(lib, at);
    expect(end.cut).toBeUndefined();
    expect(end.grades).toBeUndefined();
    expect(end.depth_days).toBe(Math.round(Math.min(DEPTH_CAP_DAYS, skillStrengthOf(id) - before)));
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 2, win_back: 0, mended: 1, polished: 0 });

    // Passed on a new case (a remix, D66): polished, once; a polished gem is counted there, not as mended.
    const v = { id: "V1", rev: 1, card: other, type: "new-case" as const, setting: "a kitchen", question: "A new case?", answer: "A", rubric: ["a"], maps: [0], status: "ready" as const, created: at.toISOString(), ai: { vendor: "claude", model: "m", prompt_version: "variant@1" } };
    appendJsonl(paths.variants(lib, other), v);
    await startSession(lib, at);
    await recordReview(lib, other, { rating: 3, confidence: 2, now: at, variant: v.id });
    expect((await endSession(lib, at)).applied).toBe(1);
    expect(skillStrength(lib, "learning", at)).toMatchObject({ solid: 2, mended: 1, polished: 1 });
    await startSession(lib, at);
    await recordReview(lib, other, { rating: 3, confidence: 2, now: new Date(at.getTime() + 60e3), variant: v.id });
    expect((await endSession(lib, at)).polished ?? []).toEqual([]);
    // A session of misses lost ground: nothing to say.
    await startSession(lib, at);
    await recordReview(lib, other, { rating: 1, confidence: 2, now: new Date(at.getTime() + 120e3) });
    expect((await endSession(lib, at)).depth_days).toBeUndefined();
    // Won back after its remix pass: one gem, cut and polished at once, never two; a miss on another
    // exercise in the same session takes nothing off what the passes added.
    for (let i = 3; skillStrengthOf(other) >= SOLID_DAYS; i++) await recordReview(lib, other, { rating: 1, confidence: 2, now: new Date(at.getTime() + i * 60e3) });
    await startSession(lib, new Date(at.getTime() + 864e5));
    const low = skillStrengthOf(other);
    at = await solidify(other, new Date(at.getTime() + 864e5));
    await recordReview(lib, id, { rating: 1, confidence: 2, now: at });
    const back = await endSession(lib, at);
    expect(back).toMatchObject({ explained: 0, applied: 0 });
    expect(back.polished).toBeUndefined();
    expect(back.depth_days).toBe(Math.round(Math.min(DEPTH_CAP_DAYS, skillStrengthOf(other) - low)));
  });

  test("depth is capped per exercise and says what came after the goal (D246)", async () => {
    const { lib, cards } = await library(3);
    const [a, b, c] = cards.map((x) => x.meta.id) as [string, string, string];
    const stab = (card: string) => readReviews(lib).findLast((r) => r.card === card)!.state_after.stability;
    // An old, strong exercise: one Easy on it adds months.
    let t = new Date("2026-01-01T09:00:00Z");
    for (let i = 0; i < 6; i++) t = new Date((await recordReview(lib, a, { rating: 4, confidence: 2, now: t })).due_next);
    const was = stab(a);
    await startSession(lib, t);
    await recordReview(lib, a, { rating: 4, confidence: 2, now: t, elapsed_ms: 5 * 60_000 });
    expect(stab(a) - was).toBeGreaterThan(DEPTH_CAP_DAYS);
    // Two more after 3 minutes of active time (one exercise's cap); the goal is 3 minutes here, so both are extra.
    writeFileSync(paths.skills(lib), readFileSync(paths.skills(lib), "utf8") + "\nreview:\n  goal_minutes: 3\n");
    await recordReview(lib, b, { rating: 3, confidence: 2, now: new Date(t.getTime() + 60e3), elapsed_ms: 20_000 });
    await recordReview(lib, c, { rating: 1, confidence: 2, now: new Date(t.getTime() + 120e3), elapsed_ms: 20_000 });
    const end = await endSession(lib, new Date(t.getTime() + 180e3));
    const extra = Math.round(Math.min(DEPTH_CAP_DAYS, stab(b)));
    expect(end.depth_days).toBe(Math.round(DEPTH_CAP_DAYS + Math.min(DEPTH_CAP_DAYS, stab(b))));
    expect(end.depth_extra_days).toBe(extra);
  });

  test("a session past midnight counts what came after the new day's goal as extra (F585)", async () => {
    const { lib, cards } = await library(3);
    const [a, b, c] = cards.map((x) => x.meta.id) as [string, string, string];
    await setReviewSettings(lib, { goal_minutes: 1 });
    // Local times: one minute before midnight, then two answers on the new day; the second meets its goal.
    await startSession(lib, new Date(2026, 5, 1, 23, 58));
    await recordReview(lib, a, { rating: 4, confidence: 2, now: new Date(2026, 5, 1, 23, 59), elapsed_ms: 60_000 });
    await recordReview(lib, b, { rating: 4, confidence: 2, now: new Date(2026, 5, 2, 0, 1), elapsed_ms: 60_000 });
    const third = await recordReview(lib, c, { rating: 4, confidence: 2, now: new Date(2026, 5, 2, 0, 2), elapsed_ms: 60_000 });
    const end = await endSession(lib, new Date(2026, 5, 2, 0, 3));
    expect(end.depth_extra_days).toBe(Math.round(Math.min(DEPTH_CAP_DAYS, third.state_after.stability)));
  });

  test("a session's end names every skill its exercises are filed under, not only each one's first (F1273)", async () => {
    const { lib, cards } = await library(2, ["writing", "teaching"]);
    const t = new Date("2026-01-01T09:00:00Z");
    await startSession(lib, t);
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: t });
    const end = await endSession(lib, new Date(t.getTime() + 60e3));
    expect(end.kept_skills).toEqual([{ skill: "writing", n: 1 }]);
    expect(end.other_skills).toEqual(["teaching"]);
    // A miss moves no level: its skills aren't named.
    await startSession(lib, new Date(t.getTime() + 864e5));
    await recordReview(lib, cards[1]!.meta.id, { rating: 1, confidence: 2, now: new Date(t.getTime() + 864e5) });
    expect((await endSession(lib, new Date(t.getTime() + 864e5 + 60e3))).other_skills).toBeUndefined();
    // One skill each: nothing more to name.
    const one = await library(1);
    await startSession(one.lib, t);
    await recordReview(one.lib, one.cards[0]!.meta.id, { rating: 3, confidence: 2, now: t });
    expect((await endSession(one.lib, new Date(t.getTime() + 60e3))).other_skills).toBeUndefined();
  });

  test("a session's end says how many memories each skill kept, most first", async () => {
    const { lib, cards } = await library(3);
    const [a, b, c] = cards.map((x) => x.meta.id) as [string, string, string];
    const t = new Date("2026-01-01T09:00:00Z");
    await startSession(lib, t);
    await recordReview(lib, a, { rating: 3, confidence: 2, now: t });
    await recordReview(lib, b, { rating: 3, confidence: 2, now: new Date(t.getTime() + 60e3) });
    await recordReview(lib, c, { rating: 1, confidence: 2, now: new Date(t.getTime() + 120e3) });
    const end = await endSession(lib, new Date(t.getTime() + 180e3));
    const want = new Map<string, number>();
    for (const x of cards.slice(0, 2)) want.set(x.meta.skills[0] ?? "", (want.get(x.meta.skills[0] ?? "") ?? 0) + 1);
    expect(end.kept).toBe(2);
    expect(end.kept_skills).toEqual([...want].map(([skill, n]) => ({ skill, n })).sort((x, y) => y.n - x.n));
    // A session of misses has none.
    await startSession(lib, new Date(t.getTime() + 864e5));
    await recordReview(lib, c, { rating: 1, confidence: 2, now: new Date(t.getTime() + 864e5) });
    expect((await endSession(lib, new Date(t.getTime() + 864e5 + 60e3))).kept_skills).toBeUndefined();
  });

  test("then and now: an explanation from six months ago and today comes with both answers, once in four weeks (D248)", async () => {
    const { lib, cards } = await library(3);
    for (const c of cards) writeCardMeta(c, { ...c.meta, kind: "prompt" });
    const [a, b, c] = cards.map((x) => x.meta.id) as [string, string, string];
    const day = (n: number) => new Date(Date.parse("2026-01-01T09:00:00Z") + n * 864e5);
    // Day 0: a explained it, b guessed, c missed in his head (nothing typed).
    await recordReview(lib, a, { rating: 3, confidence: 2, answer: "Retrieval helps memory", now: day(0) });
    await recordReview(lib, b, { rating: 3, confidence: 1, answer: "a guess", now: day(1) });
    await recordReview(lib, c, { rating: 1, confidence: 2, now: day(0) });
    // Ten days on is too soon to call it then.
    await startSession(lib, day(10));
    await recordReview(lib, a, { rating: 3, confidence: 2, answer: "soon", now: day(10) });
    expect((await endSession(lib, day(10))).then_now).toBeUndefined();
    // Six months on he passes all three, typing two: the longest interval is shown.
    await startSession(lib, day(180));
    await recordReview(lib, c, { rating: 3, confidence: 2, answer: "typed now", now: day(180) });
    await recordReview(lib, b, { rating: 3, confidence: 2, answer: "b now", now: day(180) });
    await recordReview(lib, a, { rating: 3, confidence: 3, answer: " Testing strengthens the memory itself ", now: day(180) });
    const end = await endSession(lib, day(180));
    expect(end.then_now).toEqual({ card: a, question: cards[0]!.question, then_ts: expect.any(String), then: "Retrieval helps memory", now: "Testing strengthens the memory itself" });
    // The next day's session has b to show, but one was shown this month.
    await startSession(lib, day(181));
    await recordReview(lib, b, { rating: 3, confidence: 2, answer: "b again", now: day(181) });
    expect((await endSession(lib, day(181))).then_now).toBeUndefined();
    // Four weeks after that it may show again.
    await startSession(lib, day(209));
    await recordReview(lib, b, { rating: 3, confidence: 2, answer: "b for good", now: day(209) });
    expect((await endSession(lib, day(209))).then_now?.then).toBe("a guess");
  });

  test("the hook is his why, one line, set in skills.yaml", async () => {
    const { lib } = await library(0);
    expect((await setSkillLook(lib, "learning", { hook: "  So I can   build study tools  " })).hook).toBe("So I can build study tools");
    expect(loadSkills(lib).skills.find((k) => k.id === "learning")!.hook).toBe("So I can build study tools");
    await expect(setSkillLook(lib, "learning", { hook: "x".repeat(141) })).rejects.toThrow();
    expect((await setSkillLook(lib, "learning", { hook: "" })).hook).toBeUndefined();
  });

  test("the goal is one line he could show, set in skills.yaml (D101)", async () => {
    const { lib } = await library(0);
    expect((await setSkillLook(lib, "learning", { goal: " Explain spacing  to a new teacher " })).goal).toBe("Explain spacing to a new teacher");
    expect(loadSkills(lib).skills.find((k) => k.id === "learning")!.goal).toBe("Explain spacing to a new teacher");
    await expect(setSkillLook(lib, "learning", { goal: "x".repeat(141) })).rejects.toThrow();
    expect((await setSkillLook(lib, "learning", { goal: "" })).goal).toBeUndefined();
  });
});

describe("editing a card in review (D59)", () => {
  test("question and answer change, rubric and meta stay", async () => {
    const { lib, item } = await library(0);
    const c = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why space?", answer: "Forgetting.", rubric: ["names forgetting", "names retrieval"] });
    const e = writeCardContent(findCard(lib, c.meta.id), { answer: "Some forgetting makes retrieval effortful." });
    expect(e).toMatchObject({ question: "Why space?", answer: "Some forgetting makes retrieval effortful.", rubric: ["names forgetting", "names retrieval"] });
    expect(e.meta).toEqual(c.meta);
  });
});

describe("what the review log can say about the grader and in-head answers (science pass rec 5)", () => {
  const r = (over: Partial<Review>) => ({ ts: new Date().toISOString(), card: "C", confidence: 2, rating: 3, state_before: { reps: 3 }, ...over }) as unknown as Review;
  test("how often his rating is the AI's suggestion, and how far apart they fall", () => {
    const rs = [r({ ai_rating: 3 }), r({ ai_rating: 3 }), r({ ai_rating: 2 }), r({ ai_rating: 4, rating: 2 }), r({}), r({ ai_rating: 1, in_head: true })];
    expect(raterStats(rs).ai_agreement).toEqual({ n: 4, same: 2, share: 0.5, his_higher: 1, his_lower: 1 });
    expect(raterStats([]).ai_agreement.share).toBeNull();
  });
  test("pass rates of typed and in-head answers, on cards old enough for either", () => {
    const rs = [
      r({ answer: "typed", rating: 3 }), r({ answer: "typed", rating: 1 }),
      r({ in_head: true, rating: 4 }), r({ in_head: true, rating: 3 }), r({ in_head: true, rating: 2 }),
      r({ answer: "a new card", state_before: { reps: 1 } as Review["state_before"] }), // not yet allowed in his head (D68)
      r({ rating: 3 }), // a Fact card: nothing typed
    ];
    expect(raterStats(rs).explain).toEqual({ typed: { reviews: 2, pass_rate: 0.5 }, in_head: { reviews: 3, pass_rate: 2 / 3 } });
  });
});

test("a review keeps who suggested its AI rating: vendor, model and prompt version", async () => {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing reviews over days beats one long session." });
  const card = await writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept", question: "Why space reviews?", answer: "Forgetting between them makes each recall count.", rubric: ["forgetting", "recall"] });
  const ai = { vendor: "claude", model: "sonnet", prompt_version: "grade@3" };
  await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, answer: "so I forget a bit", ai_rating: 3, ai });
  await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, ai }); // no AI rating: nothing to stamp
  expect(readReviews(lib).map((r) => r.ai)).toEqual([ai, undefined]);
});

test("today counts the exercises he has, so a first day says how to get one, not that he is caught up (Codex sweep 4)", async () => {
  const empty = await tempLibrary();
  expect(today(empty).exercises).toBe(0);
  const { lib, cards } = await library(2);
  expect(today(lib).exercises).toBe(2);
  writeCardMeta(cards[0]!, { ...cards[0]!.meta, state: "retired" });
  expect(today(lib).exercises).toBe(1);
});

describe("two devices' reviews of one exercise, merged (Codex deep scan 3)", () => {
  test("an Undo takes back only this device's rating when another device rated the exercise in the same millisecond (F595)", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    const { phone, merge } = offline(lib);
    const t = new Date(2026, 5, 1, 12);
    let mine = "";
    await on("mac", async () => {
      mine = (await recordReview(lib, id, { rating: 1, confidence: 1, now: t })).ts;
    });
    await on("iphone", () => recordReview(phone, id, { rating: 4, confidence: 3, now: t }));
    merge();
    expect(readReviews(lib).map((r) => r.rating).sort()).toEqual([1, 4]);
    await on("mac", () => undoReview(lib, id, mine, new Date(2026, 5, 1, 13)));
    expect(readReviews(lib).map((r) => r.rating)).toEqual([4]);
  });

  test("stats replay the merged history, so an offline answer given before the exercise was due is not a retention test (F602)", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    const { phone, merge } = offline(lib);
    await on("mac", () => recordReview(lib, id, { rating: 3, confidence: 2, now: new Date(2026, 5, 1, 12) }));
    // The phone hasn't seen the Mac's Good, so its review looks like a first one, due that day.
    await on("iphone", () => recordReview(phone, id, { rating: 4, confidence: 3, now: new Date(2026, 5, 2, 12) }));
    merge();
    const second = readReviews(lib)[1]!;
    expect(new Date(second.state_before.due).getDate()).toBe(2); // the phone's saved "before": due June 2
    expect(libraryStats(lib).total.retention_n).toBe(0); // merged: due June 3, so June 2 was early
  });
});

test("Then and now only pairs answers to the same question, including remixes", async () => {
  for (const same of [false, true]) {
    const { lib, cards } = await library(1);
    const card = cards[0]!.meta.id;
    const now = new Date();
    writeCardMeta(cards[0]!, { ...cards[0]!.meta, kind: "prompt" });
    const old = new Date(+now - 190 * 864e5);
    const v = { id: "V1", rev: 1, card, type: "new-case", setting: "a team", question: "When will the team practice?", answer: "Monday", rubric: ["days"], maps: [0], status: "ready", created: old.toISOString(), ai: { vendor: "claude", model: "fixture", prompt_version: "variant@1" } };
    appendJsonl(paths.variants(lib, card), v);
    await recordReview(lib, card, { rating: 1, confidence: 1, answer: "I forget", now: old, variant: same ? v.id : undefined });
    await startSession(lib, now);
    await recordReview(lib, card, { rating: 3, confidence: 2, answer: "Monday", now, variant: v.id });
    const pair = (await endSession(lib, now)).then_now;
    if (same) expect(pair?.question).toBe(v.question);
    else expect(pair).toBeUndefined();
  }
});

test("Then and now never puts earlier words under a rewritten question", async () => {
  const { lib, cards } = await library(1);
  const card = cards[0]!.meta.id;
  const now = new Date();
  await recordReview(lib, card, { rating: 1, confidence: 1, answer: "A guess", now: new Date(+now - 190 * 864e5) });
  writeCardContent(findCard(lib, card), { question: "What changed in the second example?" });
  await startSession(lib, now);
  await recordReview(lib, card, { rating: 3, confidence: 2, answer: "The scope", now });
  expect((await endSession(lib, now)).then_now).toBeUndefined();
});

// F1742
test("Home checks each indexed exercise once and still sees a file removed between launches", async () => {
  const { lib, cards } = await library(3);
  expect(today(lib).exercises).toBe(3);
  const pathsSeen = cards.map((c) => paths.card(lib, c.meta.id));
  const read = () => readProbe(lib, `
    const { today } = await import(core + "today.ts");
    active = true;
    const result = today(lib);
  `);
  const before = read();
  expect(before.result.exercises).toBe(3);
  expect(before.checks.filter((p) => pathsSeen.includes(p)).sort()).toEqual(pathsSeen.sort());
  renameSync(pathsSeen[0]!, pathsSeen[0]! + ".removed");
  expect(read().result.exercises).toBe(2);
});

// F1716
test("one skill command reads its exercises once for stats, strength and growth, and the next sees a new rating", async () => {
  const { lib, cards: [c] } = await library(2);
  const read = () => readProbe(lib, `
    const { setSystemTime } = await import("bun:test");
    setSystemTime(new Date("2026-06-01T12:00:00Z"));
    const { skillStrength, skillGrowth } = await import(core + "today.ts");
    const { LibraryIndex } = await import(core + "db.ts");
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const cards = LibraryIndex.prototype.cards;
    let lookups = 0;
    LibraryIndex.prototype.cards = function() { lookups++; return cards.call(this); };
    const { data } = await studyCommands.stats.run([], { skill: "learning" });
    const result = { lookups, skill: data[0], growth: skillGrowth(lib, "learning"), strength: skillStrength(lib, "learning") };
  `).result;
  const before = read();
  expect(before.skill).toMatchObject({ reviews: 0, strength: { new: 2 } });
  expect(before.lookups).toBe(1);
  await recordReview(lib, c!.meta.id, { rating: 3, confidence: 2, now: new Date("2026-05-31T12:00:00Z") });
  const after = read();
  expect(after.skill.reviews).toBe(1);
  expect(after.skill.shown.history).toEqual([]);
  expect(after.skill.strength).toEqual(after.strength);
  expect(after.skill.strength.new).toBe(1);
  expect(after.lookups).toBe(1);
});


test("a fortnight return stays quiet through ratings until the receipt ends it", async () => {
  const { lib, cards } = await library(7);
  const old = new Date("2026-01-01T12:00:00Z");
  const now = new Date(+old + 14 * 864e5);
  for (const c of cards.slice(0, 6)) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: old });
  expect(today(lib, new Date(+now - 1)).returning).toBe(false);
  expect(today(lib, now).returning).toBe(true);
  const start = await startSession(lib, now);
  for (const [i, c] of cards.entries()) await recordReview(lib, c.meta.id, { rating: i < 3 ? 3 : 1, confidence: 2, now: new Date(+now + i * 1000) });
  // A retry must not turn the first miss into a recall.
  await recordReview(lib, cards[3]!.meta.id, { rating: 3, confidence: 2, now: new Date(+now + 8000) });
  expect(today(lib, new Date(+now + 9000)).returning).toBe(true);
  const end = await endSession(lib, new Date(+now + 10000));
  expect(end.return_recall).toEqual({ recalled: 3, answered: 6 });
  expect(today(lib, new Date(+now + 11000)).returning).toBe(false);
  await reopenSession(lib, start.id);
  expect(today(lib, new Date(+now + 12000)).returning).toBe(true);
});

test("a highlight log that can't be read leaves Home up", async () => {
  const { lib } = await library(1);
  const item = listItems(lib)[0]!;
  const log = join(item.dir, "annotations.jsonl");
  writeFileSync(log, '{"marks":["apply"]}\n');
  chmodSync(log, 0o000);
  try { expect(today(lib).skills.length).toBeGreaterThan(0); } finally { chmodSync(log, 0o644); }
});

test("what follows the easy opening after a break is still paced: at most two likely misses in a row while recalls last", () => {
  const now = new Date("2026-02-01T12:00:00Z");
  const card = (id: string, stability: number, item = "I") => ({ id, kind: "card", state: "live", content_type: "fact", item, skills: ["ai"], topics: [id], question: id, retention: 0.9,
    fsrs: { ...emptyState(now), due: "2026-01-10T00:00:00.000Z", stability, difficulty: 5, reps: 3, state: 2, last_review: "2026-01-01T12:00:00.000Z" } });
  const due = [...Array.from({ length: 14 }, (_, i) => card(`good${i}`, 60 + i, i % 2 ? "high" : "I")), ...Array.from({ length: 24 }, (_, i) => card(`hard${i}`, 0.3))];
  const selected = { skills: [], items: new Map([["high", { priority: "P1" }], ["I", { priority: "P3" }]]), due, retries: [], drafts: [], ownToday: new Map(), now, returning: true } as unknown as Parameters<typeof orderedDue>[0];
  const ids = orderedDue(selected, [], { start: true }, undefined).map((e) => e.id);
  expect(new Set(ids).size).toBe(38);
  expect(ids.slice(0, 8).every((id) => id.startsWith("good"))).toBe(true);
  expect(ids.slice(8, 26).map((id) => id[0]).join("")).toBe("hhg".repeat(6));
});

test("Home and Review exclude archived-only drafts from tomorrow's count until unarchived", async () => {
  const { lib, item } = await library(1);
  await archiveSkill(lib, "learning", true);
  const now = T();
  expect(today(lib, now)).toMatchObject({ exercises: 1, due: 0, new_waiting: 0 });
  const explicit = reviewOpening(lib, now, { item: item.meta.id, newLimit: false });
  expect(explicit.queue).toHaveLength(1);
  expect(explicit.today?.new_waiting).toBe(0);
  for (const skills of [[], ["learning", "teaching"]]) {
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics: [], content_type: "fact", question: `Q ${skills.length}?`, answer: "A", rubric: [] });
  }
  await setReviewSettings(lib, { new_per_day: 0 });
  expect(today(lib, now)).toMatchObject({ exercises: 3, due: 0, new_waiting: 2 });
  await setReviewSettings(lib, { new_per_day: 1 });
  expect(today(lib, now)).toMatchObject({ due: 1, new_waiting: 1 });
  await archiveSkill(lib, "learning", false);
  expect(today(lib, now)).toMatchObject({ due: 1, new_waiting: 2 });
});
