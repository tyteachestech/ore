// What a skill's overview puts first, the parts of the note it asks for, and where the arrow keys go (skill/skill-next.ts).
import { describe, expect, test } from "bun:test";
import type { Item, PartRecall } from "../src/ore";
import { leadOf, nearestThatWay, partsToRecall, readOn } from "../src/skill/skill-next";

const item = (id: string, status = "unread", opened_at?: string) => ({ id, status, opened_at, captured_at: "2026-11-01" }) as unknown as Item;
const part = (heading: string, lines = ["a line"]) => ({ heading, depth: 2, lines });
const said = (...xs: [string, string][]) => xs.map(([p, at]) => ({ part: p, at, came: [], lines: ["a line"] }) as unknown as PartRecall);
const NOW = Date.parse("2026-12-30T12:00:00Z");

describe("the one thing to do first", () => {
  const first = { id: "c1", question: "Why?", kind: "prompt" as const };
  const worth = partsToRecall([part("Gaps")], [], NOW).worth;
  const lead = (x: Partial<Parameters<typeof leadOf>[0]>) => leadOf({ first: null, toread: [], failed: false, ...x });
  test("what is due, before anything else", () => expect(lead({ first, toread: [item("a", "reading")], worth })).toEqual({ kind: "review", first }));
  test("then the source he is in, before his note", () => expect(lead({ toread: [item("b"), item("a", "reading")], worth })).toMatchObject({ kind: "read", item: { id: "a" } }));
  test("then the note, before a source he has not started", () => expect(lead({ toread: [item("b")], worth })).toMatchObject({ kind: "recall", part: { i: 0 } }));
  test("then the top of his list", () => expect(lead({ toread: [item("b"), item("c")] })).toMatchObject({ kind: "read", item: { id: "b" } }));
  test("an empty skill asks for a source, one that didn't load says so", () => {
    expect(lead({})).toEqual({ kind: "add" });
    expect(lead({ failed: true })).toEqual({ kind: "failed" });
  });
  test("the source he was in last, of several", () => expect(readOn([item("a", "reading", "2026-12-01"), item("b", "reading", "2026-12-20")])?.id).toBe("b"));
  test("moved on in on the other device counts, as Home counts it", () => {
    const g = globalThis as Record<string, unknown>, had = Object.getOwnPropertyDescriptor(g, "localStorage");
    Object.defineProperty(g, "localStorage", { configurable: true, value: { getItem: (k: string) => (k === "ore.moved.a" ? "2026-12-29" : null) } });
    try {
      expect(readOn([item("a", "reading", "2026-12-01"), item("b", "reading", "2026-12-20")])?.id).toBe("a");
    } finally {
      if (had) Object.defineProperty(g, "localStorage", had);
      else delete g.localStorage;
    }
  });
});

describe("the parts to say from memory", () => {
  test("never recalled first, then the longest ago; a bare heading is none", () => {
    const parts = [part("Old"), part("Bare", []), part("New"), part("Never")];
    const { shown, worth } = partsToRecall(parts, said(["Old", "2026-11-01T00:00:00Z"], ["New", "2026-12-28T00:00:00Z"]), NOW);
    expect(worth?.p.heading).toBe("Never");
    expect(shown.map((x) => x.i)).toEqual([0, 2, 3]);
  });
  test("six at most, the ones that need it, in the note's own order", () => {
    const parts = Array.from({ length: 9 }, (_, i) => part(`P${i}`));
    const recalls = said(["P0", "2026-12-20T00:00:00Z"], ["P4", "2026-12-21T00:00:00Z"], ["P5", "2026-12-22T00:00:00Z"]);
    expect(partsToRecall(parts, recalls, NOW).shown.map((x) => x.i)).toEqual([1, 2, 3, 6, 7, 8]);
  });
  test("one recalled on this visit stays where he pressed it, and the next is another", () => {
    const parts = Array.from({ length: 8 }, (_, i) => part(`P${i}`));
    const { shown, worth } = partsToRecall(parts, said(["P0", "2026-12-30T12:05:00Z"]), NOW);
    expect(shown.map((x) => x.i)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(worth?.i).toBe(1);
  });
  test("all of them recalled on this visit: nothing is asked again", () => expect(partsToRecall([part("A")], said(["A", "2026-12-30T12:05:00Z"]), NOW).worth).toBeUndefined());
});

describe("the arrow keys go to the nearest thing that way", () => {
  // A question at the left over a row of three covers, a panel at the right.
  const box = (left: number, top: number, width = 100, height = 40) => ({ left, top, width, height });
  const boxes = [box(0, 0, 400), box(500, 0, 400), box(0, 200), box(300, 200), box(700, 200)];
  test.each([[0, "ArrowRight", 1], [0, "ArrowDown", 2], [2, "ArrowRight", 3], [3, "ArrowRight", 4], [4, "ArrowUp", 1], [1, "ArrowLeft", 0]] as const)("%i %s", (from, key, to) => expect(nearestThatWay(key, from, boxes)).toBe(to));
  test("none that way, or no arrow", () => {
    expect(nearestThatWay("ArrowUp", 0, boxes)).toBe(-1);
    expect(nearestThatWay("Enter", 0, boxes)).toBe(-1);
  });
});
