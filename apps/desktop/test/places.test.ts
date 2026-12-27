// Where he stopped in a source, shared by his Mac and iPhone (D-new-one-place).
import { afterAll, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";

const NAMES = ["localStorage", "dispatchEvent", "CustomEvent", "window"] as const;
const g = globalThis as unknown as Record<string, unknown>;
const before = NAMES.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)] as const);
const w = new Window();
const came: string[] = [];
const sent: string[][] = [];
/** The page that shows the source is busy (he types in its note); the library refuses writes. */
let busy = false, refuses = false;
const set = (n: string, value: unknown) => Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
set("localStorage", w.localStorage);
set("CustomEvent", w.CustomEvent);
set("dispatchEvent", (e: { detail: { id: string } }) => !busy && (came.push(e.detail.id), true));
afterAll(() => {
  for (const [n, d] of before) d ? Object.defineProperty(globalThis, n, d) : delete g[n];
  w.close();
});
const { keepSpot, sendPlaces, standAt, takePlaces } = await import("../src/places");
const get = (k: string) => w.localStorage.getItem(`ore.${k}.a`);
const put = (k: string, v: string) => w.localStorage.setItem(`ore.${k}.a`, v);
const T = (minute: number) => `2026-03-01T09:${String(minute).padStart(2, "0")}:00.000Z`;
const at = (place: string, pos: number, scroll = 900) => ({ scroll, place, pos });

beforeEach(async () => {
  busy = refuses = false;
  set("window", Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => (sent.push(args), refuses ? Promise.reject("busy") : {}) } }));
  await sendPlaces(); // what a test before left
  w.localStorage.clear();
  standAt("a", 0, null);
  came.length = sent.length = 0;
});

test("opening a source at its place is no move, even one near its end that a taller window shows from further up; reading on is one", () => {
  put("moved", T(0));
  standAt("a", 900, "s9.3:0 further up");
  keepSpot("a", at("s9.3:0.03 further up", 1));
  expect(get("moved")).toBe(T(0));
  takePlaces([{ id: "a", at: T(5), pos: 0.5, place: "s5.1:0 other words" }]);
  expect([get("place"), get("pos"), get("moved"), get("scroll")]).toEqual(["s5.1:0 other words", "0.500", T(5), "1"]);
  // Opened later at the place that came: no move either.
  keepSpot("a", at("s5.1:0.02 other words", 0.5));
  expect(get("moved")).toBe(T(5));
  keepSpot("a", at("s6.0:0 on", 0.6));
  expect(get("moved")! > T(5)).toBe(true);
});

test("a long passage read in small steps is a move once they add up", () => {
  put("moved", T(0));
  standAt("a", 900, "3:0 code");
  for (const i of [1, 2, 3]) keepSpot("a", at(`3:${(i * 0.04).toFixed(2)} code`, 0.2));
  expect(get("moved")! > T(0)).toBe(true);
});

test("a move made after a place was taken is the newer one, though the other device's clock runs ahead", () => {
  const ahead = new Date(Date.now() + 5 * 60_000).toISOString();
  takePlaces([{ id: "a", at: ahead, pos: 0.4, place: "4:0 w" }]);
  keepSpot("a", at("6:0 on", 0.6));
  takePlaces([{ id: "a", at: ahead, pos: 0.4, place: "4:0 w" }]);
  expect(get("place")).toBe("6:0 on");
});

test("an older place, and this device's own, change nothing; the top of a source is a place too", () => {
  put("moved", T(1));
  put("place", "3:0 w");
  takePlaces([{ id: "a", at: T(1), pos: 0.7, place: "9:0" }]);
  expect([get("place"), came.length]).toEqual(["3:0 w", 0]);
  takePlaces([{ id: "a", at: T(5), pos: 0 }]);
  expect([get("scroll"), get("pos"), came.length]).toEqual(["0", "0.000", 1]);
  takePlaces(undefined);
});

test("a place kept before they were shared isn't lost to a glance on the other device, but gives way to one further on", () => {
  put("pos", "0.800");
  put("place", "s8.0:0 far");
  takePlaces([{ id: "a", at: T(1), pos: 0.01, place: "1:0 start" }]);
  expect(get("place")).toBe("s8.0:0 far");
  takePlaces([{ id: "a", at: T(2), pos: 0.9, place: "s9.0:0 on" }]);
  expect(get("place")).toBe("s9.0:0 on");
});

test("a place that comes while he types beside the source isn't kept, so it comes again; with it come where he stopped and how far he read", () => {
  const p = { id: "a", at: T(5), pos: 0.5, place: "5:0 w", stopped: 900, read: 700 };
  put("read", "800");
  busy = true;
  takePlaces([p]);
  expect([get("place"), get("moved")]).toEqual([null, null]);
  busy = false;
  takePlaces([p]);
  expect([get("place"), get("stopped"), get("read")]).toEqual(["5:0 w", "900", "800"]);
});

test("a save the library refused is made again the next time he leaves, and once it is in, no more", async () => {
  keepSpot("a", at("2:0 some words", 0.3));
  put("stopped", "420");
  refuses = true;
  await sendPlaces();
  refuses = false;
  await sendPlaces();
  await sendPlaces();
  expect(sent.length).toBe(2);
  expect(sent[1]!.filter((x) => x !== "--json")).toEqual(["place", "a", "--pos", "0.300", "--moved", get("moved")!, "--at", "2:0 some words", "--stopped", "420"]);
});
