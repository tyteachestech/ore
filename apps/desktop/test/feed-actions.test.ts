import { expect, test } from "bun:test";
import { markFeedLater, markFeedRead, muteFeedWord } from "../src/feed-actions";
import { History } from "../src/history";
import type { Notify } from "../src/util";

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
function feed(states: boolean[]) {
  let posts = states.map((read, n) => ({ url: `post-${n}`, read }));
  const disk = posts.map((p) => ({ ...p }));
  const calls: string[][] = [];
  const h = new History();
  const notify: Notify = (message, kind, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  return {
    h, calls, disk, shown: () => posts.map((p) => p.read),
    mark: (on: boolean) => markFeedRead(posts, on, {
      notify,
      show: (update) => { posts = update(posts); },
      run: async (...args) => {
        calls.push(args);
        for (const p of disk) if (args.slice(2).includes(p.url)) p.read = args[1] === "read";
      },
    }),
  };
}

for (const on of [true, false]) {
  test(`Undo of Mark ${on ? "read" : "unread"} restores each selected post's own state`, async () => {
    const f = feed([true, false]);
    await f.mark(on);
    expect(f.shown()).toEqual([on, on]);
    f.h.undo(); await tick();
    expect(f.disk.map((p) => p.read)).toEqual([true, false]);
    expect(f.shown()).toEqual([true, false]);
    f.h.redo(); await tick();
    expect(f.disk.map((p) => p.read)).toEqual([on, on]);
  });
}


test("Mark read with nothing to change adds no write or Undo step", async () => {
  const f = feed([true, true]);
  await f.mark(true);
  expect(f.calls).toEqual([]);
  expect(f.h.canUndo).toBe(false);
});

test("Mark read and Undo on unread posts still change the whole selection", async () => {
  const f = feed([false, false]);
  await f.mark(true);
  expect(f.calls[0]).toEqual(["feed", "read", "post-0", "post-1"]);
  f.h.undo(); await tick();
  expect(f.disk.map((p) => p.read)).toEqual([false, false]);
});

for (const scenario of ["undo", "rollback", "overlapping selection"] as const) {
  test(`failed Mark read preserves saved predecessors and newer fields: ${scenario} (feeds-04)`, async () => {
    let posts = [{ url: "race-a", read: false }, { url: "race-b", read: false }];
    const disk = new Map(posts.map((p) => [p.url, p.read]));
    const h = new History();
    const notify: Notify = (message, kind, undo, redo) => {
      const step = { message, undo: undo!, redo };
      if (undo) h.push(step);
      return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
    };
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const mark = (on: boolean, urls = ["race-a"]) => markFeedRead(posts.filter((p) => urls.includes(p.url)), on, {
      notify, show: (update) => { posts = update(posts); },
      run: async (...args) => {
        if (++calls === 1) { await gate; throw new Error("save failed"); }
        for (const url of args.slice(2)) disk.set(url, args[1] === "read");
      },
    });
    const first = mark(true, scenario === "overlapping selection" ? ["race-a", "race-b"] : undefined);
    const second = mark(false);
    const third = scenario === "rollback" ? mark(true) : Promise.resolve(true);
    release();
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    await third; await tick();
    if (scenario === "undo") { h.undo(); await tick(); }
    expect(posts.map((p) => p.read)).toEqual(scenario === "rollback" ? [true, false] : [false, false]);
    expect(posts.map((p) => p.read)).toEqual(posts.map((p) => disk.get(p.url)));
    if (scenario === "undo") { h.redo(); await tick(); expect(disk.get("race-a")).toBe(false); }
  });
}

test("Undo restores mixed saved read states after a failed predecessor (feeds-04)", async () => {
  let posts = [{ url: "mixed-a", read: false }, { url: "mixed-b", read: true }];
  const disk = new Map(posts.map((p) => [p.url, p.read]));
  const h = new History();
  const notify: Notify = (message, kind, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let calls = 0;
  const io = {
    notify, show: (update: (value: typeof posts) => typeof posts) => { posts = update(posts); },
    run: async (...args: string[]) => {
      if (++calls === 1) { await gate; throw new Error("save failed"); }
      for (const url of args.slice(2)) disk.set(url, args[1] === "read");
    },
  };
  const first = markFeedRead(posts[0]!, true, io);
  const second = markFeedRead(posts, false, io);
  release();
  await Promise.all([first, second]);
  h.undo(); await tick();
  expect(posts.map((p) => p.read)).toEqual([false, true]);
  expect([...disk.values()]).toEqual([false, true]);
  h.redo(); await tick();
  expect(posts.map((p) => p.read)).toEqual([false, false]);
  expect([...disk.values()]).toEqual([false, false]);
});

test("Read later on a pick puts on Later only the posts not there yet, in one write; Undo takes those off again (D-new-feed-later)", async () => {
  let posts = [{ url: "a", read: false, later: true as boolean | undefined }, { url: "b", read: false, later: undefined }, { url: "c", read: true, later: undefined }];
  const calls: string[][] = [];
  const h = new History();
  const notify: Notify = (message, kind, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  const io = { notify, show: (update: (p: typeof posts) => typeof posts) => { posts = update(posts); }, run: async (...args: string[]) => void calls.push(args) };
  await markFeedLater(posts, true, io);
  expect(posts.map((p) => !!p.later)).toEqual([true, true, true]);
  expect(posts.map((p) => p.read)).toEqual([false, false, true]);
  expect(calls).toEqual([["feed", "later", "b", "c"]]);
  h.undo(); await tick();
  expect(posts.map((p) => !!p.later)).toEqual([true, false, false]);
  expect(calls[1]).toEqual(["feed", "later", "--undo", "b", "c"]);
  await markFeedLater(posts[0]!, false, io);
  expect(posts.map((p) => !!p.later)).toEqual([false, false, false]);
  expect(calls[2]).toEqual(["feed", "later", "--undo", "a"]);
});

// D-new-feed-mute: each word muted or taken off is its own step. A step that fails or is undone takes back its own
// word only, and every write saves the list as the screen has it then.
function muting(start: string[], failing: number[] = []) {
  let words = [...start];
  let disk = [...start];
  const h = new History();
  const notify: Notify = (message, kind, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let calls = 0;
  const mute = (word: string, on: boolean) => muteFeedWord({ url: "feed-a", title: "Feed A" }, word, on, {
    notify,
    words: () => words,
    show: (update) => { words = update(words); },
    run: async (...args) => {
      const n = ++calls;
      if (n === 1) await gate;
      if (failing.includes(n)) throw new Error("save failed");
      disk = args.slice(3).map((a) => a.replace(/^--mute=/, "")).filter(Boolean);
    },
  });
  return { h, mute, release, shown: () => words, saved: () => disk };
}

test("a mute whose save fails takes back only its own word: one added meanwhile stays on screen and is saved", async () => {
  const f = muting(["roundup"], [1]);
  const first = f.mute("sponsored", true);
  const second = f.mute("giveaway", true);
  expect(f.shown()).toEqual(["roundup", "sponsored", "giveaway"]);
  f.release();
  expect(await first).toBe(false);
  expect(await second).toBe(true);
  await tick();
  expect(f.shown()).toEqual(["roundup", "giveaway"]);
  expect(f.saved()).toEqual(["roundup", "giveaway"]);
});

test("Undo of a mute takes off that word and leaves a later one; Undo of an unmute puts the word back where it was", async () => {
  const f = muting(["a", "b", "c"]);
  f.release();
  await f.mute("x", true);
  await f.mute("y", true);
  f.h.undo(); await tick(); // y
  f.h.undo(); await tick(); // x
  expect(f.saved()).toEqual(["a", "b", "c"]);
  f.h.redo(); await tick();
  expect(f.saved()).toEqual(["a", "b", "c", "x"]);
  await f.mute("b", false);
  expect(f.saved()).toEqual(["a", "c", "x"]);
  f.h.undo(); await tick();
  expect(f.shown()).toEqual(["a", "b", "c", "x"]);
  expect(f.saved()).toEqual(["a", "b", "c", "x"]);
  // Clearing the last word sends the empty flag that clears the list.
  const one = muting(["only"]);
  one.release();
  await one.mute("only", false);
  expect(one.saved()).toEqual([]);
});
