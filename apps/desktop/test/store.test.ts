import { describe, expect, test } from "bun:test";
import { createStore } from "../src/store";
import { sourceLists } from "../src/source-rows";
import { touches } from "../../../packages/cli/src/answers";
import type { Item } from "../src/ore";

const settle = () => new Promise<void>((ok) => setTimeout(ok, 0));
const later = <T,>() => {
  let done!: (v: T) => void;
  return { p: new Promise<T>((ok) => (done = ok)), done };
};

// Story 21 (spec #835): every screen agrees about a source just changed. The lists and the Reader each kept their
// own guard on reads, so a list read begun before the Reader's rename saved could land after it, with the old title.
describe("the lists and a write from another screen", () => {
  const lists = () => {
    const store = createStore();
    const row = (title: string) => ({ id: "a", title, skills: [], status: "reading" }) as unknown as Item;
    let disk = row("Old");
    let items: Item[] = [];
    const reads: { args: string[]; at: ReturnType<typeof later<unknown>> }[] = [];
    const io = {
      store,
      ore: (<T,>(...args: string[]) => {
        const at = later<unknown>();
        reads.push({ args, at });
        return at.p as Promise<T>;
      }) as never,
      items: (v: Item[] | ((b: Item[] | null) => Item[])) => void (items = typeof v === "function" ? v(items) : v),
      archived: () => {},
      error: () => {},
    };
    const l = sourceLists(io);
    const answer = (i: number) => {
      const { args, at } = reads[i]!;
      const rows = args.includes("--ids") ? [structuredClone(disk)] : { items: [structuredClone(disk)], unavailable: [] };
      at.done(rows);
    };
    return { store, l, reads, answer, rename: (t: string) => (disk = row(t)), shown: () => items.map((i) => i.title) };
  };

  test("a list read begun before the rename saved never lands its old title", async () => {
    const s = lists();
    const full = s.l.refresh();
    // The Reader renames it: its `ore edit` counts against the row's keys in the window's store (ore.ts).
    const save = later<void>();
    const write = s.store.writing(touches(["edit", "a", "--title", "New"]), save.p);
    s.answer(0);
    await full;
    expect(s.shown()).toEqual([]);
    s.rename("New");
    save.done();
    await write;
    await settle();
    // Once it settled, the lists read again: whole, as the read it stopped was whole.
    expect(s.reads.map((r) => r.args)).toEqual([["ls", "--all"], ["ls", "--all"]]);
    s.answer(1);
    await settle();
    expect(s.shown()).toEqual(["New"]);
  });

  test("a write to one row, once the lists are current, reads that row", async () => {
    const s = lists();
    const full = s.l.refresh();
    s.answer(0);
    await full;
    s.rename("Pinned");
    await s.store.writing(touches(["pin", "a"]), Promise.resolve());
    await settle();
    expect(s.reads.map((r) => r.args)).toEqual([["ls", "--all"], ["ls", "--ids", "a"]]);
    s.answer(1);
    await settle();
    expect(s.shown()).toEqual(["Pinned"]);
  });

  test("a write that failed reads nothing again", async () => {
    const s = lists();
    const full = s.l.refresh();
    s.answer(0);
    await full;
    await s.store.writing(touches(["status", "a", "done"]), Promise.reject(new Error("offline"))).catch(() => {});
    await settle();
    expect(s.reads).toHaveLength(1);
  });

  test("a write to another screen's answer leaves the lists alone", async () => {
    const s = lists();
    const full = s.l.refresh();
    s.answer(0);
    await full;
    await s.store.writing(touches(["goal", "20"]), Promise.resolve());
    await settle();
    expect(s.reads).toHaveLength(1);
  });
});

describe("the store's rule", () => {
  test("a read waits for none of another row's writes", () => {
    const store = createStore();
    const read = store.reader(["sources/b"]).begin();
    void store.writing(["sources/a"], new Promise(() => {}));
    expect(read.lands()).toBe(true);
    // The lists are made of every row: theirs is stopped.
    const lists = store.reader(["sources"]).begin();
    void store.writing(["sources/a"], new Promise(() => {}));
    expect(lists.lands()).toBe(false);
  });

  test("an Undo pressed while its action saved: one read, after both", async () => {
    const store = createStore();
    const asked: string[][] = [];
    store.follow("sources", (keys) => asked.push(keys));
    const archive = later<void>();
    const undo = later<void>();
    void store.writing(["sources/a"], archive.p);
    void store.writing(["sources/a"], undo.p);
    archive.done();
    await settle();
    expect(asked).toEqual([]);
    undo.done();
    await settle();
    expect(asked).toEqual([["sources/a"]]);
  });
});
