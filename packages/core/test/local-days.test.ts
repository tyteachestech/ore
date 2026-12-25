import { afterEach, describe, expect, test } from "bun:test";
import { statSync } from "node:fs";
import { fileStamp } from "../src/fsutil.ts";
import { writeNewCard } from "../src/cards.ts";
import { openIndex, syncIndex } from "../src/db.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { appendReview, appendUndo, lineId, readReviews, reviewLogFiles, type FsrsState, type Review } from "../src/reviews.ts";
import { emptyState, nextState, replay, zoneOf } from "../src/scheduler.ts";
import { retentionMetric } from "../src/stats.ts";
import { recordReview } from "../src/study.ts";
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

// F-new-retention-saved-day. The same exercise can be reviewed before the
// due hour but still on the due day. Travelling later cannot change that.
test("retention compares both dates on the clock saved by the later rating", () => {
  function pair(zone: string, hour: string, minutesBefore: number, tagged = true) {
    const first = at(zone, `2026-01-20T${hour}:00`);
    const due = rate([[first, 3]]).state.due;
    const second = new Date(Date.parse(due) - minutesBefore * 60_000);
    return rate([[first, 3], [second, 3]], tagged).log;
  }
  const sameDay = pair("America/Los_Angeles", "17:05", 90); // 15:35 and 17:05 cross UTC midnight
  sameDay[0]!.tz = 0; // first review made elsewhere
  const dayBefore = pair("Asia/Kolkata", "00:05", 15); // 23:50 and 00:05 share a UTC date
  const midnight = pair("UTC", "00:00", 1);
  const old = pair("America/Los_Angeles", "17:05", 90, false);
  for (const reader of ["UTC", "America/Los_Angeles", "Asia/Kolkata"]) {
    process.env.TZ = reader;
    expect(retentionMetric(sameDay).n).toBe(1);
    expect(retentionMetric(dayBefore).n).toBe(0);
    expect(retentionMetric(midnight).n).toBe(0);
    // Older reviews had no saved zone. Keep their existing local-day rule.
    expect(retentionMetric(old).n).toBe(reader === "UTC" ? 0 : 1);
  }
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
