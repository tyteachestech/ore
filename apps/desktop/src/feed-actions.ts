import { HUNG } from "./reads";
import { store as windowStore, type Store } from "./store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { allOrNone, change, type Change } from "./change";
import { ore, opt, rereadLocal, type FeedData } from "./ore";
import { unfile } from "./Skills";
import { count, errorText, inQuotes, singleFlight, useLibraryChanges, type Notify } from "./util";

type Io<T> = {
  notify: Notify;
  out?: Change["out"];
  run: (...args: string[]) => Promise<unknown>;
  show: (update: (posts: T[]) => T[]) => void;
};

/** One mark (read, or on Later) set on one post or a selection, with one history step. Kept outside the screen so
 *  mixed selections and their writes can be exercised through the same action as Feed's menus and shortcuts. */
function mark<T extends { url: string }>(post: T | T[], on: boolean, io: Io<T>, m: {
  name: string;
  is: (p: T) => boolean;
  set: (p: T, on: boolean) => T;
  message: (on: boolean, what: string) => string;
  args: (on: boolean) => string[];
}): Promise<boolean> {
  // Posts already in the requested state are not part of this change or its inverse.
  const urls = new Set((Array.isArray(post) ? post : [post]).filter((p) => m.is(p) !== on).map((p) => p.url));
  if (!urls.size) return Promise.resolve(true);
  const field = (url: string) => `feed ${m.name} ${url}`;
  const values = [...urls].map((url) => ({ field: field(url), before: !on, after: on }));
  return change(io.notify, {
    out: io.out,
    values,
    key: [...urls].map(field),
    message: m.message(on, urls.size > 1 ? ` ${urls.size} posts` : ""),
    show: (v, owned) => {
      const states = new Map(values.filter((value) => !owned || owned.includes(value.field)).map((value) => [value.field, v ? value.after : value.before]));
      io.show((posts) => posts.map((p) => states.has(field(p.url)) ? m.set(p, states.get(field(p.url))!) : p));
    },
    write: (v) => allOrNone([true, false].flatMap((was) => {
      const group = [...urls].filter((_, i) => values[i]!.before === was);
      if (!group.length) return [];
      return [(forward: boolean) => io.run("feed", ...m.args(forward ? on : was), ...group)];
    }), v),
  });
}

export const markFeedRead = <T extends { url: string; read: boolean }>(post: T | T[], on: boolean, io: Io<T>): Promise<boolean> => mark(post, on, io, {
  name: "post",
  is: (p) => p.read,
  set: (p, read) => ({ ...p, read }),
  message: (read, what) => (read ? `Marked${what} read` : `Marked${what} unread`),
  args: (read) => [read ? "read" : "unread"],
});

/** Puts posts on Later, or takes them off (D385). */
export const markFeedLater = <T extends { url: string; later?: boolean }>(post: T | T[], on: boolean, io: Io<T>): Promise<boolean> => mark(post, on, io, {
  name: "later",
  is: (p) => !!p.later,
  set: (p, later) => ({ ...p, later: later || undefined }),
  message: (later, what) => (later ? `Kept${what || " it"} for later` : `Took${what || " it"} off Later`),
  args: (later) => (later ? ["later"] : ["later", "--undo"]),
});

/** The unread posts of Recent and By feed, newest first, that one press marks read: every one, one feed's (`feed`),
 *  or only those older than a post (`than`). A post on Later is his to get to, so it is never among them. */
export const unreadPosts = (posts: FeedPost[], { feed, than }: { feed?: string; than?: FeedPost } = {}) =>
  (than ? posts.slice(posts.findIndex((p) => p.url === than.url) + 1) : posts).filter((p) => !p.read && !p.later && (!feed || p.feed === feed));

/** One word muted in a feed, or taken off it (D383): one history step. The step knows only its own
 *  word, as a skill refiled does (`unfile`): shown, undone or put back after a failed save, it adds or takes off
 *  that word in the list as it is then, so a word muted meanwhile stays. Every write saves the list the screen
 *  has at that moment (`words`), never a list remembered from when the step was made. */
export function muteFeedWord(feed: { url: string; title: string }, word: string, on: boolean, io: {
  notify: Notify;
  out?: Change["out"];
  run: (...args: string[]) => Promise<unknown>;
  /** The feed's muted words as the screen has them now. */
  words: () => string[];
  /** Puts a new list on screen at once: `words` gives it back from then on. */
  show: (update: (words: string[]) => string[]) => void;
  /** Once saved: read the posts again, since which titles a word hides is the library's to say. */
  settled?: () => void;
}): Promise<boolean> {
  const same = (w: string) => w.toLowerCase() === word.toLowerCase();
  // Where a word taken off sat, so Undo puts it back there.
  const at = io.words().findIndex(same);
  const put = (muted: boolean) => io.show((now) => {
    if (!muted) return now.filter((w) => !same(w));
    if (now.some(same)) return now;
    return on || at < 0 ? [...now, word] : [...now.slice(0, at), word, ...now.slice(at)];
  });
  return change(io.notify, {
    out: io.out,
    message: on ? `Muted “${word}” in ${feed.title}` : `Unmuted “${word}” in ${feed.title}`,
    key: feed.url,
    show: (v) => put(v === on),
    // An empty flag clears the list.
    write: () => io.run("feed", "set", feed.url, ...(io.words().length ? io.words() : [""]).map((w) => `--mute=${w}`)),
    settled: io.settled,
  });
}

/** Keeps a read of the Feed from drawing over a mark made while it was out (read, Later): a read set off by closing
 *  a post answered after "Remove from Later" was shown and put the post back for good (real-use round 13, a row in findings.md).
 *  change() reports every write as soon as it shows, even Undo and a move still waiting its turn. Every write to the
 *  Feed counts under `feed` in the window's store (store.ts), whichever screen made it (the Reader beside the Feed
 *  keeps its post): a read waits for those writes, at most `wait`, and asks again if another came meanwhile. */
export function feedReads(wait = HUNG, store: Store = windowStore) {
  let writeVersion = 0;
  let readVersion = 0;
  let haveCurrent = false;
  /** A mark can join the queue while a previous one is still being saved: the store's count is checked after waiting. */
  async function read<T>(fetch: (again: boolean) => Promise<T>, accept?: (value: T) => void, checking = false): Promise<T> {
    for (let again = false; ; again = true) {
      await store.landed(["feed"], wait);
      const asked = store.reader().begin(["feed"]);
      const readsAtStart = readVersion;
      const d = await fetch(again);
      // A library change can keep a post while a site check is out. Read the
      // downloaded posts against that library once more without checking the sites again.
      if (asked.lands() && (!checking || readsAtStart === readVersion)) {
        accept?.(d);
        return d;
      }
    }
  }
  return {
    writing: (write: Promise<unknown>) => {
      writeVersion++;
      void store.writing(["feed"], write);
    },
    read,
    /** On opening, already downloaded posts can show before the check for newly kept sources.
     *  A missing or damaged catalog can wait for the real answer. A successful check of the sites
     *  also supersedes any local read started before those new posts were saved. */
    async load(run: (...args: string[]) => Promise<FeedData | null>, show: (d: FeedData) => void, check?: () => Promise<FeedData>) {
      const id = check ? readVersion : ++readVersion;
      if (!check && id === 1 && !writeVersion) {
        // Shown until the first current read lands, even when another read has started since (the library changed
        // while the sites are checked): only that read's answer replaces them (F2235).
        void run("feed", "--cached").then((d) => {
          if (!haveCurrent && !writeVersion && d?.posts.length) show(d);
        }).catch(() => {});
      }
      let shown: FeedData | undefined;
      try {
        await read((again) => check && !again ? check() : run("feed"), (d) => {
          if (!check && id !== readVersion) return;
          if (!d) throw new Error("Couldn’t read the Feed.");
          if (check) readVersion++;
          haveCurrent = true;
          show(d);
          shown = d;
        }, !!check);
        return shown;
      } catch (e) {
        if (check || id === readVersion) throw e;
        return undefined;
      }
    },
  };
}

// ---- The Feed's data and what it does, once for the Mac (`Feed.tsx`) and the iPhone (`phone/Feed.tsx`,
// D387). A device keeps how he asks (keys, hover and right-click; swipes, long presses and sheets).

export type { FeedData };
export type FeedPost = FeedData["posts"][number];
export type FeedInfo = FeedData["feeds"][number];

/** Later (Readwise Reader's Later): the posts he kept to read when he has the time. They leave Recent and By feed,
 *  and stay here past the two weeks until he keeps one as a source or takes it off (D385). */
export type FeedViewId = "recent" | "byfeed" | "later";
export const FEED_VIEWS: Record<FeedViewId, string> = { recent: "Recent", byfeed: "By feed", later: "Later" };
export type FeedShow = "unread" | "all";
/** The By feed view lists each feed's newest posts, so one busy feed never buries the rest. */
export const PER_GROUP = 5;
/** Feeds are checked when the Feed opens, at most this often (and every few hours from the Mac's App). */
export const FEED_STALE_MS = 30 * 60_000;
export const feedIsStale = (d: FeedData, now = Date.now()) => d.feeds.some((f) => !f.checked_at || now - Date.parse(f.checked_at) > FEED_STALE_MS);

/** Read this device’s posts on open or wake. Only a screen still here can
 *  start a check of the sites. Repeated taps share one retry and its feedback. */
export function useFeedRead(tick: number, notify: Notify, mac?: { teaching: () => void; checkError: (error: string | null) => void }) {
  const [data, setData] = useState<FeedData | null>(null);
  const now = useRef(data);
  now.current = data;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [reads] = useState(feedReads);
  const screen = useRef({ notify, mac });
  screen.current = { notify, mac };
  const read = useCallback(async () => {
    try {
      const d = await reads.load(ore, setData);
      if (!d) return null;
      setLoadError(null);
      if (d.teaching) screen.current.mac?.teaching();
      return d;
    } catch (e) {
      setLoadError(errorText(e));
      return null;
    }
  }, [reads]);
  // A pull, wake or Check for new posts joins the same request. On the Mac a
  // failed check keeps its inline retry. On the phone it appears in a toast.
  const check = useMemo(() => singleFlight(async () => {
    setChecking(true);
    try {
      const d = await reads.load(ore, setData, () => ore<FeedData>("feed", "--refresh"));
      setLoadError(null);
      screen.current.mac?.checkError(null);
      if (d?.teaching) screen.current.mac?.teaching();
    } catch (e) {
      if (screen.current.mac) screen.current.mac.checkError(errorText(e));
      else screen.current.notify(errorText(e), "error");
    } finally {
      setChecking(false);
    }
  }), [reads]);
  const changes = useLibraryChanges();
  // A write to the Feed from any screen (a post kept beside it) reads it again once saved.
  useEffect(() => windowStore.follow("feed", () => void read()), [read]);
  useEffect(() => {
    let here = true;
    queueMicrotask(() => {
      if (here) void read().then((d) => {
        if (here && d && feedIsStale(d)) void check();
      });
    });
    return () => { here = false; };
  }, [read, check, tick, changes]);
  const [trying, setTrying] = useState(false);
  const retryRead = useMemo(() => singleFlight(async () => {
    setTrying(true);
    try {
      // The phone stops automatically retrying files with an unchanged stamp.
      await rereadLocal();
      await read();
    } catch (e) {
      setLoadError((error) => error && errorText(e));
    } finally {
      setTrying(false);
    }
  }), [read]);
  // Every optimistic edit belongs to the same read guard, including its Undo.
  const io = screenFeedsIo(now, setData, { notify, run: ore, out: reads.writing, read: () => void read() });
  const marks: Io<FeedPost> = { ...io, show: (update) => io.set((d) => ({ ...d, posts: update(d.posts) })) };
  const setMute = (f: FeedInfo, word: string, on: boolean) => muteFeedWord(f, word, on, {
    ...io,
    words: () => io.get()?.feeds.find((x) => x.url === f.url)?.mute ?? [],
    show: (update) => io.set((d) => ({ ...d, feeds: d.feeds.map((x) => x.url === f.url ? { ...x, mute: update(x.mute ?? []) } : x) })),
    settled: io.read,
  });
  return { data, setData, loadError, check, checking, trying, retryRead, feedsIo: io, marks, setMute };
}

/** A post's day, as its row says it: calendar days where he is, so last night's post is Yesterday this morning (F988). */
export const postDay = (iso?: string, now = Date.now()) => {
  if (!iso) return "";
  // Midnight in London is how a feed that gives only a day writes it (jvns.ca's "2026-07-17T00:00:00+00:00"): that
  // day, not the evening before west of London (F2297).
  const day0 = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?(?:Z|\+00:00))?$/.exec(iso);
  const d = day0 ? new Date(Number(day0[1]), Number(day0[2]) - 1, Number(day0[3])) : new Date(iso);
  const day = (t: Date) => Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400_000;
  const days = day(new Date(now)) - day(d);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() !== new Date(now).getFullYear() && { year: "numeric" }) });
};

/** The posts a view lists. A post on Later is in Later only, read or not; `kept` are posts read while he is on the
 *  Feed, which stay in Unread until he leaves it; the post open now (`reading`) keeps its row wherever he marks it from. */
export const shownPosts = (posts: FeedPost[], { view, show, kept, reading }: { view: FeedViewId; show: FeedShow; kept?: ReadonlySet<string>; reading?: string | null }) =>
  posts.filter((p) => p.url === reading || (view === "later" ? !!p.later : !p.later && (show === "all" || !p.read || !!kept?.has(p.url))));

/** By feed: each feed, in his order, with its newest shown posts; all of them for a feed he opened (`whole`). `more`:
 *  how many it holds back. */
export const feedGroups = (feeds: FeedInfo[], shown: FeedPost[], whole?: ReadonlySet<string>) => feeds.map((f) => {
  const posts = shown.filter((p) => p.feed === f.url);
  const listed = whole?.has(f.url) ? posts : posts.slice(0, PER_GROUP);
  return { feed: f, posts: listed, more: posts.length - listed.length };
});

/** A feed picked in Search: By feed, all its posts, its name at the top. `at` is a new object for each pick, landed on
 *  once, also when a post closes and the Feed is drawn again. */
const landed = new WeakSet<object>();
export function useFeedLanding(at: { url: string } | null | undefined, ready: boolean, land: (url: string) => void) {
  useEffect(() => {
    if (!at || !ready || landed.has(at)) return;
    landed.add(at);
    land(at.url);
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-feed="${CSS.escape(at.url)}"]`)?.scrollIntoView({ block: "start" })));
  });
}

/** Leaving a post opened from the Feed (`previews`: the previews open, by id, with their titles): kept as a source if
 *  he highlighted or wrote in it, and said so; else dropped. Its note's last save lands first: one that failed keeps
 *  the preview and its draft, and leaving again retries. True once it is closed. */
export function closeFeedPost(...args: Parameters<typeof closeNow>): Promise<boolean> {
  return going(args[1], closeNow(...args));
}

/** The posts being closed, by id. */
const closing = new Map<string, Promise<unknown>>();
function going<T>(id: string, close: Promise<T>): Promise<T> {
  closing.set(id, close);
  void close.finally(() => closing.get(id) === close && closing.delete(id));
  return close;
}

/** Opens a post, again once its own close has landed if that was out: its files went from under the reader, and a
 *  note in it had nowhere to save. */
export async function openFeedPost<T extends { id: string }>(open: () => Promise<T>): Promise<T> {
  const out = new Map(closing);
  const post = await open();
  const close = out.get(post.id) ?? closing.get(post.id);
  return close ? close.then(open) : post;
}

/** A post that loaded after he had gone elsewhere goes, unless he has it open by another ask. */
export function dropFeedPost(previews: Map<string, string>, id: string, run: (...args: string[]) => Promise<unknown>) {
  if (!previews.has(id)) void going(id, run("feed", "close", id).catch(() => {}));
}

async function closeNow(previews: Map<string, string>, id: string, io: { notify: Notify; run: (...args: string[]) => Promise<unknown>; settle: (id: string) => Promise<boolean>; /** It became a source: the lists read again. */ kept: () => void }): Promise<boolean> {
  const title = previews.get(id);
  if (title === undefined) return false;
  previews.delete(id);
  try {
    if (!(await io.settle(id))) return previews.set(id, title), false;
    const r = (await io.run("feed", "close", id)) as { result: string };
    if (r.result === "kept") {
      io.notify(`Kept ${inQuotes(title)} in your library`);
      io.kept();
    }
    return true;
  } catch (e) {
    // Still a preview: the next leave tries again, as one whose note has not saved does.
    previews.set(id, title);
    io.notify(errorText(e), "error");
    return false;
  }
}

/** What a change to the feeds themselves needs of its screen: the data it shows, and a read of it again. */
type FeedsIo = { notify: Notify; out?: Change["out"]; run: (...args: string[]) => Promise<unknown>; get: () => FeedData | null; set: (update: (d: FeedData) => FeedData) => void; read: () => void };

/** Unfollow, with Undo: back, it is only this feed and its posts that return, where they were; what he has marked
 *  read, renamed or reordered since stays as it is. */
export function unfollowFeed(f: FeedInfo, io: FeedsIo): Promise<boolean> {
  const before = io.get();
  if (!before) return Promise.resolve(false);
  let was: { feed: FeedInfo; at: number } | undefined;
  return change(io.notify, {
    out: io.out,
    message: `Unfollowed ${f.title}`,
    show: (on) =>
      io.set((d) => {
        // What he kept for Later stays, as the library keeps it (D385).
        if (on) return { ...d, feeds: d.feeds.filter((x) => x.url !== f.url), posts: d.posts.filter((p) => p.feed !== f.url || p.later) };
        if (d.feeds.some((x) => x.url === f.url)) return d;
        const at = before.feeds.findIndex((x) => x.url === f.url);
        const posts = before.posts.flatMap((p) => d.posts.find((x) => x.url === p.url) ?? (p.feed === f.url ? [p] : []));
        return { ...d, feeds: [...d.feeds.slice(0, at), f, ...d.feeds.slice(at)], posts: [...posts, ...d.posts.filter((p) => !posts.includes(p))] };
      }),
    write: async (on) => (on ? (was = (await io.run("feed", "unfollow", f.url)) as { feed: FeedInfo; at: number }) : was && io.run("feed", "restore", JSON.stringify(was.feed), "--at", String(was.at))),
    settled: io.read,
  });
}

/** A screen's FeedsIo. A change shows in what get() reads at once, before React draws it, so a second step
 *  pressed before the next draw starts from the first (Move up twice moves two places). */
export function screenFeedsIo(now: { current: FeedData | null }, setData: (update: (d: FeedData | null) => FeedData | null) => void, io: Required<Pick<FeedsIo, "notify" | "run" | "read" | "out">>): FeedsIo {
  return {
    ...io,
    get: () => now.current,
    set: (update) => {
      if (now.current) now.current = update(now.current);
      setData((d) => d && update(d));
    },
  };
}

/** A feed's own name for him, on its header and its posts' rows. False when the write failed (a toast said why), so
 *  the field keeps what he typed. */
export function renameFeed(f: FeedInfo, typed: string, io: FeedsIo): Promise<boolean> {
  const t = typed.replace(/\s+/g, " ").trim(), before = f.title;
  if (!t || t === before) return Promise.resolve(true);
  const put = (name: string) => io.set((d) => ({ ...d, feeds: d.feeds.map((x) => (x.url === f.url ? { ...x, title: name } : x)), posts: d.posts.map((p) => (p.feed === f.url ? { ...p, feed_title: name } : p)) }));
  return change(io.notify, { out: io.out, message: `Renamed to “${t}”`, kind: "quiet", key: f.url, show: (on) => put(on ? t : before), write: (on) => io.run("feed", "set", f.url, opt("name", on ? t : before)) });
}

/** The skills a feed's kept posts are filed under. */
export function fileFeed(f: FeedInfo, next: string[], io: FeedsIo): Promise<boolean> {
  const before = f.skills;
  const put = (s: (now: string[]) => string[]) => io.set((d) => ({ ...d, feeds: d.feeds.map((x) => (x.url === f.url ? { ...x, skills: s(x.skills) } : x)) }));
  const flags = (to: string[]) => (to.length ? to.map((k) => opt("skill", k)) : [opt("skill", "")]);
  let refused = false;
  return change(io.notify, {
    out: io.out,
    message: `Changed the skills for ${f.title}`,
    kind: "quiet",
    key: f.url,
    // Undo and Redo show the list their write saves. A write that failed takes only its own skills back:
    // another change he made meanwhile stays.
    show: (on) => {
      const [to, from] = on ? [next, before] : [before, next];
      const back = refused;
      refused = false;
      put((now) => (back ? unfile(now, from, to) : to));
    },
    write: (on) => io.run("feed", "set", f.url, ...flags(on ? next : before)).catch((e) => ((refused = true), Promise.reject(e))),
  });
}

/** The feeds in a new order (By feed), saved whole. */
export function arrangeFeeds(next: FeedInfo[], io: FeedsIo): Promise<boolean> {
  const before = io.get()?.feeds ?? [];
  return change(io.notify, {
    out: io.out,
    message: "Reordered feeds",
    kind: "quiet",
    key: "feeds order",
    show: (on) => io.set((d) => ({ ...d, feeds: on ? next : before })),
    write: (on) => io.run("feed", "arrange", JSON.stringify((on ? next : before).map((x) => x.url))),
  });
}

/** Move up or Move down on a feed; at an end of the list there is nowhere to go, and nothing is written. */
export function moveFeed(f: FeedInfo, by: -1 | 1, io: FeedsIo): Promise<boolean> {
  const feeds = io.get()?.feeds ?? [];
  const i = feeds.findIndex((x) => x.url === f.url);
  if (i < 0 || i + by < 0 || i + by >= feeds.length) return Promise.resolve(false);
  const next = [...feeds];
  [next[i], next[i + by]] = [next[i + by]!, next[i]!];
  return arrangeFeeds(next, io);
}

/** What a feed has, so he can tell a link really is a feed before and after following it. */
export type FoundFeed = { url: string; title: string; posts: number; newest?: string; /** What he calls it, when he follows it already. */ following?: string };
export const feedProof = (f: FoundFeed) =>
  !f.posts ? "no posts yet" : `${count(f.posts, "post")}${f.newest ? `, newest ${postDay(f.newest).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}` : ""}`;

/** What an empty Recent says, for the Mac and the iPhone: every post read (he can show them all), the posts kept
 *  as sources (real-use round 18: it said the feed had none), no posts at all, or nothing when a feed that couldn't
 *  be reached may have some (its own line says so). Posts on Later are not Recent's. */
export function emptyRecent(data: FeedData, show: FeedShow): "read" | "kept" | "unknown" | "none" {
  if (show === "unread" && data.posts.some((p) => !p.later)) return "read";
  if (data.kept && !data.posts.length) return "kept";
  return data.feeds.some((f) => f.error) ? "unknown" : "none";
}
export const EMPTY_RECENT = { kept: "No other posts in the last two weeks. The ones you kept are in your sources.", none: "No posts in the last two weeks." };
