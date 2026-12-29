import { expect, test } from "bun:test";
import { firstUse, canBecomeHabit } from "../src/try-progress";

test("only the first saved use earns a gem moment", () => {
  expect(firstUse({ status: "open", uses: [] })).toBe(false);
  expect(firstUse({ status: "open", uses: [{ ts: "2026-01-01" }] })).toBe(true);
  expect(firstUse({ status: "done", uses: [] })).toBe(true);
  expect(firstUse({ status: "done", uses: [{ ts: "2026-01-01" }] })).toBe(false);
});
test("three uses since Not yet offer the habit once, never on a finished try", () => {
  const t = { status: "open", uses: [1, 2, 3].map(n => ({ ts: `2026-01-0${n}` })) };
  expect(canBecomeHabit(t)).toBe(true);
  expect(canBecomeHabit(t, { notYet: "2026-01-02" })).toBe(false);
  expect(canBecomeHabit(t, { offered: true })).toBe(false);
  expect(canBecomeHabit({ ...t, status: "done" })).toBe(false);
  expect(canBecomeHabit({ ...t, uses: t.uses.slice(1) })).toBe(false);
});
