// A skill's first weeks (F2317, Tyler 2026-12-22): before any gem is cut, Home and the skill page show the gems
// nearly cut, not a 0. The learning-week rehearsal ended on "0" and "Level 0 · 5 gems to level 1" with five nearly cut.
import { expect, test } from "bun:test";
import { fillAt, gemCount, levelWords } from "../src/Gem";

const week1 = { solid: 0, ready: 5, ready_today: 2, level: 0, next_level_at: 5 };

test("before a gem is cut, the count is the gems nearly cut", () => {
  expect(gemCount(week1)).toEqual({ kind: "ready", n: 5 });
  expect(levelWords(week1)).toBe("5 nearly cut · 5 gems to level 1");
});

test("nothing near yet, or a gem cut: the cut count and the level, as before", () => {
  expect(gemCount({ ...week1, ready: 0 })).toEqual({ kind: "cut", n: 0 });
  expect(levelWords({ ...week1, ready: 0 })).toBe("Level 0 · 5 gems to level 1");
  expect(gemCount({ ...week1, solid: 1 })).toEqual({ kind: "cut", n: 1 });
  expect(levelWords({ ...week1, solid: 1 })).toBe("Level 0 · 4 gems to level 1");
  expect(levelWords({ solid: 9, ready: 3, level: 1, next_level_at: 20 })).toBe("Level 1 · 4 gems since level 1");
});

test("the level's pill fills from where he last saw it, and a finished level fills whole before the next starts", () => {
  expect(fillAt(0, 0.2, 0.6, false)).toEqual({ share: 0.2 });
  expect(fillAt(599, 0.2, 0.6, false)!.share).toBeCloseTo(0.6, 3);
  expect(fillAt(600, 0.2, 0.6, false)).toBeNull();
  // Finished on the way: whole, the light across it, then the new level from nothing.
  const shares = [0, 599, 700, 1599, 1600, 2199].map((t) => +fillAt(t, 0.8, 0.1, true)!.share.toFixed(2));
  expect(shares).toEqual([0.8, 1, 1, 1, 0, 0.1]);
  expect([1599, 1600].map((t) => !!fillAt(t, 0.8, 0.1, true)!.before)).toEqual([true, false]); // the old level's name until it is whole
  expect(fillAt(1100, 0.8, 0.1, true)!.light).toBeCloseTo(0.5);
  expect(fillAt(2200, 0.8, 0.1, true)).toBeNull();
});
