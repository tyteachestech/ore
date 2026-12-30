import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { askAhead, orAhead, dropAhead, keepOpening, keptOpening } from "../src/ahead";
import { ore } from "../src/ore";
import { wakeOpenScreens } from "../src/util";

const g = globalThis as { window?: unknown };
const window = g.window;
let calls: string[] = [], refuse = false;
beforeEach(() => {
  calls = [];
  refuse = false;
  g.window = { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    calls.push(args.join(" "));
    if (refuse) throw new Error("Library busy");
    return `read ${calls.length}`;
  } }, dispatchEvent() {}, addEventListener() {} };
});
afterEach(() => (setSystemTime(), dropAhead(), void (g.window = window)));

const due = (...more: string[]) => orAhead<string>(ore, ["due", "--review", ...more]);

// F1837
test("a read asked ahead answers the same command once, while it is fresh", async () => {
  askAhead("due", "--review");
  expect(await due("--skill=ai")).toBe("read 2"); // another pick
  expect(await due()).toBe("read 1");
  expect(await due()).toBe("read 3");
  askAhead("due", "--review");
  setSystemTime(new Date(Date.now() + 61_000));
  expect(await due()).toBe("read 5");
  refuse = true;
  askAhead("due", "--review");
  await new Promise((r) => setTimeout(r, 0));
  refuse = false;
  expect(await due()).toBe("read 7");
});

// F-new-home-waits-question
test("the question Home asks is kept through a quit for two days, and its read still starts the review", async () => {
  const kept = new Map<string, string>(), before = (g as { localStorage?: unknown }).localStorage;
  (g as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  try {
    expect(keptOpening()).toBeUndefined();
    setSystemTime(new Date(2026, 11, 23, 22));
    const o = { id: "a", question: "What is a?", skill: "one", at: Date.now() };
    keepOpening(o);
    setSystemTime(new Date(2026, 11, 24, 8));
    expect(keptOpening()).toEqual(o);
    // Kept again on each launch, it still ends two days after he was first asked.
    keepOpening(keptOpening());
    setSystemTime(new Date(2026, 11, 26, 8));
    expect(keptOpening()).toBeUndefined();
    setSystemTime(new Date(2026, 11, 24, 8));
    keepOpening(undefined);
    expect(keptOpening()).toBeUndefined();
    for (const [k] of kept) kept.set(k, "{");
    expect(keptOpening()).toBeUndefined();
  } finally {
    (g as { localStorage?: unknown }).localStorage = before;
  }
  askAhead("due", "--review", "--open-on=a");
  expect(await due()).toBe("read 1");
});

// F2328
test("a read asked ahead is dropped by a rating or another change, here or in another window, and by midnight", async () => {
  const stale: [string, () => unknown][] = [
    ["a rating", () => ore("review", "a", "--rating=3")],
    ["an exercise retired", () => ore("card", "retire", "a")],
    ["how a try went", () => ore("tried", "t", "It worked")],
    ["the quick quiz put away, /ore, the other device", () => wakeOpenScreens()],
    ["a trip to Terminal", () => dispatchEvent(new Event("blur"))],
    ["midnight", () => setSystemTime(new Date(2026, 11, 25, 0, 0, 10))],
  ];
  for (const [what, change] of stale) {
    setSystemTime(new Date(2026, 11, 24, 23, 59, 40));
    askAhead("due", "--review");
    await change();
    let n = calls.length;
    expect([what, await due()]).toEqual([what, `read ${n + 1}`]);
    // Also while the session it opens is still starting.
    setSystemTime(new Date(2026, 11, 24, 23, 59, 40));
    askAhead("due", "--review");
    let begun = () => {};
    const opening = orAhead<string>(ore, ["due", "--review"], new Promise<void>((ok) => (begun = ok)));
    await change();
    n = calls.length;
    begun();
    expect([what, await opening]).toEqual([what, `read ${n + 1}`]);
  }
});
