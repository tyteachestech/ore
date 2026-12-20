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
    const read = store.reader().begin(["sources/b"]);
    void store.writing(["sources/a"], new Promise(() => {}));
    expect(read.lands()).toBe(true);
    // The lists are made of every row: theirs is stopped.
    const lists = store.reader().begin(["sources"]);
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

describe("the lists' own changes", () => {
  test("an Undo that fails after its archive saved reads the row again; a first write that fails reads nothing", async () => {
    const store = createStore();
    const reads: string[][] = [];
    let fail = false;
    const run = async (...args: string[]): Promise<unknown> => {
      if (args[0] === "ls") return reads.push(args), args.includes("--ids") ? [] : { items: [], unavailable: [] };
      if (fail) throw new Error("offline");
    };
    const io = {
      store,
      ore: run as never,
      items: () => {}, archived: () => {}, error: () => {},
    };
    const l = sourceLists(io);
    let undo!: () => Promise<unknown>;
    const notify = ((_: string, _k: unknown, inverse?: () => Promise<unknown>) => ((inverse && (undo = inverse)), () => {})) as never;
    await l.listChange(notify, { message: "Archived", key: "a", sources: ["a"], write: (on) => run("archive", "a", ...(on ? [] : ["--undo"])) });
    await settle();
    expect(reads).toEqual([["ls", "--ids", "a"]]);
    fail = true;
    await undo().catch(() => {});
    await settle();
    expect(reads).toEqual([["ls", "--ids", "a"], ["ls", "--ids", "a"]]);
    reads.length = 0;
    expect(await l.listChange(notify, { message: "Archived", key: "b", sources: ["b"], write: () => run("archive", "b") })).toBe(false);
    await settle();
    expect(reads).toEqual([]);
  });
});

test("a write out a moment holds a read back; only one out past HUNG lets it go", async () => {
  const { HUNG } = await import("../src/reads");
  const store = createStore();
  const asked: string[][] = [];
  store.follow("sources", (keys) => asked.push(keys));
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const undo = later<void>();
    void store.writing(["sources/a"], undo.p);
    now += HUNG - 1000;
    await store.writing(["sources/a"], Promise.resolve());
    await settle();
    expect(asked).toEqual([]);
    undo.done();
    await settle();
    expect(asked).toEqual([["sources/a"]]);
    // A write that never answers: once it has been out `HUNG`, a later one's read goes ahead.
    void store.writing(["sources/b"], new Promise(() => {}));
    now += HUNG;
    await store.writing(["sources/b"], Promise.resolve());
    await settle();
    expect(asked).toEqual([["sources/a"], ["sources/b"]]);
  } finally {
    Date.now = realNow;
  }
});

test("a first read waits for writes asked meanwhile, but never past HUNG from when it began", async () => {
  const store = createStore();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    void store.writing(["questions"], new Promise(() => {}));
    let done = false;
    void store.landed(["questions"], 50).then(() => (done = true));
    // A new write every 30 ms, each one younger than the wait: the read still goes ahead at 50 ms.
    for (let t = 0; t < 4 && !done; t++) {
      now += 30;
      void store.writing(["questions"], new Promise(() => {}));
      await new Promise((r) => setTimeout(r, 35));
    }
    expect(done).toBe(true);
  } finally {
    Date.now = realNow;
  }
});

test("a source read begun during a queued skill Undo cannot put the removed skill back", async () => {
  const store = createStore();
  let finishFirst!: () => void, finishSecond!: () => void;
  const first = store.writing(["sources/a"], new Promise<void>((r) => { finishFirst = r; }));
  const second = store.writing(["sources/a"], new Promise<void>((r) => { finishSecond = r; }));
  finishFirst(); await first;
  // The first landing starts a read while the second Undo is still waiting for its reply.
  const read = store.reader().begin(["sources/a"]);
  let skills = ["learning", "teaching"];
  const stale = ["learning", "teaching", "ai"];
  // The Reader reads this way (`unchanged`): the skills he set stay while any filing was out.
  if (read.unchanged()) skills = stale;
  finishSecond(); await second;
  expect(skills).toEqual(["learning", "teaching"]);
  expect(read.unchanged()).toBe(false);
  expect(store.reader().begin(["sources/a"]).unchanged()).toBe(true);
});
