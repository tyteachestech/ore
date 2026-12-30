import { beforeEach, expect, setSystemTime, test } from "bun:test";
import { dropAhead } from "../src/ahead";
import { askable, askedToday, checkIn, firstAsked, markAsked, markPlanAsked, planToSay, plansAhead, plansFor, resting, REST_DAYS } from "../src/try-asked";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
(globalThis as { window?: unknown }).window ??= globalThis; // `kept` saves on its timer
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

test("a session ends on the plan of a try that is new or left alone a few days, and asks for one plan once in that time", () => {
  const t = (id: string, daysOld: number, over = {}) => ({ id, ts: new Date(now - daysOld * DAY).toISOString(), status: "open", intent: "apply", note: "Ask first", ...over }) as never;
  try {
    setSystemTime(now);
    expect(planToSay([])).toBeUndefined();
    expect(planToSay([t("bare", 9, { note: undefined })])).toBeUndefined(); // no plan to say
    expect(planToSay([t("fresh", 1, { uses: used(1).uses })])).toBeUndefined(); // just used
    const both = [t("new", 0), t("old", 9, { uses: used(8).uses })];
    expect(planToSay(both)?.id).toBe("old");
    markPlanAsked("old"); // said or skipped
    expect(planToSay(both)?.id).toBe("new");
    markPlanAsked("new");
    expect(planToSay(both)).toBeUndefined();
    setSystemTime(now + (REST_DAYS + 0.1) * DAY);
    expect(planToSay(both)?.id).toBe("old");
  } finally { setSystemTime(); }
});

test("yesterday's question does not count today", () => {
  store.set("ore.try-asked", JSON.stringify({ day: "2000-01-01", ids: ["t1"] }));
  expect(askedToday("t1")).toBe(false);
});

test("the check-in uses the plans the picker asked for, and asks for them itself for another pick", async () => {
  const calls: string[] = [];
  const g = globalThis as { window?: unknown };
  const window = g.window;
  g.window = { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (calls.push(args.join(" ")), [{ id: `read ${calls.length}` }]) } };
  try {
    plansAhead(null);
    expect((await plansFor(null))[0]!.id).toBe("read 1");
    plansAhead(null);
    await plansFor(["writing"]);
    expect(calls.at(-1)).toContain("--skill=writing");
    checkIn();
    plansAhead(null); // asked today already
    expect(calls).toHaveLength(3);
  } finally {
    dropAhead();
    g.window = window;
  }
});

test("the plan on today's path is the one asked about; without it, the one left alone longest", () => {
  const t = (id: string, ts: string) => ({ id, ts, note: "Ask first" }) as never;
  const plans = [t("new", "2026-12-20"), t("old", "2026-12-01"), t("mid", "2026-12-10")];
  expect(firstAsked(plans)?.id).toBe("old");
  store.set("ore.path", JSON.stringify({ day: new Date().toLocaleDateString("sv"), plan: "new" }));
  expect([firstAsked(plans)?.id, planToSay(plans)?.id]).toEqual(["new", "new"]);
  store.set("ore.path", JSON.stringify({ day: "2000-01-01", plan: "new" }));
  expect(firstAsked(plans)?.id).toBe("old");
});
