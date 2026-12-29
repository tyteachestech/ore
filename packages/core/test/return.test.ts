import { expect, test } from "bun:test";
import type { Review } from "../src/reviews.ts";
import { returnAfter, returnRecall } from "../src/return.ts";

const r = (card: string, day: number, rating: number, session?: string) => ({ card, ts: new Date(Date.UTC(2026, 0, day)).toISOString(), rating, session }) as Review;
test("only exercises last seen before the break count, even with another session open", () => {
  const all = [r("a", 1, 3), r("b", 1, 3), r("a", 15, 3, "other"), r("a", 16, 3, "return"), r("b", 16, 1, "return"), r("b", 17, 3, "return"), r("new", 17, 3, "return")];
  expect(returnRecall(all, "return", all[0]!.ts)).toEqual({ recalled: 0, answered: 1 });
});

test("a return session cut off by a crash does not keep him just back for good", () => {
  const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 0, day, hour));
  const start = { type: "start" as const, id: "s", ts: at(16).toISOString(), return_after: at(1).toISOString() };
  const all = [r("a", 1, 3), { ...r("a", 16, 3, "s"), ts: at(16, 13).toISOString() }];
  expect(returnAfter(all, [start], at(16, 14))).toBe(start.return_after);
  expect(returnAfter(all, [start], at(18))).toBeUndefined();
  // He quit, started again and finished: the one he quit has no end, and the return is over all the same.
  const second = { ...start, id: "s2", ts: at(16, 13).toISOString() };
  expect(returnAfter(all, [start, second, { ...second, type: "end" as const }], at(16, 14))).toBeUndefined();
});
