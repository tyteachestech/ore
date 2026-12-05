import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { localDay } from "../src/ids.ts";
import { firstEndThisWeek, endSession, startSession } from "../src/sessions.ts";
import { setReviewSettings } from "../src/skills.ts";
import { dueQueue, recordReview } from "../src/study.ts";
import { skillGrowth, skillStrength, today } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";

// Ore's day is the day on his clock, wherever he is (D60). CI runs in UTC, where the local day and the UTC day are
// the same, so a date read as UTC passed every test and failed him after 4 PM in California, or around midnight
// (F172, F184, F365, F373, F585, F597, F908, and the CI flakes F398, F619, F802). These tests set the zone and the
// clock themselves, on both sides of midnight and across the DST changes, so they say the same thing at any hour.
// The CI job `test-tz` runs the whole suite again in a zone far from UTC.

/** Zones where the local day and the UTC day differ for most of the day, one with a half hour and one with DST. */
const ZONES = ["America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata", "Pacific/Chatham", "Europe/London"];

const was = process.env.TZ;
afterEach(() => {
  setSystemTime();
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

/** `when` ("2026-03-08T23:59") on the clock in `tz`, which becomes the process's zone. */
function at(tz: string, when: string): Date {
  process.env.TZ = tz;
  const d = new Date(when.length === 16 ? `${when}:00` : when);
  expect(d.getHours()).toBe(Number(when.slice(11, 13))); // a wall time the zone skips would move
  return d;
}

const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const MIN = 60_000;

async function library(n: number) {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
  const cards = Array.from({ length: n }, (_, i) =>
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: ["spacing"], content_type: "fact", question: `Q${i}?`, answer: "A", rubric: [] }));
  return { lib, item, cards };
}

describe.each(ZONES)("midnight in %s", (tz) => {
  test("the day turns at his midnight, not UTC's", () => {
    expect(localDay(at(tz, "2026-11-16T23:59:59"))).toBe("2026-11-16");
    expect(localDay(at(tz, "2026-11-17T00:00:00"))).toBe("2026-11-17");
    expect(localDay(at(tz, "2026-12-31T23:59:59"))).toBe("2026-12-31");
    expect(localDay(at(tz, "2027-01-01T00:00:00"))).toBe("2027-01-01");
  });

  test("Home's minutes: a review at 23:59 is yesterday's at 00:01, and the week shows it on its own day", async () => {
    const { lib, cards } = await library(3);
    const night = at(tz, "2026-11-18T23:59"); // a Wednesday
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, elapsed_ms: 2 * MIN, now: plus(night, -5 * MIN) });
    expect(today(lib, night).active_ms).toBe(2 * MIN);
    const morning = plus(night, 2 * MIN);
    const t = today(lib, morning);
    expect(t.active_ms).toBe(0);
    expect(t.week.map((d) => d.date)).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"]);
    expect(t.week.find((d) => d.date === "2026-11-18")!.active_ms).toBe(2 * MIN);
  });

  test("a draft written at 23:59 waits until midnight (D65), and the new-per-day allowance comes back with the day", async () => {
    const night = at(tz, "2026-11-18T23:59");
    setSystemTime(plus(night, -10 * MIN));
    const { lib, cards } = await library(3);
    await setReviewSettings(lib, { new_per_day: 1 });
    setSystemTime(night);
    expect(dueQueue(lib, night)).toHaveLength(0); // drafted today
    const morning = plus(night, 2 * MIN);
    setSystemTime(morning);
    expect(dueQueue(lib, morning).map((e) => e.id)).toHaveLength(1); // one new a day
    await recordReview(lib, cards[0]!.meta.id, { rating: 3, confidence: 2, now: morning });
    expect(dueQueue(lib, plus(morning, MIN))).toHaveLength(0);
    const next = plus(morning, 24 * 60 * MIN);
    expect(dueQueue(lib, next).filter((e) => e.id !== cards[0]!.meta.id)).toHaveLength(1);
  });

  test("ready today means due before his midnight", async () => {
    const { lib, cards } = await library(1);
    const id = cards[0]!.meta.id;
    let due = at(tz, "2026-01-01T09:00");
    const s = (now: Date) => skillStrength(lib, "learning", now);
    // Good until one more Good would make it solid: then it is ready, on the day it falls due.
    for (let i = 0; i < 12 && !s(due).ready; i++) due = new Date((await recordReview(lib, id, { rating: 3, confidence: 2, now: due })).due_next);
    expect(s(due).ready).toBe(1);
    const late = new Date(due);
    late.setHours(23, 59, 0, 0);
    const eve = new Date(late);
    eve.setDate(eve.getDate() - 1);
    expect(s(late).ready_today).toBe(1);
    expect(s(eve).ready_today).toBe(0);
  });

  test("calibration's week starts on his Monday at midnight (D69)", async () => {
    const { lib, cards } = await library(2);
    const sunday = at(tz, "2026-11-22T23:50");
    const session = async (from: Date, card: string) => {
      await startSession(lib, from);
      await recordReview(lib, card, { rating: 3, confidence: 2, now: plus(from, MIN) });
      await endSession(lib, plus(from, 2 * MIN));
    };
    await session(sunday, cards[0]!.meta.id);
    expect(firstEndThisWeek(lib, plus(sunday, 3 * MIN))).toBe(true);
    const monday = plus(sunday, 11 * MIN); // 00:01
    await session(monday, cards[1]!.meta.id);
    expect(firstEndThisWeek(lib, plus(monday, 3 * MIN))).toBe(true);
  });
});

describe.each(["America/New_York", "Europe/London", "Australia/Sydney", "Pacific/Chatham"])("DST in %s", (tz) => {
  // The days a zone's clocks change are 23 or 25 hours long: a day is not 864e5 ms.
  const changes: Record<string, [string, string]> = {
    "America/New_York": ["2026-03-08", "2026-11-01"],
    "Europe/London": ["2026-03-29", "2026-10-25"],
    "Australia/Sydney": ["2026-04-05", "2026-10-04"],
    "Pacific/Chatham": ["2026-04-05", "2026-09-27"],
  };

  test("the week on Home is seven days, Monday to Sunday, in a week the clocks change", async () => {
    const { lib } = await library(0);
    for (const day of changes[tz]!) {
      const t = today(lib, at(tz, `${day}T23:30`));
      expect(new Set(t.week.map((d) => d.date)).size).toBe(7);
      expect(t.week.map((d) => d.date)).toContain(day);
      expect(new Date(`${t.week[0]!.date}T12:00:00`).getDay()).toBe(1);
    }
  });

  test("the growth line's weeks end a week apart on the same weekday across a clock change", async () => {
    const { lib } = await library(0);
    for (const day of changes[tz]!) {
      // Just after midnight, a week after the change: a week back in milliseconds lands an hour off.
      const after = new Date(`${day}T12:00:00`);
      after.setDate(after.getDate() + 7);
      const now = at(tz, `${localDay(after)}T00:30`);
      const ends = skillGrowth(lib, "learning", now, 3).map((w) => w.week_end);
      const weekday = (d: string) => new Date(`${d}T12:00:00`).getDay();
      expect(ends.map(weekday)).toEqual([0, 0, 0].map(() => now.getDay()));
      expect(ends.at(-1)).toBe(localDay(now));
    }
  });
});
