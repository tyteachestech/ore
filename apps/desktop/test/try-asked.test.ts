import { beforeEach, expect, setSystemTime, test } from "bun:test";
import { askable, askedToday, checkIn, markAsked, plansAhead, plansFor, resting, REST_DAYS } from "../src/try-asked";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
beforeEach(() => store.clear());

const DAY = 86_400_000;
const now = Date.parse("2026-12-22T09:00:00Z");
const used = (daysAgo: number) => ({ id: "t1", uses: [{ ts: new Date(now - daysAgo * DAY).toISOString(), reflection: "It went fine" }] });

test("a try asked about once today is not asked again today, wherever it was asked (F2301)", () => {
  expect(askable({ id: "t1" })).toBe(true);
  markAsked("t1");
  expect(askedToday("t1")).toBe(true);
  expect(askable({ id: "t1" })).toBe(false);
  expect(askable({ id: "t2" })).toBe(true); // another try is still asked
});

test("a try he wrote up rests a few days before it is asked about again (F2301)", () => {
  expect(resting(used(2), now)).toBe(true);
  expect(askable(used(2), now)).toBe(false);
  expect(resting(used(REST_DAYS + 0.1), now)).toBe(false);
  expect(resting({ uses: [] }, now)).toBe(false);
  expect(resting({}, now)).toBe(false);
  // "It's mine" marks it done with no new use: written up all the same.
  expect(resting({ uses: [], done_at: new Date(now - DAY).toISOString() }, now)).toBe(true);
});

test("yesterday's question does not count today", () => {
  store.set("ore.try-asked", JSON.stringify({ day: "2000-01-01", ids: ["t1"] }));
  expect(askedToday("t1")).toBe(false);
});

test("the check-in uses the plans the picker asked for, once, and asks again for another pick or a stale answer", async () => {
  const calls: string[] = [];
  const g = globalThis as { window?: unknown };
  const window = g.window;
  g.window = { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (calls.push(args.join(" ")), [{ id: `read ${calls.length}` }]) } };
  try {
    plansAhead(null);
    expect((await plansFor(null))[0]!.id).toBe("read 1");
    expect((await plansFor(null))[0]!.id).toBe("read 2"); // used once
    plansAhead(null);
    await plansFor(["writing"]);
    expect(calls.at(-1)).toContain("--skill=writing");
    plansAhead(null);
    setSystemTime(new Date(Date.now() + 61_000));
    expect((await plansFor(null))[0]!.id).toBe("read 6");
    checkIn();
    plansAhead(null); // asked today already
    expect(calls).toHaveLength(6);
  } finally {
    setSystemTime();
    g.window = window;
  }
});
