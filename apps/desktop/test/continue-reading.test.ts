import { expect, test } from "bun:test";
import { continueReading, jumpBack, timeLeft } from "../src/Home";
import { fitOf } from "../src/Thumb";
import type { Item, Skill } from "../src/ore";

const item = (id: string, title: string, opened_at?: string): Item =>
  ({ id, title, type: "article", dir: `/lib/${id}`, captured_at: "2026-10-01T00:00:00.000Z", status: "reading", skills: [], opened_at }) as unknown as Item;

test("Continue reading lists what he opened last first, from the files, with nothing remembered on this Mac", () => {
  // `ore ls` lists by title; the files say when each was last opened.
  const items = [item("a", "A beginner's guide", "2026-11-01T09:00:00.000Z"), item("b", "Budgeting by values", "2026-11-07T09:00:00.000Z"), item("c", "Crafting interpreters"), item("d", "Distributed systems", "2026-11-05T09:00:00.000Z")];
  expect(continueReading(items).map((i) => i.id)).toEqual(["b", "d", "a", "c"]);
});

test("the source he read last is first, though he opened another after it, and whichever device he read it on", () => {
  // Month rehearsal, thinker M18: the Mac put what it had opened itself above the book he read on the iPhone last night.
  const was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => (k === "ore.moved.a" ? "2026-11-07T09:05:00.000Z" : null) } });
  const items = [item("a", "A", "2026-11-07T09:00:00.000Z"), item("b", "B", "2026-11-07T09:03:00.000Z"), item("c", "C", "2026-11-05T09:00:00.000Z")];
  try {
    expect(continueReading(items).map((i) => i.id)).toEqual(["a", "b", "c"]);
    // Two lessons of one course begun: the course stands at the one he read last.
    const lessons = items.slice(0, 2).map((i, n) => ({ ...i, course: { id: "k", title: "K", part: n + 1 } }) as Item);
    expect(continueReading(lessons).map((i) => i.id)).toEqual(["a"]);
  } finally {
    if (was) Object.defineProperty(globalThis, "localStorage", was);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test("a source just added and not opened yet joins the list by when it was added, newest on top; an old unread one stays out", () => {
  // Tyler, 2026-11-13: an episode he had just shared was nowhere on Home, which listed only what he had opened.
  const now = Date.parse("2026-11-13T02:00:00.000Z");
  const added = (id: string, captured_at: string): Item => ({ ...item(id, id), status: "inbox", captured_at }) as Item;
  const items = [item("read", "Reading", "2026-11-12T09:00:00.000Z"), added("new", "2026-11-13T01:00:00.000Z"), added("older", "2026-11-10T01:00:00.000Z"), added("stale", "2026-10-20T01:00:00.000Z"), item("long", "Long ago", "2026-11-01T09:00:00.000Z")];
  expect(continueReading(items, now).map((i) => i.id)).toEqual(["new", "read", "older", "long"]);
});

test("a course just added shows once, as its first lesson, until he opens one (month rehearsal)", () => {
  // Six talks waited and Home had nothing to read: only a single source counted as new.
  const now = Date.parse("2026-12-25T12:00:00Z");
  const lesson = (part: number, more: object = {}) => ({ ...item(`l${part}`, `Lesson ${part}`), status: "inbox", captured_at: `2026-12-25T08:0${part}:00Z`, course: { id: "c", title: "Stories", part }, ...more }) as Item;
  const course = [lesson(3), lesson(1), lesson(2)];
  expect(continueReading(course, now).map((i) => i.id)).toEqual(["l1"]);
  // One opened, on this Mac or another: the course is being read, and shows once.
  expect(continueReading(course, now).map((i) => i.id)).toEqual(["l1"]);
  expect(continueReading([lesson(1, { status: "done", opened_at: "2026-12-25T09:00:00Z" }), lesson(2, { status: "reading", opened_at: "2026-12-25T10:00:00Z" }), lesson(3)], now).map((i) => i.id)).toEqual(["l2"]);
  // Sources that came in yesterday stand under a course read today, whose next lesson came in long ago.
  const old = [lesson(1, { status: "done", opened_at: "2026-12-25T11:00:00Z" }), lesson(2, { captured_at: "2026-11-01T08:00:00Z" })];
  const fresh = { ...item("new", "New"), status: "inbox", captured_at: "2026-12-24T09:00:00Z" } as Item;
  expect(continueReading([fresh, ...old], now).map((i) => i.id)).toEqual(["l2", "new"]);
  // The last lesson he opened is done, and this device never opened it (the iPhone, after a talk read on the Mac): the
  // next one still shows (month rehearsal, course M38).
  expect(continueReading([lesson(1, { status: "done", opened_at: "2026-12-25T09:00:00Z" }), lesson(2), lesson(3)], now).map((i) => i.id)).toEqual(["l2"]);
  // Added long ago and never opened, it stays in To read, as a single source does.
  expect(continueReading(course.map((l) => ({ ...l, captured_at: "2026-11-01T00:00:00Z" })), now)).toEqual([]);
});

// D341: under the title, how long is left of a source.
test("a row says how long is left from where he is, and a new source its whole length", () => {
  expect(timeLeft({ words: 2300, type: "article" }, 0.4)).toBe("6 min left");
  expect(timeLeft({ words: 2300, type: "article" }, 0, true)).toBe("10 min");
  // A video or a talk is heard at the pace it was spoken, slower than reading.
  expect(timeLeft({ words: 13_500, type: "youtube" }, 0.2)).toBe("1 h 12 min left");
  expect(timeLeft({ words: 9000, type: "article", video: "https://youtu.be/x" }, 0)).toBe("1 h left");
  // Never "0 min left", and nothing for a source with no text to count.
  expect(timeLeft({ words: 40, type: "article" }, 0.9)).toBe("1 min left");
  // At its end, what is left is to finish it: the questions the iPhone left to the Mac wait there (month rehearsal, maker M22).
  expect(timeLeft({ words: 4000, type: "article" }, 1)).toBe("Ready to finish");
  expect(timeLeft({ type: "article" }, 0)).toBeNull();
  // A paper's list of references is not reading left to do.
  expect(timeLeft({ words: 9200, ends: 0.75, type: "article" }, 0.5)).toBe("10 min left");
  expect(timeLeft({ words: 9200, ends: 0.75, type: "article" }, 0.76)).toBe("Ready to finish");
  expect(timeLeft({ words: 0, type: "pdf" }, 0)).toBeNull();
});

test("a picture sits in the wide box by its own shape: wide fills, a page shows its top, a cover is whole (F432)", () => {
  expect(fitOf("article", 1200, 630)).toBe("fill");
  expect(fitOf("youtube", 320, 180)).toBe("fill");
  expect(fitOf("pdf", 1280, 720)).toBe("fill"); // slides
  expect(fitOf("pdf", 612, 792)).toBe("top");
  expect(fitOf("article", 600, 1700)).toBe("top"); // a tall capture
  expect(fitOf("epub", 400, 600)).toBe("whole");
  expect(fitOf("article", 600, 600)).toBe("whole"); // a show's art
});

test("Jump back in: his pins in his order, then what he last opened, without today's reading or what is put away", () => {
  const at = (id: string, day: number, more: object = {}) => ({ ...item(id, id, `2026-11-${10 + day}T09:00:00.000Z`), ...more }) as Item;
  const items = [
    at("a", 9), at("b", 8), at("c", 7), at("today", 6), at("parked", 5, { skills: ["old"] }),
    at("pin2", 1, { pinned_at: "2026-11-02T00:00:00.000Z", status: "done" }), at("pin1", 2, { pinned_at: "2026-11-01T00:00:00.000Z" }),
    at("gone", 4, { pinned_at: "2026-11-01T00:00:00.000Z", archived_at: "2026-11-03T00:00:00.000Z" }),
  ];
  const skills = [{ id: "old", name: "Old", archived: true }] as unknown as Skill[];
  const list = (all: Item[], most = 6) => jumpBack(all, continueReading(all), skills, "today", most).map((i) => i.id);
  expect(list(items)).toEqual(["pin1", "pin2", "a", "b", "c"]);
  // Many pins never hide what he just opened; with nothing else to show they take every row.
  const pins = [1, 2, 3, 4, 5, 6, 7].map((n) => at(`p${n}`, 0, { pinned_at: `2026-10-0${n}T00:00:00.000Z` }));
  expect(list([...pins, at("a", 9), at("b", 8), at("c", 7)])).toEqual(["p1", "p2", "p3", "p4", "a", "b"]);
  expect(list(pins)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);
});
