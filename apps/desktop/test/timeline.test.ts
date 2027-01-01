import { describe, expect, test } from "bun:test";
import { daysTo, dayName, dayX, placeDays, tickDays } from "../src/DayLine";

const DAY = 86_400_000;
const local = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).getTime();

describe("the days ahead on a line", () => {
  test("days are counted on his calendar, not in spans of 24 hours (F182)", () => {
    expect(daysTo(new Date(local(22, 9, 55)).toISOString(), local(21, 22, 55))).toBe(1);
    expect(daysTo(new Date(local(23, 8)).toISOString(), local(21, 20))).toBe(2);
    expect(daysTo(new Date(local(21, 21)).toISOString(), local(21, 8))).toBe(0);
    expect(daysTo(new Date(local(20, 21)).toISOString(), local(21, 8))).toBe(0); // overdue is today
  });

  test("a day is named as he would say it, and a far one by its month and year", () => {
    const now = local(21, 12), name = (d: number) => dayName(new Date(now + d * DAY).toISOString(), now);
    expect(name(0)).toBe("Today"); // it stands alone over the line, as "Sat, Jan 9" does
    expect(name(1)).toBe("Tomorrow");
    expect(name(9)).toMatch(/Fri/);
    expect(name(400)).toMatch(/2027/);
  });

  test("near days have more room than far ones, and the line runs from the first of them to its end", () => {
    const [a, b, c, d] = placeDays([0, 3, 9, 30], 30, 600);
    expect([a, d]).toEqual([0, 600]);
    expect([placeDays([7, 9, 14, 30], 30, 600)[0], ...placeDays([1, 1, 1, 1], 1, 600)]).toEqual([0, 0, 200, 400, 600]);
    expect(b! / 3).toBeGreaterThan((d! - c!) / 21);
  });

  test("ratings on one day, or crowded at either end, keep room for their names", () => {
    for (const days of [[0, 0, 0, 4], [0, 1, 1, 2], [0, 300, 310, 320], [1, 1, 1, 1]]) {
      const xs = placeDays(days, Math.max(1, days[3]!), 340, 68);
      for (let i = 1; i < 4; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(67.9);
      expect(xs[0]!).toBeGreaterThanOrEqual(0);
      expect(xs[3]!).toBeLessThanOrEqual(340);
    }
  });

  test("a day between two ratings stands between them, in order", () => {
    const days = [0, 1, 1, 9], xs = placeDays(days, 9, 340, 68);
    const at = [0, 1, 2, 5, 9].map((d) => dayX(d, days, xs));
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBe(340);
    for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
    expect(at[2]!).toBeGreaterThan(xs[2]!); // the day after the later of the two that share a day
  });

  test("a tick a day for a month, then a month, then a year", () => {
    expect(tickDays(3)).toEqual([0, 1, 2, 3]);
    expect(tickDays(90)).toEqual([...Array.from({ length: 31 }, (_, i) => i), 60, 90]);
    expect(tickDays(800).length).toBeLessThan(45);
  });
});
