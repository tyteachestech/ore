// A skill's first weeks (F2317, Tyler 2026-12-22): before any gem is cut, Home and the skill page show the gems
// nearly cut, not a 0. The learning-week rehearsal ended on "0" and "Level 0 · 5 gems to level 1" with five nearly cut.
import { expect, test } from "bun:test";
import { gemCount, levelSteps, levelWords } from "../src/Gem";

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

test("the level's ring moves from where he last saw it, and a finished level closes its ring before the next starts", () => {
  expect(levelSteps({ level: 1, share: 0.2 }, { level: 1, share: 0.6 })).toEqual([{ at: 0, level: 1, share: 0.6, lap: 0 }]);
  const up = levelSteps({ level: 1, share: 0.8 }, { level: 2, share: 0.1 });
  // Closed under the old number, then the new number, then a new ring (its own lap) from nothing.
  expect(up.map((s) => [s.level, s.share, s.lap])).toEqual([[1, 1, 0], [2, 1, 0], [2, 0, 1], [2, 0.1, 1]]);
  expect(up.map((s) => s.at)).toEqual([...up.map((s) => s.at)].sort((a, b) => a - b));
});
