// Where he stopped in a source, shared by his Mac and iPhone (D468).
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
const { followTalk, keepSpot, sendPlaces, standAt, takePlaces, takeRefused } = await import("../src/places");
const get = (k: string) => w.localStorage.getItem(`ore.${k}.a`);
const put = (k: string, v: string) => w.localStorage.setItem(`ore.${k}.a`, v);
const T = (minute: number) => `2026-03-01T09:${String(minute).padStart(2, "0")}:00.000Z`;
const at = (place: string | null, pos: number | null, scroll = 900) => ({ scroll, place, pos });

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
  w.localStorage.clear();
  put("pos", "0.800");
  // Back a chapter there, days after that first glance: he moved since, so it counts.
  for (const [minute, pos] of [[1, 0.01], [3, 0.6]] as const) takePlaces([{ id: "a", at: T(minute), pos, place: "s6.0:0 again" }]);
  expect(get("place")).toBe("s6.0:0 again");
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

test("scrolled back up to the title is a move to the top, not to the passage before it", async () => {
  keepSpot("a", at("8:0 far down", 0.8));
  keepSpot("a", at(null, 0.01, 60));
  await sendPlaces();
  expect(sent.at(-1)).not.toContain("--at");
  expect(sent.at(-1)).toContain("0.010");
});

test("a move not saved before the app was shut goes out at the next start", async () => {
  keepSpot("a", at("2:0 w", 0.3));
  expect(w.localStorage.getItem("ore.unsent")).toBe("a");
});

test("a move while a long text is still being drawn, and a glance at a feed post, are kept here only", async () => {
  keepSpot("a", at("s40.2:0 w", null));
  keepSpot("a", at("3:0 w", 0.3), false);
  await sendPlaces();
  expect([get("place"), sent.length]).toEqual(["3:0 w", 0]);
  // Drawn at last, with him still there: a move, on a first opening too.
  w.localStorage.clear();
  standAt("a", 0, null);
  keepSpot("a", at("s40.2:0 w", null));
  keepSpot("a", at("s40.2:0 w", 0.6));
  await sendPlaces();
  expect(sent.length).toBe(1);
});

test("an older place never takes the turn of a newer one the page refused", () => {
  busy = true;
  takePlaces([{ id: "a", at: T(5), pos: 0.5, place: "5:0 w" }]);
  busy = false;
  takePlaces([{ id: "a", at: T(3), pos: 0.2, place: "2:0 w" }]);
  expect(get("place")).toBe(null);
  takeRefused("a");
  expect(get("place")).toBe("5:0 w");
});

test("a place refused as he typed is taken when he leaves, unless he has read on since, though the other clock runs ahead", () => {
  const p = { id: "a", at: new Date(Date.now() + 5 * 60_000).toISOString(), pos: 0.5, place: "5:0 w" };
  for (const readOn of [false, true]) {
    w.localStorage.clear();
    standAt("a", 0, null);
    busy = true;
    takePlaces([p]);
    if (readOn) keepSpot("a", at("7:0 on", 0.7));
    busy = false;
    takeRefused("a");
    expect(get("place")).toBe(readOn ? "7:0 on" : "5:0 w");
  }
});

test("where he scrolled a lecture's transcript in its own box to travels both ways, though the page itself never moved", async () => {
  const page = at("1:0.5 video", 0.2);
  put("moved", T(0));
  standAt("a", 900, page.place);
  keepSpot("a", { ...page, talk: "40:0 dark energy" });
  await sendPlaces();
  expect(sent.at(-1)).toEqual(expect.arrayContaining(["--talk", "40:0 dark energy"]));
  const here = get("moved")!;
  keepSpot("a", { ...page, talk: "40:0.02 dark energy" });
  keepSpot("a", page); // the page saved again, the box as it was
  expect([get("moved"), get("talk")]).toEqual([here, "40:0 dark energy"]);
  takePlaces([{ id: "a", at: new Date(Date.now() + 60_000).toISOString(), pos: 0.4, place: page.place!, talk: "62:0 lambda" }]);
  expect(get("talk")).toBe("62:0 lambda");
  // Play here follows the sound again, and the other device is told.
  followTalk("a");
  await sendPlaces();
  expect(sent.at(-1)).not.toContain("--talk");
  // He never moved the page itself there: it opens at its top, not as far down as the talk was read (Codex's review).
  takePlaces([{ id: "a", at: new Date(Date.now() + 90_000).toISOString(), pos: 0.4, talk: "62:0 lambda" }]);
  expect(get("scroll")).toBe("0");
  followTalk("a");
  keepSpot("a", at(null, 0.3, 0)); // the sound moves the transcript on, the page still at its top
  await sendPlaces();
  expect(sent.at(-1)).toEqual(expect.arrayContaining(["--pos", "0"]));
  // He played on there, so the transcript follows the sound again.
  takePlaces([{ id: "a", at: new Date(Date.now() + 120_000).toISOString(), pos: 0.5, place: page.place! }]);
  expect(get("talk")).toBeFalsy();
});
