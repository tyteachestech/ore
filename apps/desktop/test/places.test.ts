import { afterAll, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";

const NAMES = ["localStorage", "dispatchEvent", "CustomEvent"] as const;
const g = globalThis as unknown as Record<string, unknown>;
const before = NAMES.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)] as const);
const w = new Window();
const came: string[] = [];
Object.defineProperty(globalThis, "localStorage", { value: w.localStorage, configurable: true, writable: true });
g.CustomEvent = w.CustomEvent;
g.dispatchEvent = (e: { detail: string }) => came.push(e.detail);
afterAll(() => {
  for (const [n, d] of before) d ? Object.defineProperty(globalThis, n, d) : delete g[n];
  w.close();
});
const { keepSpot, takePlaces } = await import("../src/places");
const get = (k: string) => w.localStorage.getItem(`ore.${k}.a`);
beforeEach(() => (w.localStorage.clear(), (came.length = 0)));

test("opening a source at its place is no move, so a later place from the other device still wins; reading on is one", () => {
  keepSpot("a", { scroll: 900, place: "s2.4:0.1 some words", pos: 0.2 });
  w.localStorage.setItem("ore.moved.a", "2026-03-01T09:00:00.000Z");
  // The page put back a hair off, at another height.
  keepSpot("a", { scroll: 1200, place: "s2.4:0.13 some words", pos: 0.2 });
  expect(get("moved")).toBe("2026-03-01T09:00:00.000Z");
  takePlaces([{ id: "a", at: "2026-03-01T10:00:00.000Z", pos: 0.5, place: "s5.1:0 other words" }]);
  expect([get("place"), get("pos"), get("moved")]).toEqual(["s5.1:0 other words", "0.500", "2026-03-01T10:00:00.000Z"]);
  expect(came).toEqual(["a"]);
  keepSpot("a", { scroll: 5000, place: "s6.0:0 on", pos: 0.6 });
  expect(get("moved")! > "2026-03-01T10:00:00.000Z").toBe(true);
});

test("an older place, and this device's own, change nothing; the top of a source is a place too", () => {
  keepSpot("a", { scroll: 900, place: "3:0 w", pos: 0.2 });
  w.localStorage.setItem("ore.moved.a", "2026-03-01T09:00:00.000Z");
  takePlaces([{ id: "a", at: "2026-03-01T09:00:00.000Z", pos: 0.7, place: "9:0" }]);
  expect([get("place"), came.length]).toEqual(["3:0 w", 0]);
  takePlaces([{ id: "a", at: "2026-03-01T09:05:00.000Z", pos: 0 }]);
  expect([get("scroll"), get("pos"), came.length]).toEqual(["0", "0.000", 1]);
  takePlaces(undefined);
});
