import { expect, test } from "bun:test";
import { readerSource } from "../src/reader-source";
import { createStore } from "../src/store";
import { touches } from "../../../packages/cli/src/answers";
import type { Doc } from "../src/ore";

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const book = (over: Partial<Doc> = {}) => ({
  id: "book", body: "First chapter", title: "Book", skills: ["science"], captured_at: new Date().toISOString(), ...over,
}) as Doc;
const highlight = (id: string, note: string) => ({ id, note, status: "open", intent: "keep", anchor: null } as NonNullable<Doc["annotations"]>[number]);

function screen(recheck = async () => {}, store = createStore()) {
  let doc: Doc | null = null;
  let error: string | null = null;
  let reloads = 0, changes = 0, landed = 0;
  const messages: string[] = [], calls: string[][] = [], restored: string[] = [], merged: [boolean, number][] = [];
  const waits: { resolve: (d: unknown) => void; fail: (e: Error) => void }[] = [];
  const drafts = new Map<string, { was: string; note: string }>();
  const source = readerSource({
    store,
    recheck,
    run: async <T,>(...args: string[]) => {
      calls.push(args);
      if (args[0] === "opened") return undefined as T;
      return new Promise<unknown>((resolve, fail) => waits.push({ resolve, fail })) as Promise<T>;
    },
    highlights: {
      reading: () => landed,
      read: (_, again, since) => { merged.push([again, since!]); },
      setNote: async (id, note) => { restored.push(id + "=" + note); },
    },
    drafts,
    show: (apply) => { doc = apply(doc); },
    error: (e) => { error = e; },
    giveUp: () => messages.push("gave up"),
    first: () => messages.push("first"),
  });
  const open = (id = "book", tries = 0) => source.open(id, {
    changed: () => changes++,
    reload: () => reloads++,
    warn: (why) => messages.push(why),
  }, tries);
  return { source, store, open, calls, drafts, restored, merged, messages,
    land: () => landed++, doc: () => doc, error: () => error, reloads: () => reloads, changes: () => changes,
    answer: async (i: number, value: unknown) => {
      if (value instanceof Error) waits[i]!.fail(value);
      else waits[i]!.resolve(value);
      await tick();
    },
  };
}

test("leaving before the read starts or before its answer never opens or marks a source", async () => {
  const s = screen();
  s.open()(); // Strict mode mounts and discards the first effect.
  const leave = s.open();
  await tick();
  expect(s.calls).toEqual([["show", "book", "--annotations"]]);
  leave();
  await s.answer(0, book());
  expect(s.doc()).toBeNull();
  expect(s.calls.filter((c) => c[0] === "opened")).toHaveLength(0);
  expect(s.merged).toEqual([]);
});

test("a successful return clears an opening error and only the latest read can affect the document", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, new Error("The library is busy."));
  expect(s.error()).toContain("busy");
  s.open();
  await tick();
  s.open();
  await tick();
  await s.answer(2, book());
  await s.answer(1, new Error("no item matches book"));
  expect(s.doc()?.body).toBe("First chapter");
  expect(s.error()).toBeNull();
  expect(s.messages).toEqual(["first"]);
  expect(s.calls.filter((c) => c[0] === "opened")).toHaveLength(1);
});

test("keep the skills and highlight saves that cross a read, recover drafts only against their original notes", async () => {
  const s = screen();
  s.drafts.set("a", { was: "same", note: "restored" });
  s.drafts.set("b", { was: "older", note: "keep draft" });
  const initial = book({ annotations: [highlight("a", "same"), highlight("b", "changed")] });
  s.open();
  await tick();
  await s.answer(0, initial);
  s.open();
  await tick();
  s.land();
  await s.store.writing(["sources/book"], Promise.resolve());
  await s.answer(1, { ...initial, skills: ["stale"] });
  expect(s.doc()?.skills).toEqual(["science"]);
  expect(s.restored).toEqual(["a=restored"]);
  expect(s.merged).toEqual([[false, 0], [true, 0]]);
  expect(s.calls.filter((c) => c[0] === "opened")).toHaveLength(1);
  // The write read its row again (a filing from anywhere shows here); it answers with nothing new.
  expect(s.calls.at(-1)).toEqual(["ls", "--ids", "book"]);
  await s.answer(2, []);
  s.open();
  await tick();
  await s.answer(3, { ...initial, body: "New chapter" });
  expect(s.reloads()).toBe(1);
  expect(s.merged).toHaveLength(2);
});

test("a failed reread leaves the open page, reports unreadable text once and distinguishes a removed source", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, book({ preview: "https://example.org/post" }));
  expect(s.calls.filter((c) => c[0] === "opened")).toHaveLength(0);
  for (const i of [1, 2]) {
    s.open();
    await tick();
    await s.answer(i, new Error("doc.md can’t be read"));
    expect(s.error()).toBeNull();
  }
  expect(s.messages.filter((m) => m.includes("last read"))).toHaveLength(1);
  s.open();
  await tick();
  await s.answer(3, new Error("no item matches book"));
  expect(s.error()).toContain("no longer");
});

// F1634
test("check only the open source for prequestions and discard a check overtaken by a fresh read", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, book());
  const old = s.source.check("book");
  expect(s.calls.at(-1)).toEqual(["ls", "--ids", "book"]);
  s.open();
  await tick();
  await s.answer(2, book({ skills: ["new"] }));
  await s.answer(1, [book({ skills: ["old"], prequestions: [{ q: "Late?" }] })]);
  await old;
  expect(s.doc()?.skills).toEqual(["new"]);
  expect(s.doc()?.prequestions).toBeUndefined();
  const current = s.source.check("book");
  await s.answer(3, [book({ skills: ["fresh"], prequestions: [{ q: "Now?" }] })]);
  await current;
  expect(s.doc()?.prequestions).toEqual([{ q: "Now?" }]);
  expect(s.doc()?.skills).toEqual(["fresh"]);
});

test("Try again checks the folder once before reopening, even when another wake follows", async () => {
  let scanned = 0;
  const s = screen(async () => { scanned++; });
  s.open();
  await tick();
  expect(scanned).toBe(0);
  await s.answer(0, new Error("still downloading"));
  s.open("book", 1);
  await tick();
  expect(scanned).toBe(1);
  await s.answer(1, book());
  s.open("book", 1);
  await tick();
  await s.answer(2, book());
  expect(scanned).toBe(1);
  expect(s.doc()?.body).toBe("First chapter");
});

// Story 21 (spec #835): the lists and the Reader agree about the source open in it. Filed from the lists (or the
// terminal's `ore`, or another window) while it is open, the Reader showed the skills it had read when it opened.
test("an author typed while the page reads again after a rename stays on screen (month rehearsal, mind M33)", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, book({ title: "Renamed", author: "Deans for Impact" }));
  s.open();
  await tick();
  await s.store.writing(["sources/book"], Promise.resolve());
  await s.answer(1, book({ title: "Renamed" })); // asked before the author was saved
  expect(s.doc()?.author).toBe("Deans for Impact");
  // The row, read once the write lands, is what counts: here another screen's rename.
  await s.answer(2, [book({ title: "Again", author: "Deans for Impact" })]);
  expect(s.doc()).toMatchObject({ title: "Again", author: "Deans for Impact" });
});

test("a filing saved from another screen while the source is open shows in the Reader once it lands", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, book());
  expect(s.doc()?.skills).toEqual(["science"]);
  await s.store.writing(touches(["edit", "book", "--skills", "art"]), Promise.resolve());
  await tick();
  expect(s.calls.at(-1)).toEqual(["ls", "--ids", "book"]);
  await s.answer(1, [{ ...book(), skills: ["art"], enriched_at: "2026-12-01" }]);
  expect(s.doc()?.skills).toEqual(["art"]);
  // Another source's write reads nothing here.
  const before = s.calls.length;
  await s.store.writing(touches(["edit", "other", "--skills", "art"]), Promise.resolve());
  await tick();
  expect(s.calls).toHaveLength(before);
});

test("a course's filing reaches its open lesson, and a filing that saves while the Reader reads again is read after", async () => {
  const s = screen();
  s.open();
  await tick();
  await s.answer(0, book());
  // A course set from the lists touches every row (`sources`): the open lesson reads its row again.
  await s.store.writing(touches(["course", "set", "c1", "--skills", "art"]), Promise.resolve());
  await tick();
  expect(s.calls.at(-1)).toEqual(["ls", "--ids", "book"]);
  await s.answer(1, [{ ...book(), skills: ["art"] }]);
  expect(s.doc()?.skills).toEqual(["art"]);
  // A wake reads it again; a filing from the lists saves while that read is out.
  s.open();
  await tick();
  await s.store.writing(touches(["edit", "book", "--skills", "music"]), Promise.resolve());
  await tick();
  await s.answer(3, [{ ...book(), skills: ["music"] }]);
  await s.answer(2, book({ skills: ["art"] }));
  expect(s.doc()?.skills).toEqual(["music"]);
});
