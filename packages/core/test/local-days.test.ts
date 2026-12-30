import { afterEach, describe, expect, test } from "bun:test";
import { statSync } from "node:fs";
import { fileStamp } from "../src/fsutil.ts";
import { writeNewCard } from "../src/cards.ts";
import { openIndex, syncIndex } from "../src/db.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { appendReview, appendUndo, lineId, readReviews, reviewLogFiles, type FsrsState, type Review } from "../src/reviews.ts";
import { emptyState, nextState, replay, retrievability, zoneOf } from "../src/scheduler.ts";
import { retentionMetric } from "../src/stats.ts";
import { dueQueue, recordReview } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";

// F1369 (D419): the days between two reviews are counted on his clock, as every other day in
// Ore is (D60). ts-fsrs counts them by UTC's date, so in California the day turned at 4 PM: a retry fifteen minutes
// after a miss, on either side of 4 PM, was scored as a recall a day later.

const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

async function exercise() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] }).meta.id;
  return { lib, card };
}

/** A wall time on the clock in `tz`, which becomes the process's zone. */
function at(tz: string, when: string): Date {
  process.env.TZ = tz;
  return new Date(when);
}

/** Rated the way `ore review` does, each at its own moment on the clock of the zone last set. */
function rate(steps: [Date, 1 | 2 | 3 | 4][], zone = true): { state: FsrsState; log: Review[] } {
  let s: FsrsState | null = null;
  const log: Review[] = [];
  for (const [when, rating] of steps) {
    const before: FsrsState = s ?? emptyState(when);
    s = nextState(before, when, rating, 0.9, undefined, zone ? zoneOf(when) : undefined);
    log.push({ ts: when.toISOString(), card: "A", confidence: 2, rating, state_before: before, state_after: s, ...(zone ? { tz: zoneOf(when) } : {}) });
  }
  return { state: s!, log };
}

describe.each([
  ["America/Los_Angeles", "15:50", "16:05"], // UTC's midnight is 4 PM
  ["America/New_York", "18:55", "19:10"], // 7 PM
  ["Asia/Kolkata", "05:20", "05:35"], // 5:30 AM
  ["Australia/Sydney", "10:50", "11:10"], // 11 AM in January
])("days on his clock in %s", (tz, before, after) => {
  test("a retry minutes after a miss is a same-day retry on either side of UTC's midnight", () => {
    const miss = at(tz, `2026-01-20T${before}:00`);
    const first = at(tz, "2025-12-01T09:00:00");
    // The same miss and retry an hour earlier, where UTC's date does not change between them.
    const early = rate([[first, 3], [new Date(miss.getTime() - 3_600_000), 1], [new Date(miss.getTime() - 3_600_000 + 15 * 60_000), 3]]).state;
    const across = rate([[first, 3], [miss, 1], [at(tz, `2026-01-20T${after}:00`), 3]]).state;
    expect(across.elapsed_days).toBe(0);
    expect(across.stability).toBe(early.stability);
    expect(across.scheduled_days).toBe(early.scheduled_days);
  });

  test("a review the next day on his calendar is one day later, whichever side of UTC's midnight each fell on", () => {
    const one = rate([[at(tz, `2026-01-20T${before}:00`), 3], [at(tz, `2026-01-21T${after}:00`), 3]]).state;
    const other = rate([[at(tz, `2026-01-20T${after}:00`), 3], [at(tz, `2026-01-21T${before}:00`), 3]]).state;
    expect(one.elapsed_days).toBe(1);
    expect(other.elapsed_days).toBe(1);
    expect(one.stability).toBe(other.stability);
  });

  test("the log replays to the same schedule in any zone it is read in", () => {
    const { state, log } = rate([[at(tz, `2026-01-20T${before}:00`), 3], [at(tz, `2026-01-20T${after}:00`), 1], [at(tz, `2026-01-21T${after}:00`), 3], [at(tz, `2026-01-25T${before}:00`), 3]]);
    for (const reader of ["UTC", "Asia/Tokyo", "Pacific/Pago_Pago"]) {
      process.env.TZ = reader;
      expect(replay(log, 0.9)).toEqual(state);
    }
  });

  test("`ore review` saves the zone, and the index replays to what it saved", async () => {
    process.env.TZ = tz;
    const { lib, card: id } = await exercise();
    await recordReview(lib, id, { rating: 1, confidence: 2, now: new Date(`2026-01-20T${before}:00`) });
    const retry = await recordReview(lib, id, { rating: 3, confidence: 2, now: new Date(`2026-01-20T${after}:00`) });
    expect(retry.state_after.elapsed_days).toBe(0);
    expect(readReviews(lib).map((r) => r.tz)).toEqual([zoneOf(new Date(`2026-01-20T${before}:00`)), zoneOf(new Date(`2026-01-20T${after}:00`))]);
    process.env.TZ = "UTC";
    const index = openIndex(lib);
    try {
      expect(index.cards().find((c) => c.id === id)!.fsrs).toEqual(retry.state_after);
    } finally {
      index.close();
    }
  });
});

test("a review saved before zones were (no `tz`) replays as it always did, by UTC's date", () => {
  const steps: [Date, 1 | 2 | 3 | 4][] = [[at("America/Los_Angeles", "2026-01-20T15:50:00"), 1], [at("America/Los_Angeles", "2026-01-20T16:05:00"), 3]];
  const old = rate(steps, false);
  expect(old.state.elapsed_days).toBe(1);
  expect(replay(old.log, 0.9)).toEqual(old.state);
  // Its due date and last review are untouched by the zone: only the count of days moves.
  const now = rate(steps);
  expect(now.state.due).toBe(new Date(steps[1]![0].getTime() + now.state.scheduled_days * 86_400_000).toISOString());
  expect(now.state.last_review).toBe(steps[1]![0].toISOString());
});

// F1948
for (const change of ["clock", "tie"] as const) test(`an updated review log replays a changed ${change} at the same timestamps`, async () => {
  const { lib, card } = await exercise();
  const first = new Date("2026-01-20T23:50:00Z");
  const second = change === "clock" ? new Date("2026-01-21T00:05:00Z") : first;
  for (const review of rate([[first, 1], [second, 3]], false).log) appendReview(lib, { ...review, card });
  function current() {
    const index = openIndex(lib);
    try { return index.cards().find((c) => c.id === card)!; }
    finally { index.close(); }
  }
  const before = current();
  const original = readReviews(lib)[change === "clock" ? 1 : 0]!;
  // Sync takes back one particular line. Its replacement has the same time and
  // rating, but the recorded UTC offset or its position among tied ratings differs.
  appendUndo(lib, { card, ts: "2026-01-22T12:00:00Z", undo: original.ts, of: lineId(original) });
  appendReview(lib, { ...original, session: "phone", ...(change === "clock" ? { tz: -480 } : {}) });
  const history = readReviews(lib);
  expect(history).toHaveLength(2);
  const expected = replay(history, before.retention);
  expect(expected).not.toEqual(before.fsrs);
  expect(current().fsrs).toEqual(expected);
});

// F1947
test("an older index with a stale review day repairs itself without rereading the whole library", async () => {
  const { lib, card } = await exercise();
  const steps: [Date, 1 | 2 | 3 | 4][] = [[at("America/Los_Angeles", "2026-01-20T15:50:00"), 1], [at("America/Los_Angeles", "2026-01-20T16:05:00"), 3]];
  const { log } = rate(steps);
  for (const r of log) appendReview(lib, { ...r, card });

  // The files are already current. The old index stamped the log when it missed
  // the offset correction, leaving the earlier schedule in place.
  const old = openIndex(lib);
  const files = reviewLogFiles(lib);
  expect(files).toHaveLength(1);
  const { retention } = old.cards()[0]!;
  const utc = replay(rate(steps, false).log, retention)!;
  const legacy = Bun.hash(`${retention}||${log.map((r) => `${r.ts}:${r.rating}`).join(",")}`).toString(36);
  old.db.run("update files set stamp = ? where kind = 'review'", [fileStamp(statSync(files[0]!))]);
  old.db.run("update card_state set fsrs = ?, due = ?, sig = ? where id = ?", [JSON.stringify(utc), utc.due, legacy, card]);
  old.close();

  const fixed = syncIndex(lib);
  try {
    expect(fixed.index.cards()[0]!.fsrs).toEqual(replay(log, retention));
    expect(fixed.report.changed).toBe(1);
  } finally { fixed.index.close(); }
  const next = syncIndex(lib);
  try { expect(next.report.changed).toBe(0); }
  finally { next.index.close(); }
});

test("an exercise missed last night has lost most of its chance of recall by the morning (month rehearsal, papers M40)", () => {
  // Under 24 hours counted as no time at all, a chance of 100%, so a session opened on it as his likeliest win.
  process.env.TZ = "America/Los_Angeles";
  const missed = (iso: string) => {
    const learnt = nextState(emptyState(new Date("2026-12-01T18:00:00Z")), new Date("2026-12-01T18:00:00Z"), 1, 0.9);
    return nextState(learnt, new Date(iso), 1, 0.9);
  };
  const morning = new Date("2026-12-11T15:00:00Z"); // 7:00 his time
  expect(retrievability(missed("2026-12-11T04:30:00Z"), morning, 0.9)).toBeLessThan(0.8); // 20:30 the evening before
  expect(retrievability(missed("2026-12-11T14:00:00Z"), morning, 0.9)).toBe(1); // the same morning
});

test("an exercise rated just after midnight on the 25-hour day the clocks go back is due the next day, not again that day", async () => {
  const { lib, card } = await exercise();
  const rated = at("America/Los_Angeles", "2026-11-01T00:15:00");
  const { due_next } = await recordReview(lib, card, { rating: 2, confidence: 2, now: rated });
  expect(new Date(due_next)).toEqual(new Date("2026-11-01T23:15:00"));
  const due = (when: string) => dueQueue(lib, new Date(when)).map((e) => e.id);
  expect(due("2026-11-01T00:16:00")).toEqual([]);
  expect(due("2026-11-02T00:01:00")).toEqual([card]);
});

// He answers on the due day but before its hour, or the evening before; then he travels and looks at the number.
test("F-new-retention-clock: whether an answer counts toward retention is settled on the clock it was given on, wherever it is read", () => {
  const pair = (tz: string, first: string, minutesEarly: number, zone = true) => {
    const start = at(tz, `2026-01-20T${first}:00`);
    const second = new Date(Date.parse(rate([[start, 3]]).state.due) - minutesEarly * 60_000);
    return rate([[start, 3], [second, 3]], zone).log;
  };
  const sameDay = pair("America/Los_Angeles", "17:05", 90); // 15:35 for 17:05, either side of UTC's midnight
  const dayBefore = pair("Asia/Kolkata", "00:05", 15); // 23:50 for 00:05, one date in UTC
  const old = pair("America/Los_Angeles", "17:05", 90, false); // saved before zones were: the reader's clock
  for (const reader of ["UTC", "America/Los_Angeles", "Asia/Kolkata"]) {
    process.env.TZ = reader;
    expect({ reader, sameDay: retentionMetric(sameDay).n, dayBefore: retentionMetric(dayBefore).n, old: retentionMetric(old).n }).toEqual({ reader, sameDay: 1, dayBefore: 0, old: reader === "UTC" ? 0 : 1 });
  }
});
