import { expect, test } from "bun:test";
import { MOMENT_MOOD, momentFor } from "../src/moment";
import type { CardGem, CardHistory } from "../src/ore";

const NOW = Date.parse("2026-11-12T12:00:00Z");
const DAY = 86_400_000;
const h = (now: CardGem, after: Partial<Record<1 | 2 | 3 | 4, CardGem & { days: number }>>, lastDaysAgo = 38, longest = 30): CardHistory => ({
  reviews: [{ ts: new Date(NOW - lastDaysAgo * DAY).toISOString(), rating: 3 }],
  longest_days: longest,
  next: { 1: "", 2: "", 3: "", 4: "" },
  gem: { ...now, after: { 1: { kind: "rough", days: 0 }, 2: { kind: "rough", days: 1 }, 3: { kind: "rough", days: 3 }, 4: { kind: "rough", days: 6 }, ...after } },
});

test("the moment after a rating (D237): only a gem that is cut, comes loose, is polished, or a recall worth three weeks; an everyday rating has none", () => {
  // An everyday Good on a growing rock, and on a cut gem that gains a few days: no moment.
  expect(momentFor(h({ kind: "rough" }, {}), 3, { now: NOW })).toBeNull();
  expect(momentFor(h({ kind: "cut" }, { 3: { kind: "cut", days: 9 } }), 3, { now: NOW })).toBeNull();
  // No history (a phone without it): nothing, and no crash.
  expect(momentFor(undefined, 3)).toBeNull();
  // Cut: the days it added and how long since he saw it.
  const cut = momentFor(h({ kind: "ready" }, { 3: { kind: "cut", days: 27 } }), 3, { now: NOW })!;
  expect(cut).toMatchObject({ tone: "cut", kind: "cut", days: 27, from: { kind: "ready" }, to: { kind: "cut" } });
  expect(cut.line).toBe("Cut · last seen 38 days ago");
  // Missed a cut gem: it comes loose, no days, and the line is true to whether he was sure.
  const miss = momentFor(h({ kind: "cut" }, { 1: { kind: "dull", days: 0 } }), 1, { now: NOW, sure: true })!;
  expect(miss).toMatchObject({ tone: "miss", kind: "miss", days: 0, to: { kind: "dull" } });
  expect(miss.line).toBe("Came loose");
  expect(momentFor(h({ kind: "cut" }, { 1: { kind: "dull", days: 0 } }), 1, { now: NOW })!.line).toBe("Came loose");
  // A first cut with no earlier review to count from still says what a cut gem is.
  expect(momentFor({ ...h({ kind: "ready" }, { 3: { kind: "cut", days: 27 } }), reviews: [] }, 3, { now: NOW })!.line).toBe("Cut");
  // A miss on a rock that was never cut loses nothing he had: no moment.
  expect(momentFor(h({ kind: "rough" }, {}), 1, { now: NOW, sure: true })).toBeNull();
  // Won back: the rim.
  const back = momentFor(h({ kind: "dull" }, { 3: { kind: "cut", seam: true, days: 22 } }), 3, { now: NOW })!;
  expect(back).toMatchObject({ tone: "cut", kind: "won", to: { kind: "cut", seam: true } });
  expect(back.line).toBe("Won back");
  // Polished: a new case passed on a cut gem, once.
  expect(momentFor(h({ kind: "cut" }, { 3: { kind: "cut", days: 4 } }), 3, { now: NOW, remix: true })).toMatchObject({ tone: "cut", kind: "polished", to: { polished: true }, line: "Polished" });
  expect(momentFor(h({ kind: "cut", polished: true }, { 3: { kind: "cut", polished: true, days: 4 } }), 3, { now: NOW, remix: true })).toBeNull();
  // A hard recall on a gem already cut: three weeks or more of memory is the biggest reward there is.
  expect(momentFor(h({ kind: "cut" }, { 3: { kind: "cut", days: 61 } }), 3, { now: NOW })).toMatchObject({ tone: "deep", kind: "deep", days: 61, line: "Longest gap yet · 38 days" });
  // Only past the longest gap he has recalled anything across (D-new-true-endings): in a grown library an on-time review
  // of any old gem adds three weeks, so without this the rarest moment came every few answers.
  expect(momentFor(h({ kind: "cut" }, { 3: { kind: "cut", days: 61 } }, 38, 38), 3, { now: NOW })).toBeNull();
  // The next exercise was fetched before the last rating was in the log, so this session's own longest counts too.
  expect(momentFor(h({ kind: "cut" }, { 3: { kind: "cut", days: 61 } }), 3, { now: NOW, longest: 53 })).toBeNull();
  // A gem that is cut still gets its moment, however short the gap.
  expect(momentFor(h({ kind: "ready" }, { 3: { kind: "cut", days: 27 } }, 38, 90), 3, { now: NOW })!.kind).toBe("cut");
  // The mole's pose per kind: the laugh is for a gem won back alone, and a miss never gets a sad one (D62).
  expect(MOMENT_MOOD).toEqual({ cut: "proud", won: "laugh", polished: "wink", deep: "surprised", miss: "nod" });
});
