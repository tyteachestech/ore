import { expect, test } from "bun:test";
import { closeFeedPost, dropFeedPost, emptyRecent, openFeedPost, feedReads, postDay, screenFeedsIo, feedGroups, markFeedLater, markFeedRead, moveFeed, muteFeedWord, shownPosts, unfollowFeed, unreadPosts, renameFeed, fileFeed, type FeedData, type FeedInfo, type FeedPost } from "../src/feed-actions";
import { History } from "../src/history";
import { createStore } from "../src/store";
import { touches } from "../../../packages/cli/src/answers";
import { wakes } from "../src/ore";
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
    expect(posts.map((p) => p.read)).toEqual(posts.map((p) => disk.get(p.url)!));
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

// F1823
test("Read later on a pick puts on Later only the posts not there yet, in one write; Undo takes those off again (D385)", async () => {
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
  expect(posts.map((p) => p.later)).toEqual([true, undefined, undefined]);
  expect(calls[1]).toEqual(["feed", "later", "--undo", "b", "c"]);
  await markFeedLater(posts[0]!, false, io);
  expect(posts.map((p) => !!p.later)).toEqual([false, false, false]);
  expect(calls[2]).toEqual(["feed", "later", "--undo", "a"]);
});

// D383: each word muted or taken off is its own step. A step that fails or is undone takes back its own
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

// ---- What the Mac's Feed and the iPhone's share (D387): which posts a view lists, leaving a post, a feed's changes.

function steps() {
  const h = new History();
  const said: string[] = [];
  const notify: Notify = (message, kind, undo, redo) => {
    said.push(`${kind ?? "info"}: ${message}`);
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  return { h, said, notify };
}
const post = (url: string, more: Partial<FeedPost> = {}): FeedPost => ({ feed: "f1", url, title: url, read: false, feed_title: "One", ...more });
const info = (url: string, more: Partial<FeedInfo> = {}): FeedInfo => ({ url, title: url, skills: [], followed_at: "2026-11-01T00:00:00Z", ...more });

test("a view lists its posts: Unread leaves read ones out, Later holds only what is on it, and the post being read keeps its row", () => {
  const posts = [post("a"), post("b", { read: true }), post("c", { later: true }), post("d", { read: true, later: true })];
  const urls = (o: Parameters<typeof shownPosts>[1]) => shownPosts(posts, o).map((p) => p.url);
  expect(urls({ view: "recent", show: "unread" })).toEqual(["a"]);
  expect(urls({ view: "recent", show: "all" })).toEqual(["a", "b"]);
  expect(urls({ view: "byfeed", show: "unread", kept: new Set(["b"]) })).toEqual(["a", "b"]);
  expect(urls({ view: "later", show: "unread" })).toEqual(["c", "d"]);
  expect(urls({ view: "recent", show: "unread", reading: "d" })).toEqual(["a", "d"]);
});

test("By feed lists each feed's five newest of what the view shows, in the feeds' order, an empty feed too", () => {
  const feeds = [info("f2"), info("f1")];
  const posts = [...Array.from({ length: 7 }, (_, n) => post(`p${n}`)), post("q", { feed: "f2", read: true })];
  const groups = feedGroups(feeds, shownPosts(posts, { view: "byfeed", show: "unread" }));
  expect(groups.map((g) => [g.feed.url, g.posts.map((p) => p.url)])).toEqual([["f2", []], ["f1", ["p0", "p1", "p2", "p3", "p4"]]]);
  expect(groups.map((g) => g.more)).toEqual([0, 2]);
  const all = feedGroups(feeds, shownPosts(posts, { view: "byfeed", show: "unread" }), new Set(["f1"]))[1]!;
  expect([all.posts.length, all.more]).toEqual([7, 0]);
});

test("leaving a post he highlighted keeps it and says so; one he left untouched is dropped with nothing said", async () => {
  for (const result of ["kept", "dropped"]) {
    const { said, notify } = steps();
    const previews = new Map([["01A", "A post"]]);
    const calls: string[][] = [];
    let kept = 0;
    const closed = await closeFeedPost(previews, "01A", { notify, settle: async () => true, kept: () => void kept++, run: async (...args) => (calls.push(args), { result }) });
    expect(closed).toBe(true);
    expect(calls).toEqual([["feed", "close", "01A"]]);
    expect(previews.size).toBe(0);
    expect(said).toEqual(result === "kept" ? ["info: Kept “A post” in your library"] : []);
    expect(kept).toBe(result === "kept" ? 1 : 0);
  }
});

test("a post opened again while its own close is out opens once that close has landed (F2429)", async () => {
  const { notify } = steps();
  const calls: string[] = [];
  let land = () => {};
  const run = (...args: string[]) => (calls.push(args.join(" ")), args[1] === "close" ? new Promise((ok) => (land = () => ok({ result: "dropped" }))) : Promise.resolve());
  const closed = closeFeedPost(new Map([["01A", "A post"]]), "01A", { notify, settle: async () => true, kept: () => {}, run });
  const open = (id: string) => openFeedPost(async () => (calls.push(`open ${id}`), { id }));
  const opened = open("01A");
  expect(await open("01B")).toEqual({ id: "01B" }); // another post waits for nothing
  await Bun.sleep(1);
  calls.length = 0;
  land();
  expect([await closed, await opened]).toEqual([true, { id: "01A" }]);
  expect(calls).toEqual(["open 01A"]); // again, after the close
});

test("a post that loads late, after he has it open by a second ask, is left open (F2429)", async () => {
  const calls: string[] = [];
  const run = async (...args: string[]) => calls.push(args.join(" "));
  dropFeedPost(new Map([["01A", "A post"]]), "01A", run);
  dropFeedPost(new Map(), "01B", run);
  expect(calls).toEqual(["feed close 01B"]);
});

test("leaving a post whose note has not saved keeps its preview for the next leave; a source that is no preview is left alone", async () => {
  const { notify } = steps();
  const previews = new Map([["01A", "A post"]]);
  const calls: string[][] = [];
  const io = { notify, settle: async () => false, kept: () => {}, run: async (...args: string[]) => (calls.push(args), { result: "dropped" }) };
  expect(await closeFeedPost(previews, "01A", io)).toBe(false);
  expect(await closeFeedPost(previews, "01B", io)).toBe(false);
  expect(calls).toEqual([]);
  expect(previews.get("01A")).toBe("A post");
});

test("leaving a post when the close write fails keeps its preview, so the next leave tries again (F976)", async () => {
  const { said, notify } = steps();
  const previews = new Map([["01A", "A post"]]);
  let fail = true;
  const io = { notify, settle: async () => true, kept: () => {}, run: async () => { if (fail) throw new Error("The disk is busy."); return { result: "dropped" }; } };
  expect(await closeFeedPost(previews, "01A", io)).toBe(false);
  expect(said).toEqual(["error: The disk is busy."]);
  expect(previews.get("01A")).toBe("A post");
  fail = false;
  expect(await closeFeedPost(previews, "01A", io)).toBe(true);
  expect(previews.size).toBe(0);
});

test("Move up twice before the screen draws again moves the feed two places (F977)", async () => {
  const { notify } = steps();
  const feed = (url: string) => ({ url, title: url, skills: [], followed_at: "2026-11-01" }) as FeedInfo;
  // A screen: what get() reads is the data as last drawn, and a set lands only when React draws again.
  const drawn = { current: { feeds: ["A", "B", "C"].map(feed), posts: [], kept: 0 } as FeedData | null };
  const pending: ((d: FeedData | null) => FeedData | null)[] = [];
  const writes: string[] = [];
  const io = screenFeedsIo(drawn, (u) => void pending.push(u), { notify, out: feedReads().writing, run: async (...a: string[]) => void writes.push(a.at(-1)!), read: () => {} });
  const c = drawn.current!.feeds[2]!;
  await moveFeed(c, -1, io);
  await moveFeed(c, -1, io);
  expect(writes.map((w) => JSON.parse(w).join(""))).toEqual(["ACB", "CAB"]);
});

function feedScreen(data: FeedData) {
  const s = steps();
  const calls: string[][] = [];
  let reads = 0;
  const io = {
    notify: s.notify,
    get: () => data,
    set: (update: (d: FeedData) => FeedData) => void (data = update(data)),
    read: () => void reads++,
    run: async (...args: string[]) => (calls.push(args), args[1] === "unfollow" ? { feed: data.feeds[0] ?? info("f1"), at: 0 } : null),
  };
  return { ...s, calls, io, data: () => data, reads: () => reads };
}

test("Unfollow takes the feed and its posts off the screen, and Undo puts both back where they were", async () => {
  const f = feedScreen({ feeds: [info("f1", { title: "One" }), info("f2")], posts: [post("a"), post("b", { feed: "f2" }), post("c")], kept: 0 });
  await unfollowFeed(f.data().feeds[0]!, f.io);
  expect(f.data().feeds.map((x) => x.url)).toEqual(["f2"]);
  expect(f.data().posts.map((p) => p.url)).toEqual(["b"]);
  expect(f.calls[0]).toEqual(["feed", "unfollow", "f1"]);
  f.h.undo(); await tick();
  expect(f.data().feeds.map((x) => x.url)).toEqual(["f1", "f2"]);
  expect(f.data().posts.map((p) => p.url).sort()).toEqual(["a", "b", "c"]);
  expect(f.calls[1]!.slice(0, 2)).toEqual(["feed", "restore"]);
});

test("Unfollow leaves what he kept for Later on the screen, and Undo after a new read shows each post once (F2455)", async () => {
  const f = feedScreen({ feeds: [info("f1")], posts: [post("a"), post("b", { later: true })], kept: 0 });
  await unfollowFeed(f.data().feeds[0]!, f.io);
  expect(f.data().posts.map((p) => p.url)).toEqual(["b"]);
  f.io.set((d) => ({ ...d, posts: d.posts.map((p) => ({ ...p })) })); // the read that follows the save
  f.h.undo(); await tick();
  expect(f.data().posts.map((p) => p.url)).toEqual(["a", "b"]);
});

// F1757
for (const held of ["library", "refresh"]) test(`a late Feed read keeps the order saved from cached posts (${held})`, async () => {
  const { notify, h } = steps();
  const reads = feedReads();
  const initial = { feeds: [info("a"), info("b"), info("c")], posts: [post("one", { feed: "a" })], kept: 0 };
  const now = { current: null as FeedData | null };
  const old = pendingFeed<FeedData>();
  const writes: string[][] = [];
  let disk = initial;
  const draw = (data: FeedData) => void (now.current = data);
  const io = screenFeedsIo(now, () => {}, {
    notify, out: reads.writing, read: () => {},
    run: async (...args) => {
      const urls: string[] = JSON.parse(args[2]!);
      writes.push(urls);
      disk = { ...disk, feeds: urls.map((url) => info(url)) };
    },
  });
  let fresh = false;
  const run = async (...args: string[]) => args.includes("--cached") ? initial : fresh ? disk : old.promise;
  if (held === "refresh") draw(initial);
  const pending = reads.load(run, draw, held === "refresh" ? () => old.promise : undefined);
  await tick();
  await moveFeed(initial.feeds[1]!, -1, io);
  fresh = true;
  old.resolve(initial);
  await pending;
  expect(now.current?.feeds.map((f) => f.url)).toEqual(["b", "a", "c"]);
  await moveFeed(initial.feeds[2]!, -1, io);
  expect(writes).toEqual([["b", "a", "c"], ["b", "c", "a"]]);
  h.undo(); await tick();
  expect(writes[2]).toEqual(["b", "a", "c"]);
});

test("a feed moved up is saved as the feeds' whole order, with Undo", async () => {
  const f = feedScreen({ feeds: [info("f1"), info("f2"), info("f3")], posts: [], kept: 0 });
  await moveFeed(f.data().feeds[2]!, -1, f.io);
  expect(f.data().feeds.map((x) => x.url)).toEqual(["f1", "f3", "f2"]);
  expect(f.calls).toEqual([["feed", "arrange", JSON.stringify(["f1", "f3", "f2"])]]);
  f.h.undo(); await tick();
  expect(f.data().feeds.map((x) => x.url)).toEqual(["f1", "f2", "f3"]);
  // The first feed has nowhere to go up to.
  await moveFeed(f.data().feeds[0]!, -1, f.io);
  expect(f.calls).toHaveLength(2);
});

// A post's day is its calendar day where he is, not hours since: a post from last night is Yesterday this morning (F988).
test("a post's day counts calendar days, not 24-hour spans (F988)", () => {
  const now = new Date(2026, 10, 30, 8, 0); // Nov 30, 08:00 local
  const at = (d: number, h: number) => new Date(2026, 10, d, h, 0).toISOString();
  expect(postDay(at(30, 7), now.getTime())).toBe("Today");
  expect(postDay(at(29, 23), now.getTime())).toBe("Yesterday");
  expect(postDay(at(29, 9), now.getTime())).toBe("Yesterday");
  expect(postDay(at(28, 22), now.getTime())).not.toMatch(/Today|Yesterday/);
});

test("a post from another year says which (F2898)", () => {
  const now = new Date(2027, 9, 25, 8, 0).getTime();
  expect(postDay("2026-12-22T15:00:00.000Z", now)).toContain("2026");
  expect(postDay("2027-02-22T15:00:00.000Z", now)).not.toContain("2027");
});

// A feed that gives only a day writes it as midnight in London ("2026-07-17T00:00:00+00:00", jvns.ca): that is the
// day itself, not the evening before in California, where the Feed said Jul 16 over a post the Reader dated Jul 17
// (F2297, learning week).
test("a post dated a day at midnight UTC shows that day west of London", () => {
  const was = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  try {
    const now = new Date(2026, 11, 28, 8, 0).getTime(); // Dec 28, 08:00 in California
    expect(postDay("2026-07-17T00:00:00.000Z", now)).toBe(new Date(2026, 6, 17).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    expect(postDay("2026-12-28T00:00:00.000Z", now)).toBe("Today");
    expect(postDay("2026-12-27T00:00:00.000Z", now)).toBe("Yesterday");
    // A real time still counts where he is: 06:00 in London is the night before here.
    expect(postDay("2026-12-28T06:00:00.000Z", now)).toBe("Yesterday");
  } finally {
    process.env.TZ = was;
  }
});

test("a read of the Feed that left before a mark never draws over it: it is asked again once the mark is written (real-use round 13)", async () => {
  // The Later journey failed once in CI: a read set off by closing a post answered after "Remove from Later" was
  // shown, and put the post back on Later for good.
  const disk = { later: true };
  const g = feedReads();
  let land!: () => void;
  const fetches: (() => void)[] = [];
  const fetch = () => new Promise<{ later: boolean }>((r) => {
    const seen = { ...disk };
    fetches.push(() => r(seen));
  });
  const reading = g.read(fetch);
  await tick();
  // He takes it off Later while that read is out: shown at once, the write still on its way.
  const write = new Promise<void>((r) => (land = () => ((disk.later = false), r())));
  g.writing(write);
  fetches[0]!();
  await tick();
  expect(fetches).toHaveLength(1);
  land();
  await write;
  await tick();
  expect(fetches).toHaveLength(2);
  fetches[1]!();
  expect(await reading).toEqual({ later: false });
});

test("an empty Recent says where the posts went: read, kept as sources, or none; Later posts are not Recent's (real-use round 18)", () => {
  const post = (over: Partial<FeedPost> = {}) => ({ url: "https://a.example/p", feed: "https://a.example/feed", title: "P", feed_title: "A", read: true, ...over }) as FeedPost;
  expect(emptyRecent({ feeds: [], posts: [], kept: 3 }, "all")).toBe("kept");
  expect(emptyRecent({ feeds: [], posts: [], kept: 3 }, "unread")).toBe("kept");
  expect(emptyRecent({ feeds: [], posts: [], kept: 0 }, "all")).toBe("none");
  expect(emptyRecent({ feeds: [], posts: [post()], kept: 1 }, "unread")).toBe("read");
  // One kept and the rest on Later: his posts are not all in his sources, and Show all would show nothing.
  expect(emptyRecent({ feeds: [], posts: [post({ later: true })], kept: 1 }, "unread")).toBe("none");
  // A feed it couldn't reach, on a train: it can't know there are none, and the feed's own line says why.
  expect(emptyRecent({ feeds: [{ url: "https://a.example/feed", title: "A", skills: [], error: "Couldn’t reach a.example" } as unknown as FeedInfo], posts: [], kept: 0 }, "all")).toBe("unknown");
});

function pendingFeed<T>() {
  let resolve!: (d: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
const issue = (title: string): FeedData => ({ feeds: [], posts: [{ url: "post", title, feed_title: "News", feed: "feed", read: false }], kept: 0 });

test("a delayed saved Feed never replaces current posts or a mark and an empty cache never claims there are no posts", async () => {
  for (const when of ["first", "last", "marked", "empty", "missing", "broken"]) {
    const reads = feedReads();
    const stored = pendingFeed<FeedData | null>();
    const disk = pendingFeed<FeedData>();
    const shown: string[] = [];
    const pending = reads.load((...args: string[]) => args.includes("--cached") ? stored.promise : disk.promise,
      (d: FeedData) => shown.push(d.posts[0]?.title ?? "empty"));
    await tick();
    if (when === "marked") reads.writing(Promise.resolve());
    if (when === "last") disk.resolve(issue("current"));
    await tick();
    if (when === "broken") stored.reject(new Error("unreadable"));
    else stored.resolve(when === "missing" ? null : when === "empty" ? { posts: [], feeds: [], kept: 0 } : issue("saved"));
    await tick();
    expect(shown).toEqual(when === "last" ? ["current"] : when === "first" ? ["saved"] : []);
    disk.resolve(issue("current"));
    await pending;
    expect(shown).toEqual(when === "first" ? ["saved", "current"] : ["current"]);
  }
});

// F2235
test("saved posts still show when a second read starts before they come back, while the check is out", async () => {
  const reads = feedReads();
  const stored = pendingFeed<FeedData | null>();
  const disk = pendingFeed<FeedData>();
  const shown: string[] = [];
  const draw = (d: FeedData) => shown.push(d.posts[0]?.title ?? "empty");
  const run = (...args: string[]) => args.includes("--cached") ? stored.promise : disk.promise;
  const first = reads.load(run, draw);
  await tick();
  // The library changed (an import landed): the Feed reads again, and both reads wait on the same slow check.
  const second = reads.load(run, draw);
  await tick();
  stored.resolve(issue("saved"));
  await tick();
  expect(shown).toEqual(["saved"]);
  disk.resolve(issue("current"));
  await Promise.all([first, second]);
  expect(shown.at(-1)).toBe("current");
});

test("a late Feed read or failure cannot replace the newer check or a newer local read", async () => {
  for (const check of [true, false]) for (const fail of [true, false]) {
    const reads = feedReads();
    const first = pendingFeed<FeedData>();
    const shown: string[] = [];
    const draw = (d: FeedData) => shown.push(d.posts[0]!.title);
    const pending = reads.load((...args: string[]) => args.includes("--cached") ? Promise.resolve(null) : first.promise, draw);
    await tick();
    await reads.load(async () => issue("current"), draw, check ? async () => issue("current") : undefined);
    if (fail) first.reject(new Error("old failure"));
    else first.resolve(issue("old"));
    expect(await pending).toBeUndefined();
    expect(shown).toEqual(["current"]);
  }
});

// F1623
test("a new mark while waiting for the previous Feed write must reach disk before a read starts", async () => {
  const reads = feedReads();
  const a = pendingFeed<void>(), b = pendingFeed<void>();
  reads.writing(a.promise);
  let onDisk = false;
  const pending = reads.read(async () => onDisk);
  reads.writing(b.promise);
  a.resolve();
  await tick();
  onDisk = true;
  b.resolve();
  expect(await pending).toBe(true);
});

// F1767. A library change can keep a post on either device while the sites are being checked.
test("a delayed Feed check cannot bring back a post kept during the check", async () => {
  const reads = feedReads();
  const downloaded = pendingFeed<FeedData>();
  const shown: string[][] = [];
  const draw = (d: FeedData) => shown.push(d.posts.map((p) => p.title));
  const kept = { feeds: [], posts: [], kept: 1 };
  let checks = 0, rereads = 0;
  const checking = reads.load(async () => {
    rereads++;
    return { ...kept, posts: [post("new")] };
  }, draw, () => {
    checks++;
    return downloaded.promise;
  });
  await tick();
  await reads.load(async () => kept, draw);
  expect(shown).toEqual([[]]);
  downloaded.resolve(issue("kept"));
  await checking;
  expect(shown).toEqual([[], ["new"]]);
  expect([checks, rereads]).toEqual([1, 1]);
});

// F2170
test("a save that never answers holds the Feed's next read only so long, then the read goes ahead; one that answers is still waited for", async () => {
  const reads = feedReads(30, createStore());
  reads.writing(new Promise(() => {}));
  const order: string[] = [];
  let answer!: () => void;
  reads.writing(new Promise<void>((r) => (answer = r)).then(() => void order.push("saved")));
  const read = reads.read(async () => (order.push("read"), "posts"));
  answer();
  expect(await Promise.race([read, new Promise((r) => setTimeout(() => r("held"), 1000))])).toBe("posts");
  expect(order).toEqual(["saved", "read"]);
});

test("a Feed read out while a post is kept from the Reader beside it is asked again once that saved; one opened meanwhile waits for it", async () => {
  // Feed's split view: the post open in the Reader beside the list is kept as a source (`feed keep`, import-actions.ts).
  const store = createStore();
  const reads = feedReads(undefined, store);
  const disk = { preview: true };
  const fetches: (() => void)[] = [];
  const fetch = () => new Promise<{ preview: boolean }>((r) => { const seen = { ...disk }; fetches.push(() => r(seen)); });
  const reading = reads.read(fetch);
  await tick();
  let land!: () => void;
  const keep = ["feed", "keep", "p1", "--if-doc", "v1"];
  expect(wakes(touches(keep))).toBe(false);
  void store.writing(touches(keep), new Promise<void>((r) => (land = () => ((disk.preview = false), r()))));
  fetches[0]!();
  await tick();
  expect(fetches).toHaveLength(1);
  // A read the Feed starts while the keep still saves waits for it.
  const second = feedReads(undefined, store).read(fetch);
  await tick();
  expect(fetches).toHaveLength(1);
  land();
  await tick();
  await tick();
  expect(fetches).toHaveLength(3);
  fetches[1]!();
  fetches[2]!();
  expect(await reading).toEqual({ preview: false });
  expect(await second).toEqual({ preview: false });
});

test("every Feed write a screen makes counts on the Feed's key; reads and a check of the sites count nothing", () => {
  for (const sub of ["unfollow", "restore", "arrange", "set", "read", "unread", "later", "open", "close", "keep", "unkeep"]) expect([sub, touches(["feed", sub, "x"])]).toEqual([sub, ["feed"]]);
  for (const args of [["feed"], ["feed", "--cached"], ["feed", "--refresh"], ["feed", "find", "https://a.example"], ["feed", "follow", "https://a.example"], ["feed", "import", "a.opml"]]) expect(touches(args)).toEqual([]);
});

test("a Feed read out when a highlight beside it kept the post is asked again: the Reader says the Feed changed", async () => {
  const store = createStore();
  const reads = feedReads(undefined, store);
  const fetches: ((v: string) => void)[] = [];
  const reading = reads.read(() => new Promise<string>((r) => fetches.push(r)));
  await tick();
  void store.writing(["feed"], Promise.resolve()); // Reader.tsx markKept
  await tick();
  fetches[0]!("preview");
  await tick();
  expect(fetches).toHaveLength(2);
  fetches[1]!("kept");
  expect(await reading).toBe("kept");
});

test("Mark all read takes one feed's posts or the older ones, and leaves those read already and those on Later", () => {
  const posts = [post("new", { feed: "a" }), post("read", { feed: "a", read: true }), post("kept", { feed: "a", later: true }), post("old", { feed: "b" }), post("older", { feed: "a" })];
  const urls = (o?: Parameters<typeof unreadPosts>[1]) => unreadPosts(posts, o).map((p) => p.url);
  expect(urls()).toEqual(["new", "old", "older"]);
  expect(urls({ feed: "a" })).toEqual(["new", "older"]);
  expect(urls({ than: posts[0]! })).toEqual(["old", "older"]);
});

test("a renamed feed has its new name on its posts too, and Undo gives both the old one", async () => {
  const f = feedScreen({ feeds: [info("f1")], posts: [post("p", { feed: "f1" })], kept: 0 });
  const was = f.data().feeds[0]!.title, names = () => [f.data().feeds[0]!.title, f.data().posts[0]!.feed_title];
  await renameFeed(f.data().feeds[0]!, "  My   feed ", f.io);
  expect(names()).toEqual(["My feed", "My feed"]);
  f.h.undo(); await tick();
  expect(names()).toEqual([was, was]);
  expect(f.calls).toEqual([["feed", "set", "f1", "--name=My feed"], ["feed", "set", "f1", `--name=${was}`]]);
  await renameFeed(f.data().feeds[0]!, "   ", f.io);
  expect(f.calls).toHaveLength(2);
});

test("a feed's skills change at once, and Undo writes the old ones, none as none", async () => {
  const f = feedScreen({ feeds: [{ ...info("f1"), skills: [] }], posts: [], kept: 0 });
  await fileFeed(f.data().feeds[0]!, ["ai", "writing"], f.io);
  expect(f.data().feeds[0]!.skills).toEqual(["ai", "writing"]);
  f.h.undo(); await tick();
  expect(f.data().feeds[0]!.skills).toEqual([]);
  expect(f.calls).toEqual([["feed", "set", "f1", "--skill=ai", "--skill=writing"], ["feed", "set", "f1", "--skill="]]);
});
