import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { opening, useOpening } from "./opening";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { closestCenter, DndContext, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { RowSensor, dropWithin } from "./drag";
import { TitleField } from "./TitleField";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { pickRun, typeSelect } from "./typeahead";
import { Article, CaretDown, Check, Plus, Tick, YoutubeLogo } from "./icons";
import { Hint } from "./Hint";
import { Grow } from "./Grow";
import { entries } from "./paste";
import { inTextField, is, keepKeysIn, label, useKeymap } from "./keys";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { change } from "./change";
import { arrangeFeeds, emptyRecent, EMPTY_RECENT, feedReads, screenFeedsIo, feedGroups, feedIsStale, FEED_VIEWS as VIEWS, markFeedLater, markFeedRead, moveFeed, postDay as when, muteFeedWord, shownPosts, unfollowFeed, type FeedData, type FeedInfo, type FeedPost, type FeedShow as Show, type FeedViewId as View } from "./feed-actions";
import { ore, opt, type Skill } from "./ore";
import { SkillChips, SkillPicker, unfile } from "./Skills";
import { errorText, load, save, singleFlight, typedLast, useLibraryChanges, type Notify } from "./util";
import { useLate, Working } from "./Working";
import { citeSources, copyCited } from "./cite";
import { focusQuietly } from "./focus-near";

export type { FeedPost };
/** While the lines are being written (one AI call, well under a minute as a rule), the Feed is asked for them this often, at most this many times. */
const TEACH_POLL_MS = 10_000;
const TEACH_POLLS = 12;

/** Where a post's title starts in its row (the row's padding, its picture and the gap): a row's hint lines up with it. */
const TITLE_LEFT = 79;

export { feedProof, type FoundFeed } from "./feed-actions";

/** A post's picture: the feed's image, else the icon of what it links to, as source rows have. */
export function PostThumb({ post, className = "thumb", size = 12 }: { post: FeedPost; /** The iPhone's rows draw it larger. */ className?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (post.image && !failed) return <img className={className} src={post.image} alt="" draggable={false} loading="lazy" onError={() => setFailed(true)} />;
  const K = /youtube\.com|youtu\.be/.test(post.url) ? YoutubeLogo : Article;
  return (
    <span className={`${className} none`} aria-hidden="true">
      <K size={size} />
    </span>
  );
}

type Follow = (url: string, skills: string[]) => Promise<string | null>;

/** The app holds the first Follow across a trip Home. A newly mounted form gets the
 *  same request, draft and error, and the toast covers the time away from the form. */
export function useFirstFollow(follow: Follow, notify: Notify, visible: boolean) {
  const draft = useRef("");
  const field = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onFollowed = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!busy || visible) return;
    notify("Following…", "progress", undefined, undefined, undefined, false, "first-follow");
    return () => { notify("", "quiet", undefined, undefined, undefined, false, "first-follow"); };
  }, [busy, visible, notify]);
  const submit = async () => {
    const value = draft.current;
    if (busy || !value.trim()) return;
    const list = entries(value);
    if (list.length !== 1 || list[0]?.kind !== "link" || !URL.canParse(list[0].url)) {
      setError("Paste one link to a blog, newsletter or YouTube channel.");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const why = await follow(list[0].url, []);
    const box = field.current?.form;
    setBusy(false);
    if (why) {
      setError(why);
      if (!box) notify(why, "error");
      return;
    }
    draft.current = "";
    if (onFollowed.current) onFollowed.current();
    else if (load("ore.feed.view") === "later") save("ore.feed.view", "recent");
    if (box?.contains(document.activeElement)) box.closest<HTMLElement>(".feed-list")?.focus({ preventScroll: true });
  };
  return { draft, field, busy, error, setError, submit, onFollowed };
}

/** Feedly's first subscription, in place. */
function FirstFeed({ follow }: { follow: ReturnType<typeof useFirstFollow> }) {
  const { draft, field, busy, error, setError, submit } = follow;
  const [value, setValue] = useState(draft.current);
  return (
    <form className="empty-state first-feed" aria-label="Follow a publication" onSubmit={(e) => (e.preventDefault(), void submit())}>
      <h2>Follow your first publication</h2>
      <div className="first-feed-line">
        <Grow ref={field} value={value} aria-label="Link" inputMode="url" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          placeholder="Blog, newsletter or YouTube channel link" readOnly={busy} aria-invalid={!!error} aria-describedby={error ? "follow-error" : undefined}
          onChange={(e) => { draft.current = e.target.value; setValue(draft.current); setError(null); }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              e.preventDefault();
              if (!e.repeat) void submit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.currentTarget.closest<HTMLElement>(".feed-list")?.focus();
            }
          }}
        />
        <Hint text={<>Follow <kbd>↵</kbd></>}>
          <button className="pill-btn" disabled={!value.trim()} aria-disabled={busy}>{busy ? <Working label="Following…" /> : "Follow"}</button>
        </Hint>
      </div>
      {error && <p id="follow-error" className="err" role="alert">{error}</p>}
      <p>New posts land here. Highlight a passage or write a note to save a post to your library.</p>
    </form>
  );
}

/** The Feed (Readwise Reader's Feed, Feedly): posts from the blogs, newsletters and channels he
 *  follows. Nothing here is in the library: opening a post reads it, and a highlight or a note line
 *  keeps it as a source. Two views (Recent, By feed) and one Unread / All switch for both, and Later,
 *  in the list title's view menu, as the sources list has. */
export function Feed({ skills, tick, blocked, onOpen, onFollow, follow, onCreateSkill, notify, reading = null, stepOut, checkOut }: {
  skills: Skill[];
  /** Bumped when a post he read was closed, so read marks and kept posts show. */
  tick: number;
  blocked: boolean;
  onOpen: (post: FeedPost) => Promise<void> | void;
  /** Opens ⌘N, where a link is followed. */
  onFollow: () => void;
  follow: ReturnType<typeof useFirstFollow>;
  onCreateSkill: (name: string) => Promise<Skill | undefined>;
  notify: Notify;
  /** The post open beside the list (D289): its row is marked, and posts read while it is open stay. */
  reading?: string | null;
  /** Set to the step J and K take from the post beside the list: the next or previous post opens. */
  stepOut?: MutableRefObject<((by: 1 | -1) => void) | null>;
  /** Set to the view menu's Check for new posts, so ⌘K offers it by the same words (F1207); none while a check runs. */
  checkOut?: MutableRefObject<(() => void) | null>;
}) {
  const keys = useKeymap();
  // A post is fetched before it opens: its row says so until the reader shows it.
  const loading = useOpening();
  const open = (p: FeedPost) => void opening(p.url, Promise.resolve(onOpen(p)));
  const [data, setData] = useState<FeedData | null>(null);
  /** The first read has taken a moment: only then is it said, so a quick one never flashes. */
  const slowOpen = useLate(!data, 300);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  /** Why the last check for new posts failed: said in the Feed with Try again until one works. A toast went
   *  after a few seconds and left no way to try but to wait for the next check (real-use rounds 8 to 13). */
  const [checkError, setCheckError] = useState<string | null>(null);
  const [view, setViewState] = useState<View>(() => {
    const v = load("ore.feed.view");
    return v === "byfeed" || v === "later" ? v : "recent";
  });
  const [show, setShowState] = useState<Show>(() => (load("ore.feed.show") === "all" ? "all" : "unread"));
  const setView = (v: View) => (setViewState(v), save("ore.feed.view", v));
  // A first follow can finish on a later visit or after he has picked a different view.
  useEffect(() => {
    follow.onFollowed.current = () => { if (view === "later") setView("recent"); };
    return () => { follow.onFollowed.current = null; };
  }, [follow.onFollowed, view]);
  const setShow = (v: Show) => (setShowState(v), save("ore.feed.show", v));
  const [cursor, setCursor] = useState<string | null>(null);
  const [keyed, setKeyed] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  /** The feed whose mute words are open, and where: under the feed's tools, or the post row he asked from. The
   *  place is kept as it was then, since the word he adds may take that very row out of the list. */
  const [muting, setMuting] = useState<{ feed: string; at: DOMRect; align: "start" | "end" } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const awaitLinesNow = useRef(() => {});
  /** Try again was pressed and its read is out: the button says so (the old error stayed, as if nothing was pressed). */
  const [trying, setTrying] = useState(false);
  const reads = useRef(feedReads()).current;
  const read = useCallback(async () => {
    try {
      const d = await reads.load(ore, setData);
      if (!d) return null;
      setLoadError(null);
      // A run started by a follow, an import or the app's own check every few hours is writing the lines.
      if (d.teaching) awaitLinesNow.current();
      return d;
    } catch (e) {
      setLoadError(errorText(e));
      return null;
    }
  }, []);
  // One refresh at a time: a read again while one runs (a wake, Check for new posts) gets that one, never a second.
  // The lines on what each post would teach are written after the posts are read: while a run is writing them,
  // the Feed is asked again and only the lines are taken from the answer, so a mark he has just made (read, Later,
  // a muted word) is never drawn over by a read that left before it. It stops when the run is over or the time is
  // up. No AI, no lines, nothing said: the hint just isn't there.
  const linesTimer = useRef(0);
  const awaitLines = () => {
    let left = TEACH_POLLS;
    clearInterval(linesTimer.current);
    linesTimer.current = window.setInterval(async () => {
      const d = await ore<FeedData>("feed").catch(() => null);
      if (d) {
        const lines = new Map(d.posts.flatMap((p) => (p.teach ? [[p.url, p.teach] as const] : [])));
        setData((cur) => cur && (cur.posts.some((p) => lines.has(p.url) && lines.get(p.url) !== p.teach) ? { ...cur, posts: cur.posts.map((p) => (lines.has(p.url) ? { ...p, teach: lines.get(p.url) } : p)) } : cur));
      }
      if (--left <= 0 || (d && !d.teaching)) clearInterval(linesTimer.current);
    }, TEACH_POLL_MS);
  };
  awaitLinesNow.current = awaitLines;
  useEffect(() => () => clearInterval(linesTimer.current), []);
  const check = useRef(
    singleFlight(async () => {
      setChecking(true);
      try {
        const d = await reads.load(ore, setData, () => ore<FeedData>("feed", "--refresh"));
        setCheckError(null);
        setLoadError(null);
        if (d?.teaching) awaitLines();
      } catch (e) {
        setCheckError(errorText(e));
      } finally {
        setChecking(false);
      }
    }),
  ).current;
  const changes = useLibraryChanges();
  useEffect(() => {
    let here = true;
    queueMicrotask(() => {
      if (here) void read().then((d) => {
        if (here && d && feedIsStale(d)) void check();
      });
    });
    return () => { here = false; };
  }, [read, check, tick, changes]);
  // Not when it mounts beside a post already open (back with ⌘[): the post keeps the keys.
  useEffect(() => void (!reading && listRef.current?.focus({ preventScroll: true })), []);

  const feeds = data?.feeds ?? [];
  // Posts opened beside the list stay in Unread while he is on the Feed, so J and K, and the list after Esc, keep their place.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const wasReading = useRef<string | null>(null);
  useEffect(() => {
    if (reading) setKept((k) => (k.has(reading) ? k : new Set(k).add(reading)));
    if (reading) document.getElementById(`post-${reading}`)?.scrollIntoView({ block: "nearest" });
    else if (wasReading.current) {
      // Back from the post: the list takes the keys again, on the post just read (Mail), in view: the whole list
      // lays out afresh and starts at its top (Codex sweep 5). Only as far as it must, once laid out.
      setCursor(wasReading.current);
      setKeyed(true);
      listRef.current?.focus({ preventScroll: true });
      const id = `post-${wasReading.current}`;
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "nearest" }));
    }
    wasReading.current = reading;
  }, [reading]);
  // A post on Later is in Later only, read or not; the post open beside the list keeps its row wherever he marks it from.
  const shown = useMemo(() => shownPosts(data?.posts ?? [], { view, show, kept, reading }), [data, view, show, kept, reading]);
  const groups = useMemo(() => feedGroups(feeds, shown), [feeds, shown]);
  /** The posts in screen order, for the arrow keys. */
  const order = view === "byfeed" ? groups.flatMap((g) => g.posts) : shown;
  const current = keyed ? order.find((p) => p.url === cursor) : undefined;
  const step = (by: 1 | -1) => {
    const at = order.findIndex((p) => p.url === reading);
    if (at >= 0 && order[at + by]) open(order[at + by]!);
  };
  if (stepOut) stepOut.current = reading ? step : null;
  if (checkOut) checkOut.current = checking ? null : () => void check();

  /** Marks one post, or a pick of them at once with one Undo (F9). One write for the whole pick. */
  const setRead = (post: FeedPost | FeedPost[], on: boolean) => markFeedRead(post, on, {
    notify,
    run: reads.run(ore),
    show: (update) => (reads.marked(), setData((d) => d && { ...d, posts: update(d.posts) })),
  });

  /** Puts one post, or a pick of them, on Later, or takes them off, with one Undo. */
  const setLater = (post: FeedPost | FeedPost[], on: boolean) => markFeedLater(post, on, {
    notify,
    run: reads.run(ore),
    show: (update) => (reads.marked(), setData((d) => d && { ...d, posts: update(d.posts) })),
  });

  // The feeds' own changes are written once for the Mac and the iPhone (feed-actions.ts).
  const dataNow = useRef(data);
  dataNow.current = data;
  const feedsIo = screenFeedsIo(dataNow, setData, { notify, run: ore, read: () => void read() });
  const unfollow = (f: FeedInfo) => unfollowFeed(f, feedsIo);
  const arrange = (next: FeedInfo[]) => arrangeFeeds(next, feedsIo);
  const move = (f: FeedInfo, by: -1 | 1) => void moveFeed(f, by, feedsIo);

  /** False when the write failed (and a toast said why), so the field keeps what he typed. */
  const retitle = async (f: FeedInfo, before: string, t: string): Promise<boolean> => {
    if (!t || t === before) return true;
    const put = (name: string) => setData((d) => d && { ...d, feeds: d.feeds.map((x) => (x.url === f.url ? { ...x, title: name } : x)), posts: d.posts.map((p) => (p.feed === f.url ? { ...p, feed_title: name } : p)) });
    return change(notify, { message: `Renamed to “${t}”`, kind: "quiet", key: f.url, show: (on) => put(on ? t : before), write: (on) => ore("feed", "set", f.url, opt("name", on ? t : before)) });
  };

  const refile = (f: FeedInfo, next: string[], before = f.skills) => {
    const put = (s: (now: string[]) => string[]) => setData((d) => d && { ...d, feeds: d.feeds.map((x) => (x.url === f.url ? { ...x, skills: s(x.skills) } : x)) });
    const flags = (to: string[]) => (to.length ? to.map((k) => opt("skill", k)) : [opt("skill", "")]);
    let refused = false;
    return change(notify, {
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
      write: (on) => ore("feed", "set", f.url, ...flags(on ? next : before)).catch((e) => ((refused = true), Promise.reject(e))),
    });
  };

  /** A feed's muted words (D383): each word muted or taken off is one step he can take back, which
   *  touches only its own word (`muteFeedWord`). The list as the screen has it is kept here too, by feed, so a
   *  write reads it at once, before React has drawn it; the library's own takes over once a save has settled. */
  const muteNow = useRef(new Map<string, string[]>());
  const setMute = (f: FeedInfo, word: string, on: boolean) => muteFeedWord(f, word, on, {
    notify,
    run: ore,
    words: () => muteNow.current.get(f.url) ?? dataNow.current?.feeds.find((x) => x.url === f.url)?.mute ?? [],
    show: (update) => {
      const next = update(muteNow.current.get(f.url) ?? dataNow.current?.feeds.find((x) => x.url === f.url)?.mute ?? []);
      muteNow.current.set(f.url, next);
      setData((d) => d && { ...d, feeds: d.feeds.map((x) => (x.url === f.url ? { ...x, mute: next } : x)) });
    },
    settled: () => (muteNow.current.delete(f.url), void read()),
  });
  const openMute = (f: FeedInfo, el: Element | null | undefined, align: "start" | "end") => el && setMuting({ feed: f.url, at: el.getBoundingClientRect(), align });

  /** A post as its linked title, as a source row copies (⌘C). */
  const copyPost = (p: FeedPost | FeedPost[]) => void copyCited(citeSources(Array.isArray(p) ? p : [p])).then(() => notify("Copied as Markdown"), (e) => notify(errorText(e), "error"));
  /** A post its menu takes out of view (Mark read in Unread, Unfollow): the cursor goes on to the next post that
   *  stays, else the one before, as the mark-read key moves it (Mail), and the list keeps focus, not <body>. */
  const moveOn = (from: FeedPost, gone: (x: FeedPost) => boolean) => {
    const at = order.indexOf(from);
    const next = [...order.slice(at + 1), ...order.slice(0, Math.max(0, at)).reverse()].find((x) => !gone(x));
    if (next) setCursor(next.url);
    if (typedLast()) setKeyed(true);
    if (listRef.current) focusQuietly(listRef.current);
  };
  // ⌘-click and ⇧-click pick posts (F9, as in the source lists): the menu then marks or copies them all.
  const [picked, setPicked] = useState<string[]>([]);
  const anchor = useRef<string | null>(null);
  const pick = order.filter((p) => picked.includes(p.url));
  const pressedBlank = useRef(false);
  useEffect(() => {
    if (!picked.length) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && !blocked && !inTextField(e) && setPicked([]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked.length, blocked]);
  const clickRow = (e: React.MouseEvent, p: FeedPost) => {
    if (e.metaKey) {
      setPicked((now) => (now.includes(p.url) ? now.filter((u) => u !== p.url) : [...(now.length ? now : current && current !== p ? [current.url] : []), p.url]));
      anchor.current = p.url;
    } else if (e.shiftKey) {
      // From the last post clicked, or this one when that has left the list.
      setPicked(pickRun(order.map((x) => x.url), anchor.current ?? current?.url ?? null, p.url));
    } else {
      setPicked([]);
      anchor.current = p.url;
      return open(p);
    }
    setCursor(p.url);
  };
  const manyActions = (ps: FeedPost[]): MenuAction[] => {
    const unread = ps.some((p) => !p.read);
    const later = ps.some((p) => !p.later);
    return [
      { id: "read", label: unread ? `Mark ${ps.length} read` : `Mark ${ps.length} unread`, hint: label(keys["mark-read"]), run: () => (setPicked([]), unread && show === "unread" && view !== "later" && moveOn(ps[0]!, (x) => ps.includes(x)), setRead(ps, unread)) },
      // Either way the posts leave the list he is in: onto Later from Recent and By feed, off it from Later.
      { id: "read-later", label: later ? `Read ${ps.length} later` : `Remove ${ps.length} from Later`, hint: label(keys["read-later"]), run: () => (setPicked([]), moveOn(ps[0]!, (x) => ps.includes(x)), setLater(ps, later)) },
      { id: "copy", label: `Copy ${ps.length} as Markdown`, hint: label(keys.copy), run: () => copyPost(ps) },
    ];
  };
  const postActions = (p: FeedPost): MenuAction[] => {
    if (pick.length > 1 && picked.includes(p.url)) return manyActions(pick);
    const f = feeds.find((x) => x.url === p.feed);
    return [
      { id: "open", label: "Open", hint: "↵", run: () => open(p) },
      { id: "read", label: p.read ? "Mark unread" : "Mark read", hint: label(keys["mark-read"]), run: () => (!p.read && show === "unread" && view !== "later" && moveOn(p, (x) => x === p), setRead(p, !p.read)) },
      { id: "read-later", label: p.later ? "Remove from Later" : "Read later", hint: label(keys["read-later"]), run: () => (moveOn(p, (x) => x === p), setLater(p, !p.later)) },
      { id: "original", label: "Open original", divider: true, run: () => void openUrl(p.url).catch((e) => notify(errorText(e), "error")) },
      { id: "copy", label: "Copy as Markdown", hint: label(keys.copy), run: () => copyPost(p) },
      // Reached from a post too: Recent has no feed headers, and a post he doesn't want is where he thinks of it.
      ...(f ? [{ id: "mute", label: `Mute words in ${f.title}…`, divider: true, run: () => void openMute(f, document.getElementById(`post-${p.url}`), "start") }] : []),
      ...(f ? [{ id: "unfollow", label: `Unfollow ${f.title}`, danger: true, run: () => (moveOn(p, (x) => x.feed === f.url), unfollow(f)) }] : []),
    ];
  };
  const feedActions = (f: FeedInfo): MenuAction[] => {
    const i = feeds.indexOf(f);
    return [
      { id: "rename", label: "Rename…", run: () => setRenaming(f.url) },
      { id: "mute", label: "Mute words…", run: () => void openMute(f, [...(listRef.current?.querySelectorAll<HTMLElement>(".feed-head") ?? [])].find((el) => el.dataset.feed === f.url)?.querySelector(".feed-tools"), "end") },
      ...(f.site ? [{ id: "site", label: "Open site", run: () => void openUrl(f.site!).catch((e) => notify(errorText(e), "error")) }] : []),
      ...(i > 0 ? [{ id: "up", label: "Move up", run: () => move(f, -1) }] : []),
      ...(i < feeds.length - 1 ? [{ id: "down", label: "Move down", run: () => move(f, 1) }] : []),
      { id: "unfollow", label: "Unfollow", danger: true, divider: true, run: () => unfollow(f) },
    ];
  };

  /** Finder's type-select on the posts' titles (D232). */
  const typed = useMemo(typeSelect, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (blocked || renaming || (e.target as Element).closest(".first-feed")) return;
    const by = reading && (is(e.nativeEvent, "next-post") ? 1 : is(e.nativeEvent, "prev-post") ? -1 : 0);
    if (by) {
      e.preventDefault();
      step(by);
      return;
    }
    const at = order.findIndex((p) => p.url === cursor);
    const jump = inTextField(e.nativeEvent) ? null : typed(e, order.map((x) => x.title), keyed ? at : -1);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!order.length) return;
      const next = !keyed || at < 0 ? (e.key === "ArrowDown" ? 0 : order.length - 1) : Math.max(0, Math.min(order.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
      if (e.shiftKey && at >= 0) {
        // Finder: ⇧↑↓ grow or shrink the pick from where it started, after a ⌘-click too.
        const ids = order.map((x) => x.url);
        if (!picked.length || !anchor.current || !ids.includes(anchor.current)) anchor.current = order[at]!.url;
        // From the post the cursor is on, after a ⌘-click too (the mouse leaves the cursor un-keyed).
        const to = Math.max(0, Math.min(order.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
        setPicked(pickRun(ids, anchor.current, ids[to]!));
        setKeyed(true);
        setCursor(ids[to]!);
        document.getElementById(`post-${ids[to]!}`)?.scrollIntoView({ block: "nearest" });
        return;
      } else {
        setPicked([]);
        anchor.current = order[next]!.url;
      }
      setKeyed(true);
      setCursor(order[next]!.url);
      document.getElementById(`post-${order[next]!.url}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && current) {
      e.preventDefault();
      open(current);
    } else if (pick.length && is(e.nativeEvent, "copy") && !getSelection()?.toString()) {
      e.preventDefault();
      manyActions(pick).find((a) => a.id === "copy")!.run();
    } else if (current && is(e.nativeEvent, "copy") && !getSelection()?.toString()) {
      e.preventDefault();
      copyPost(current);
    } else if (pick.length && is(e.nativeEvent, "mark-read")) {
      // The key acts on the pick, as its menu's Mark N read does (D234).
      e.preventDefault();
      manyActions(pick).find((a) => a.id === "read")!.run();
    } else if (current && is(e.nativeEvent, "mark-read")) {
      e.preventDefault();
      // The selection moves on, as Mail's does, so a run of posts is marked one key at a time.
      const next = show === "unread" && view !== "later" && !current.read ? (order[at + 1] ?? order[at - 1]) : undefined;
      setRead(current, !current.read);
      if (next) setCursor(next.url);
    } else if (pick.length && is(e.nativeEvent, "read-later")) {
      e.preventDefault();
      manyActions(pick).find((a) => a.id === "read-later")!.run();
    } else if (current && is(e.nativeEvent, "read-later")) {
      e.preventDefault();
      // The selection moves on, as it does for Mark read, so a morning's posts are sorted one key at a time.
      postActions(current).find((a) => a.id === "read-later")!.run();
    } else if (jump !== null) {
      // The first letters of a title select its post (D232), never a plain-letter action.
      e.preventDefault();
      e.stopPropagation();
      const i = jump;
      if (i < 0) return;
      setPicked([]);
      anchor.current = order[i]!.url;
      setKeyed(true);
      setCursor(order[i]!.url);
      document.getElementById(`post-${order[i]!.url}`)?.scrollIntoView({ block: "nearest" });
    }
  };

  const row = (p: FeedPost, withFeed: boolean) => (
    <WithMenu key={p.url} actions={() => postActions(p)}>
      {/* What the post would teach him, to pick today's reading by: on hover, never on the row. Above the title's
          start, over the post he has already passed, as he reads down the list. */}
      <Hint text={p.teach ?? ""} off={!p.teach} side="top" align="start" alignOffset={TITLE_LEFT} through>
      <div
        id={`post-${p.url}`}
        role="row"
        aria-selected={picked.length ? picked.includes(p.url) : current === p}
        aria-current={p.url === reading || undefined}
        className={`row post${current === p ? " on" : ""}${p.url === reading ? " open" : ""}${picked.includes(p.url) ? " sel" : ""}${p.read ? " read" : ""}`}
        onClick={(e) => !(e.target as Element).closest("button") && clickRow(e, p)}
      >
        <span role="gridcell" className="cell">
          <PostThumb post={p} />
          <span className="title post-title">{p.title}</span>
          {withFeed && <span className="kind">{p.feed_title}</span>}
          {loading.has(p.url) ? <span className="when"><Working label="Opening…" /></span> : <span className="when">{when(p.published)}</span>}
          <MoreButton label={`Actions for ${p.title}`} actions={() => postActions(p)} />
        </span>
      </div>
      </Hint>
    </WithMenu>
  );

  const failing = feeds.filter((f) => f.error);
  const retryLine = (f: FeedInfo) => (
    <div key={f.url} className="feed-error" role="alert">
      <span className="err">
        {f.title}: {f.error}
      </span>
      <button className="pill-btn" onClick={() => void check()} disabled={checking}>
        Try again
      </button>
      <button className="settings-btn" onClick={() => unfollow(f)}>
        Unfollow
      </button>
    </div>
  );

  const sensors = useSensors(useSensor(RowSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const feedDrop = dropWithin(() => listRef.current, closestCenter);
  const onDragEnd = (e: DragEndEvent) => {
    const from = feeds.findIndex((f) => f.url === e.active.id);
    const to = feeds.findIndex((f) => f.url === e.over?.id);
    if (from >= 0 && to >= 0 && from !== to) arrange(arrayMove(feeds, from, to));
  };

  /** The posts: a grid, not a listbox, since a row holds its own ⋯ (ARIA's layout grid). The list around it
   *  keeps the focus and the keys, so an empty Feed takes focus too. */
  const grid = (rows: ReactNode) => (
    <div role="grid" aria-label="Posts">
      {rows}
    </div>
  );
  const retry = loadError && (
      <div className={data ? "feed-error err" : "empty-state err"} role="alert">
        <p>{loadError}</p>
        <button className="pill-btn" aria-busy={trying} onClick={() => (setTrying(true), void read().finally(() => setTrying(false)))}>
          {trying ? "Trying again…" : "Try again"}
        </button>
      </div>
    );
  // The first read, when it takes a moment: an empty screen looked as if the Feed had not opened.
  let body: ReactNode;
  if (!data) body = !loadError && slowOpen ? <div className="empty-state"><Working stage="read" label="Opening your feeds…" /></div> : null;
  // Later outlives every feed (D385): with none followed, Later still lists what he kept; once it holds nothing, the way to follow one comes back (F982).
  else if (!feeds.length && (view !== "later" || !data.posts.some((p) => p.later)))
    body = <FirstFeed follow={follow} />;
  else if (view === "later")
    body = shown.length ? grid(shown.map((p) => row(p, true))) : (
      <div className="empty-state">
        Nothing kept for later. <b>Read later</b> on a post ({label(keys["read-later"])}) keeps it here past its two weeks, until you have the time.
      </div>
    );
  else if (view === "recent")
    body = (
      <>
        {failing.map(retryLine)}
        {shown.length ? grid(shown.map((p) => row(p, true))) : checking ? <div className="empty-state"><Working label="Checking your feeds…" /></div> : (
          <div className="empty-state">{emptyRecent(data, show) === "read" ? <>All read. <button className="link" onClick={() => setShow("all")}>Show all</button> to see them again.</> : EMPTY_RECENT[emptyRecent(data, show) as "kept" | "none"]}</div>
        )}
      </>
    );
  else
    body = grid(
      // dnd-kit's live region goes to <body>: a grid's children are rows and row groups only.
      <DndContext sensors={sensors} collisionDetection={feedDrop} onDragEnd={onDragEnd} accessibility={{ container: document.body }}>
        <SortableContext items={feeds.map((f) => f.url)} strategy={verticalListSortingStrategy}>
          {groups.map((g) => (
            <FeedGroup
              key={g.feed.url}
              feed={g.feed}
              menu={() => feedActions(g.feed)}
              renaming={renaming === g.feed.url}
              onRename={(t) => retitle(g.feed, g.feed.title, t.replace(/\s+/g, " ").trim())}
              onCancelRename={(byKey = true) => (setRenaming(null), byKey && listRef.current?.focus({ preventScroll: true }))}
              skillsPicker={
                <SkillPicker skills={skills} value={g.feed.skills} title={g.feed.title} onChange={(next) => refile(g.feed, next)} onCreate={onCreateSkill}>
                  {g.feed.skills.length ? <SkillChips ids={g.feed.skills} skills={skills} /> : (
                    // Where the posts he keeps from this feed are filed; shown on hover until one is set.
                    <span className="add-dest feed-skill">
                      <Plus size={12} weight="bold" aria-hidden="true" />
                      Skill
                    </span>
                  )}
                </SkillPicker>
              }
              error={g.feed.error && (
                <span className="feed-error">
                  <span className="err">{g.feed.error}</span>
                  <button className="pill-btn" onClick={() => void check()} disabled={checking}>Try again</button>
                </span>
              )}
            >
              {g.posts.length ? g.posts.map((p) => row(p, false)) : <div className="group-empty" role="row"><span role="gridcell">{checking && !g.feed.checked_at ? "Checking…" : show === "unread" ? "Nothing unread" : "No posts in the last two weeks"}</span></div>}
            </FeedGroup>
          ))}
        </SortableContext>
      </DndContext>,
    );

  return (
    <>
      <div className="list-bar">
        <FeedViewMenu view={view} show={show} setView={setView} setShow={setShow} onPick={() => listRef.current && focusQuietly(listRef.current)} check={checking ? undefined : () => void check()} />
        {checking && !!shown.length && <Working label="Checking…" />}
      </div>
      {checkError && (
        <div className="feed-error" role="alert">
          <span className="err">Couldn’t check for new posts: {checkError}</span>
          <button className="pill-btn" onClick={() => void check()} disabled={checking}>
            {checking ? "Trying again…" : "Try again"}
          </button>
        </div>
      )}
      {/* Right-click on the list offers its create action (Finder's New Folder), as the sources list does. */}
      <WithMenu actions={[{ id: "follow", label: "Follow a blog or newsletter…", hint: label(keys.add), run: onFollow }]}>
        <div
          className="list feed-list"
          ref={listRef}
          tabIndex={0}
          role="group"
          aria-label="Feed"
          aria-activedescendant={current ? `post-${current.url}` : undefined}
          onKeyDown={onKey}
          onPointerMove={() => keyed && setKeyed(false)}
          // A click on empty space drops the pick (Finder); not the end of a drag that began on a row.
          onPointerDown={(e) => (pressedBlank.current = !(e.target as Element).closest(".row, button, [role=menu]"))}
          onClick={(e) => picked.length && pressedBlank.current && !(e.target as Element).closest(".row, button, [role=menu]") && setPicked([])}
        >
          {retry}
          {body}
        </div>
      </WithMenu>
      {muting && feeds.some((f) => f.url === muting.feed) && (
        <MuteWords
          feed={feeds.find((f) => f.url === muting.feed)!}
          at={muting.at}
          align={muting.align}
          onMute={(word, on) => void setMute(feeds.find((f) => f.url === muting.feed)!, word, on)}
          onClose={() => (setMuting(null), listRef.current && focusQuietly(listRef.current))}
        />
      )}
    </>
  );
}

/** A feed's header in the By feed view: drag it to reorder (Feedly's sidebar, Linear's groups). */
function FeedGroup({ feed, menu, renaming, onRename, onCancelRename, skillsPicker, error, children }: {
  feed: FeedInfo;
  menu: () => MenuAction[];
  renaming: boolean;
  onRename: (title: string) => Promise<boolean>;
  onCancelRename: (byKey?: boolean) => void;
  skillsPicker: ReactNode;
  error: ReactNode;
  children: ReactNode;
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: feed.url });
  const { role: _role, tabIndex: _tab, "aria-pressed": _pressed, ...a11y } = attributes;
  return (
    <div ref={setNodeRef} role="rowgroup" aria-label={feed.title} className={`feed-group${isDragging ? " slot" : ""}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <WithMenu actions={menu}>
        <div className="list-group feed-head" role="row" data-feed={feed.url} ref={setActivatorNodeRef} {...a11y} {...listeners}>
          <span role="gridcell" className="cell">
          {renaming ? (
            <TitleField value={feed.title} label="Feed name" onSave={onRename} onClose={onCancelRename} />
          ) : (
            <span className="feed-name">
              {feed.title}
            </span>
          )}
          {error}
          <span className="feed-tools" data-no-drag>
            {skillsPicker}
            <MoreButton label={`Actions for ${feed.title}`} actions={menu} />
          </span>
          </span>
        </div>
      </WithMenu>
      {children}
    </div>
  );
}

/** A feed's muted words, in the shape of the skill picker (Linear's label picker): type a word or phrase and Enter
 *  mutes it; the words muted are listed ticked, and picking one takes it off. Posts of that feed with a muted word
 *  in their title stay out of the Feed (D383). */
function MuteWords({ feed, at, align, onMute, onClose }: { feed: FeedInfo; at: DOMRect; align: "start" | "end"; onMute: (word: string, on: boolean) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const words = feed.mute ?? [];
  const typed = query.replace(/\s+/g, " ").trim();
  const has = (w: string) => words.some((x) => x.toLowerCase() === w.toLowerCase());
  return (
    <Popover.Root open onOpenChange={(o) => !o && onClose()}>
      <Popover.Anchor virtualRef={{ current: { getBoundingClientRect: () => at } }} />
      <Popover.Portal>
        <Popover.Content className="popover menu mute-words" aria-label={`Mute words in ${feed.title}`} side="bottom" align={align} sideOffset={4} collisionPadding={8} onKeyDown={keepKeysIn} onCloseAutoFocus={(e) => e.preventDefault()}>
          <Command label="Mute words" loop shouldFilter={false}>
            <Command.Input className="menu-input" placeholder="Mute a word or phrase…" value={query} onValueChange={setQuery} maxLength={80} autoFocus />
            <Command.List>
              {typed && !has(typed) && (
                <Command.Item value={`mute ${typed}`} onSelect={() => (onMute(typed, true), setQuery(""))}>
                  <span className="sub">Mute</span> <span className="menu-label">{typed}</span>
                </Command.Item>
              )}
              {words.filter((w) => !typed || w.toLowerCase().includes(typed.toLowerCase())).map((w) => (
                <Command.Item key={w} value={w} aria-checked onSelect={() => onMute(w, false)}>
                  <span className="menu-label">{w}</span>
                  <Check className="check" size={12} aria-hidden="true" />
                </Command.Item>
              ))}
              {!words.length && !typed && <Command.Empty>Posts from {feed.title} with it in their title stay out of the Feed.</Command.Empty>}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Recent or By feed, and Unread or All for both: the list title's menu, as Linear's view menu. */
function FeedViewMenu({ view, show, setView, setShow, onPick, check }: { view: View; show: Show; setView: (v: View) => void; setShow: (s: Show) => void; onPick: () => void; /** Checks the feeds for new posts now; none while a check runs. */ check?: () => void }) {
  const choseView = useRef(false);
  const item = (value: string, text: string) => (
    <DropdownMenu.RadioItem value={value} className="menu-item check">
      <span className="menu-tick">
        <DropdownMenu.ItemIndicator>
          <Tick />
        </DropdownMenu.ItemIndicator>
      </span>
      <span className="menu-label">{text}</span>
    </DropdownMenu.RadioItem>
  );
  return (
    <DropdownMenu.Root modal={false}>
      <Hint text="Show recent posts, posts by feed or the ones kept for later">
        <DropdownMenu.Trigger asChild>
          <button className="view-menu">
            <h2>{VIEWS[view]}</h2>
            {show === "all" && view !== "later" && <span className="view-sub">All</span>}
            <CaretDown size={11} weight="bold" aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
      </Hint>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="popover menu-list" align="start" sideOffset={4} collisionPadding={8}
          onCloseAutoFocus={(e) => {
            // A view picks the posts for ↓. Esc still returns to the button. Don't take back
            // focus if he's already moved it elsewhere before Radix closes (F1481).
            if (!choseView.current) return;
            choseView.current = false;
            e.preventDefault();
            if (document.activeElement === document.body) onPick();
          }}
        >
          <DropdownMenu.RadioGroup value={view} onValueChange={(v) => (choseView.current = true, setView(v as View))}>
            {item("recent", "Recent")}
            {item("byfeed", "By feed")}
            {item("later", "Later")}
          </DropdownMenu.RadioGroup>
          {/* Later lists every post kept for later, read or not: Unread / All has nothing to switch there. */}
          {view !== "later" && <DropdownMenu.Separator className="menu-sep" />}
          {/* Toggling keeps the menu open so he sees the list change (Linear's display options). */}
          {view !== "later" && <DropdownMenu.RadioGroup value={show} onValueChange={(v) => setShow(v as Show)}>
            {(["unread", "all"] as const).map((v) => (
              <DropdownMenu.RadioItem key={v} value={v} className="menu-item check" onSelect={(e) => e.preventDefault()}>
                <span className="menu-tick">
                  <DropdownMenu.ItemIndicator>
                    <Tick />
                  </DropdownMenu.ItemIndicator>
                </span>
                <span className="menu-label">{v === "unread" ? "Unread" : "All"}</span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>}
          <DropdownMenu.Separator className="menu-sep" />
          <DropdownMenu.Item className="menu-item check" disabled={!check} onSelect={check}>
            <span className="menu-tick" />
            <span className="menu-label">{check ? "Check for new posts" : "Checking…"}</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
