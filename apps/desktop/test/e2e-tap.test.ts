import { expect, spyOn, test } from "bun:test";
import type { Locator, Page } from "playwright";
import { tap } from "../e2e/test-page";

// A refusal can cover New skill for eight seconds (D317). A progress notice may stay longer.
test("a phone tap waits out an error and never touches a notice that stays over its target", async () => {
  let now = 0;
  let coveredUntil = 8000;
  const touches: number[] = [];
  const page = { touchscreen: { tap: async () => { touches.push(now); } } } as unknown as Page;
  const row = {
    first: () => row,
    scrollIntoViewIfNeeded: async () => {},
    boundingBox: async () => ({ x: 8, y: 740, width: 374, height: 44 }),
    evaluate: async () => now < coveredUntil,
  } as unknown as Locator;
  const clock = spyOn(Date, "now").mockImplementation(() => now);
  const delay = spyOn(Bun, "sleep").mockImplementation(async (ms) => { now += Number(ms); });
  try {
    await tap(page, row);
    expect(touches).toHaveLength(1);
    expect(touches[0]).toBeGreaterThanOrEqual(coveredUntil);
    coveredUntil = Infinity;
    await expect(tap(page, row)).rejects.toThrow(/toast/);
    expect(touches).toHaveLength(1);
  } finally {
    delay.mockRestore();
    clock.mockRestore();
  }
});
