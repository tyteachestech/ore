import { expect, test } from "bun:test";
import { about, heightsOf, span, stepsOf } from "../src/memory";
import { momentFor } from "../src/moment";
import type { CardHistory } from "../src/ore";

const NOW = new Date(2026, 10, 12, 12).getTime();
const DAY = 86_400_000;
type R = 1 | 2 | 3 | 4;
/** Reviews that many days ago, each with its rating, the last one strong for 10 days. A recall now makes it `strong`. */
const h = (past: [ago: number, rating: R][], o: { strong?: number; applied?: boolean } = {}) => ({
  reviews: past.map(([ago, rating]) => ({ ts: new Date(NOW - ago * DAY).toISOString(), rating, strong: 10 })),
  strong: { 1: 2, 2: 17, 3: o.strong ?? 45, 4: 90 },
  decay: -0.1542,
  applied: !!o.applied,
  next: { 1: "a", 2: "h", 3: "g", 4: "e" },
}) as unknown as CardHistory;
const line = (past: [number, R][], rating: R, o: Parameters<typeof h>[1] & Parameters<typeof momentFor>[2] = {}) => {
  const m = momentFor(h(past, o), rating, { now: NOW, ...o });
  return m && `${m.kind}: ${m.line}`;
};

test("the line rises only to gaps he recalled across, falls on a miss, and keeps the longest he held", () => {
  const s = stepsOf(h([[100, 3], [97, 3], [87, 2], [59, 3], [29, 1], [22, 3], [10, 4]]).reviews);
  expect(s.map((x) => [x.gap, x.held, x.best])).toEqual([[0, 0, 0], [3, 3, 3], [10, 10, 10], [28, 28, 28], [30, 0, 28], [7, 7, 28], [12, 12, 28]]);
});

test("a recall sooner than the last gap never lowers the line", () => {
  expect(stepsOf(h([[60, 3], [30, 3], [25, 3]]).reviews).map((x) => x.held)).toEqual([0, 30, 30]);
});

test("the relearn pass on the day of a miss is no gap held, and an evening to the next morning is a day", () => {
  expect(stepsOf(h([[30, 3], [10, 1], [9.99, 3]]).reviews).map((x) => [x.rating, x.held])).toEqual([[3, 0], [1, 0]]);
  // Two looks on a day, the second a miss: the day ends on the miss.
  expect(stepsOf(h([[30, 3], [10, 3], [9.99, 1]]).reviews).map((x) => [x.rating, x.held, x.best])).toEqual([[3, 0, 0], [1, 0, 20]]);
  const night = [new Date(2026, 10, 1, 22), new Date(2026, 10, 2, 7)].map((d) => ({ ts: d.toISOString(), rating: 3 as R, strong: 10 }));
  expect(stepsOf(night)[1]!.held).toBe(1);
});

test("a second go minutes later is no gap held, even across midnight, and the day keeps every rating he gave", () => {
  const at = (d: number, hour: number, min: number, rating: R) => ({ ts: new Date(2026, 10, d, hour, min).toISOString(), rating, strong: 10 });
  const s = stepsOf([at(1, 12, 0, 3), at(9, 23, 55, 1), at(10, 0, 5, 3)]);
  expect(s.map((x) => [x.rating, x.held, x.day.map((r) => r.rating)])).toEqual([[3, 0, [3]], [1, 0, [1, 3]]]);
});

test("a recall never draws the line lower, however short its gap after a miss", () => {
  for (const back of [1, 2, 3, 7, 20, 28]) {
    const tall = heightsOf(stepsOf(h([[90, 3], [62, 3], [30, 1], [30 - back, 3]]).reviews));
    expect(tall[2]!).toBeLessThan(tall[1]!);
    expect(tall[3]!).toBeGreaterThan(tall[2]!);
    expect(tall[3]!).toBeLessThanOrEqual(1);
  }
  expect(heightsOf(stepsOf(h([[60, 3], [30, 3], [25, 3]]).reviews)).slice(1)).toEqual([1, 1]);
});

test("a new case solved in the day's second go shows its words with no line: nothing on the line rose", () => {
  const m = momentFor(h([[40, 3], [0.01, 1]]), 3, { now: NOW, remix: true })!;
  expect([m.kind, m.reviews]).toEqual(["applied", []]);
});

test("a gap is said in the unit a person would use, never more than he held", () => {
  expect([1, 13, 14, 27, 60, 61, 95, 729, 730].map(span)).toEqual(["1 day", "13 days", "2 weeks", "3 weeks", "8 weeks", "2 months", "3 months", "23 months", "2 years"]);
});

test("an estimate is said to the nearest, and nothing under half a day", () => {
  expect([0.4, 0.6, 9, 13.6, 34, 46, 60, 113, 729, 1345].map(about)).toEqual(["", "1 day", "9 days", "2 weeks", "5 weeks", "7 weeks", "2 months", "4 months", "2 years", "4 years"]);
});

test("a recall shows one number, the days it adds, and says the total apart; a miss only its line, once he held it a week (D479)", () => {
  expect(line([[70, 3], [56, 3]], 3)).toBe("held: +5 weeks");
  expect(momentFor(h([[70, 3], [56, 3]]), 3, { now: NOW })!.total).toBe("Strong for about 6 weeks");
  expect(line([[70, 3], [56, 3]], 2)).toBe("held: +7 days"); // Hard is still a recall
  expect(momentFor(h([[70, 3], [42, 3]]), 1, { now: NOW })).toMatchObject({ kind: "miss", line: "" });
  expect(momentFor(h([[70, 3], [42, 3]]), 1, { now: NOW })!.total).toBeUndefined();
  // Nothing to show: a first look, a second one the same day, a short gap missed, a second miss running, a recall that added nothing, no history.
  expect(line([], 3)).toBeNull();
  expect(line([[0.01, 3]], 3)).toBeNull();
  expect(line([[70, 3], [42, 3], [0.01, 3]], 1)).toBeNull();
  expect(line([[9, 3], [6, 3]], 1)).toBeNull();
  expect(line([[70, 3], [42, 3], [5, 1]], 1)).toBeNull();
  expect(line([[70, 3], [56, 3]], 3, { strong: 10.2 })).toBeNull();
  expect(momentFor(undefined, 3)).toBeNull();
});

test("winning a memory back shows once, when he passes the gap he had", () => {
  const m = momentFor(h([[107, 3], [79, 3], [40, 1], [33, 3]]), 3, { now: NOW })!;
  expect([m.kind, m.line, m.past]).toEqual(["back", "+5 weeks", 28]);
  expect(line([[80, 3], [52, 3], [20, 1], [10, 3]], 3)).toBe("held: +5 weeks"); // not there yet
  expect(line([[140, 3], [112, 3], [73, 1], [66, 3], [33, 3]], 3)).toBe("held: +5 weeks"); // already back
});

test("the first time he solves one as a new case says so instead (D66)", () => {
  expect(line([[70, 3], [38, 3]], 3, { remix: true })).toBe("applied: Solved a new case");
  expect(line([[70, 3], [38, 3]], 2, { remix: true })).toBe("held: +7 days");
  expect(line([[70, 3], [38, 3]], 3, { remix: true, applied: true })).toBe("held: +5 weeks");
});

test("successive recoveries stay above the miss even when it falls outside the memory line", () => {
  for (const rating of [2, 3] as const) {
    const steps = stepsOf(h([[130, 3], [40, 3], [4, 1], [3, 3], [0, rating]]).reviews);
    const miss = heightsOf(steps)[2]!;
    for (const length of [8, 4, 2]) {
      const [first, second] = heightsOf(steps.slice(-length)).slice(-2);
      expect(first).toBeCloseTo(miss + 0.08);
      expect(second).toBe(first);
    }
    expect(steps.at(-1)).toMatchObject({ held: 3, best: 90 });
  }
});
