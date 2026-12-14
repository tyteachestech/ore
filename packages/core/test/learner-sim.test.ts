import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { writeNewCard } from "../src/cards.ts";
import { openIndex } from "../src/db.ts";
import { localDay } from "../src/ids.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { RELEARN_GAP } from "../src/queue.ts";
import { readReviews } from "../src/reviews.ts";
import { replay } from "../src/scheduler.ts";
import { setReviewSettings } from "../src/skills.ts";
import { dueQueue, recordReview } from "../src/study.ts";
import { today } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";

// A learner over ten weeks (the 2026-12-13 audit of scheduling): one session on most days at an hour that
// wanders, some days missed, recall by each exercise's own chance. After every rating and every day the rules the
// schedule and the daily session promise are checked, in zones on both sides of UTC, so a rule that only breaks on
// some day of some habit is found without anyone writing that day down. It found F-new-utc-days.

const was = process.env.TZ;
afterEach(() => {
  setSystemTime();
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

const DAYS = 70;
const CARDS = 90;
const NEW_PER_DAY = 6;
/** The day a moment falls on, numbered, on the clock as it stood at `now`: both ends of a gap are read on the clock
 *  of the review being made, so across a clock change an hour before midnight belongs to the day after. */
const dayNumber = (d: Date, now: Date) => Math.floor((d.getTime() - now.getTimezoneOffset() * 60_000) / 864e5);

/** Habits: the hours a session may start in. The afternoon and evening ones straddle UTC's midnight in America. */
describe.each([
  ["America/Los_Angeles", 14, 4, 1],
  ["America/New_York", 17, 5, 2],
  ["Pacific/Kiritimati", 6, 16, 3],
  ["Europe/London", 7, 14, 4],
])("a learner in %s", (tz, from, span, seed0) => {
  test("ten weeks of sessions keep every rule of the schedule and the daily session", async () => {
    process.env.TZ = tz;
    let seed = seed0;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const start = new Date("2026-02-02T08:00:00"); // the clocks change in March in three of the zones
    setSystemTime(new Date(start.getTime() - 2 * 864e5));
    const lib = await tempLibrary();
    await setReviewSettings(lib, { new_per_day: NEW_PER_DAY });
    const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
    for (let i = 0; i < CARDS; i++) writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [`t${i % 7}`], content_type: "fact", question: `Q${i}?`, answer: "A", rubric: [] });

    let level = 0, peak = 0, retries = 0, mixed = 0;
    for (let d = 0; d < DAYS; d++) {
      if (rnd() < 0.15) continue; // a missed day
      let now = new Date(start);
      now.setDate(now.getDate() + d);
      const hour = from + rnd() * span;
      now.setHours(Math.floor(hour), Math.floor((hour % 1) * 60), 0, 0);
      setSystemTime(now);
      const day = localDay(now);

      let queue = dueQueue(lib, now, { start: true });
      // The session mix (D144): while due exercises last, every fifth place is a new one and no other is.
      // Today's owed retries sit near the front (placeRetries) and are set aside here.
      const kinds = queue.map((e) => (e.relearn ? "r" : e.due ? "d" : "n"));
      const lastDue = kinds.lastIndexOf("d");
      const body = kinds.slice(0, lastDue + 1).filter((k) => k !== "r");
      const mix = kinds.filter((k) => k !== "r");
      body.forEach((k, i) => {
        if (i % 5 !== 4) expect(k).toBe("d");
        // A fifth place holds a due one only once the day's new ones have run out.
        else if (k === "d") expect(mix.slice(i)).not.toContain("n");
      });
      if (body.includes("n")) mixed++;
      expect(kinds.filter((k) => k === "n").length).toBeLessThanOrEqual(NEW_PER_DAY);

      const asked = new Map<string, number[]>();
      const budget = 15 + Math.floor(rnd() * 25);
      for (let n = 0; queue.length && n < budget; n++) {
        const e = queue[0]!;
        // Only what is due, new or owed a retry is asked.
        expect(e.relearn || !e.due || new Date(e.due) <= now).toBe(true);
        const recall = e.due ? e.retrievability : 0.7;
        const rating = rnd() < recall ? (rnd() < 0.1 ? 4 : rnd() < 0.15 ? 2 : 3) : 1;
        now = new Date(now.getTime() + 20_000 + Math.floor(rnd() * 600_000)); // up to ten minutes on one: a session can cross a midnight
        setSystemTime(now);
        const r = await recordReview(lib, e.id, { rating: rating as 1 | 2 | 3 | 4, confidence: 2, elapsed_ms: 15_000, now });
        const before = readReviews(lib).findLast((x) => x.card === e.id)!.state_before;
        // The next review is a day away or more, and never in the past: no minute steps (SPEC §3).
        expect(Date.parse(r.due_next) - now.getTime()).toBeGreaterThanOrEqual(864e5);
        // Days are counted on his clock (D-new-local-days): a retry the same day is none.
        expect(r.state_after.elapsed_days).toBe(before.last_review ? dayNumber(now, now) - dayNumber(new Date(before.last_review), now) : 0);
        // A miss never adds memory and a Good or Easy never takes any, whatever the hour.
        if (before.reps && rating === 1) expect(r.state_after.stability).toBeLessThanOrEqual(before.stability);
        if (before.reps && rating >= 3) expect(r.state_after.stability).toBeGreaterThanOrEqual(before.stability);
        asked.set(e.id, [...(asked.get(e.id) ?? []), rating]);
        // A miss comes back once, three later (D59); a second miss waits for its date.
        const rest = queue.slice(1);
        queue = rating === 1 && !e.relearn ? [...rest.slice(0, RELEARN_GAP), { ...e, relearn: true }, ...rest.slice(RELEARN_GAP)] : rest;
      }
      for (const ratings of asked.values()) {
        expect(ratings.length).toBeLessThanOrEqual(2);
        if (ratings.length === 2) expect(ratings[0]).toBe(1);
      }

      // He left: a miss with no retry yet is owed, and the next session today has it within the first four.
      const owed = [...asked].filter(([, ratings]) => ratings.length === 1 && ratings[0] === 1).map(([id]) => id);
      const again = dueQueue(lib, now, { start: true });
      if (localDay(now) === day) {
        expect(again.filter((e) => e.relearn).map((e) => e.id).sort()).toEqual(owed.sort());
        // Each sits after at most three others since its miss, however many are owed.
        if (owed.length) expect(again.findIndex((e) => e.relearn)).toBeLessThanOrEqual(RELEARN_GAP);
        retries += owed.length;
      }

      const t = today(lib, now);
      if (localDay(now) === day) expect(t.new_today).toBeLessThanOrEqual(NEW_PER_DAY);
      // A level, once earned, never drops (D63).
      const skill = t.skills.find((s) => s.skill === "learning")!;
      expect(skill.level).toBeGreaterThanOrEqual(level);
      expect(skill.peak).toBeGreaterThanOrEqual(Math.max(peak, skill.solid));
      level = skill.level;
      peak = skill.peak;
    }

    // The files are the truth (SPEC §3): the index, a replay of the log and the state each review saved agree.
    const index = openIndex(lib);
    const rows = index.cards();
    index.close();
    const all = readReviews(lib);
    for (const c of rows) {
      const own = all.filter((r) => r.card === c.id);
      expect(replay(own, c.retention)).toEqual(c.fsrs);
      if (own.length) expect(own.at(-1)!.state_after).toEqual(c.fsrs!);
    }
    // The run did reach what it checks.
    expect(all.length).toBeGreaterThan(400);
    expect(level).toBeGreaterThan(1);
    expect(retries).toBeGreaterThan(0);
    expect(mixed).toBeGreaterThan(3);
  }, 60_000);
});
