// The Feed on the iPhone (D387): the posts of what he follows, to read and highlight in spare
// minutes. The same Feed as the Mac's (`../Feed.tsx`), in the phone's own list: rows with Mail's swipes, a long
// press for a row's menu, sheets for the view and a feed's muted words. What it lists and what each action
// writes is the Mac's own code (`../feed-actions.ts`); only how he asks differs.
import { opening, useOpening } from "../opening";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { citeSources, copyCited, copyLinks } from "../cite";
import { PostThumb } from "../Feed";
import { EMPTY_RECENT, emptyRecent, FEED_VIEWS, feedGroups, useFeedLanding, fileFeed, renameFeed, unreadPosts, useFeedRead, markFeedLater, markFeedRead, moveFeed, postDay, shownPosts, unfollowFeed, type FeedInfo, type FeedPost, type FeedShow, type FeedViewId } from "../feed-actions";
import { Plus } from "../icons";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "../Menu";
import { SkillIcon } from "../IconPicker";
import type { Skill } from "../ore";
import { TitleField } from "../TitleField";
import { Trap } from "../Trap";
import { errorText, load, save, useFocusWhileMounted, type Notify } from "../util";
import { useLate, Working } from "../Working";
import { useRowSwipe } from "./row-swipe";
import { letDown, sheetLayer, useSwipeDown } from "./sheet";

/** A post's row, as a source's: its picture, its title, and its feed and day under it. Mail's swipes: right marks
 *  it read or unread, left keeps it for later (or takes it off Later); a long press is the Mac's row menu. */
function PostRow({ post, withFeed, opening, menu, onOpen, onRead, onLater }: { post: FeedPost; withFeed: boolean; opening: boolean; menu: () => MenuAction[]; onOpen: () => void; onRead: () => void; onLater: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { side, swiped } = useRowSwipe(ref, { on: () => true, act: (to) => (to === "right" ? onRead : onLater)() });
  const day = postDay(post.published);
  return (
    <WithMenu actions={menu}>
      <li className={`phone-post${post.read ? " read" : ""}`}>
        {side && <span className={`phone-swipe ${side}`}>{side === "right" ? (post.read ? "Unread" : "Read") : post.later ? "Remove" : "Later"}</span>}
        <button ref={ref} onClick={() => swiped.current || onOpen()} onTouchEnd={() => setTimeout(() => (swiped.current = false), 350)}>
          <PostThumb post={post} className="thumb phone-thumb" size={16} />
          <span className="phone-title phone-lined">
            <span>{post.title}</span>
            {opening ? (
              <small><Working label="Opening…" /></small>
            ) : (
              // A long feed name gives way; the day stays, since a feed is read by recency (as on the Mac's rows).
              (withFeed || day) && (
                <small className="phone-post-line">
                  {withFeed && <span>{post.feed_title}</span>}
                  {day && <span>{withFeed ? ` · ${day}` : day}</span>}
                </small>
              )
            )}
          </span>
        </button>
      </li>
    </WithMenu>
  );
}

/** A feed's muted words, as a sheet: a word or phrase typed and Mute (or the keyboard's Done) mutes it; the words
 *  muted are listed, each with Remove. Posts of that feed with one in their title stay out of the Feed
 *  (D383). Each word is one step with Undo, and the sheet stays up so several go in at once. */
function MuteSheet({ feed, onMute, onClose }: { feed: FeedInfo; /** One word muted, or taken off: one step he can take back. */ onMute: (word: string, on: boolean) => void; onClose: () => void }) {
  const [word, setWord] = useState("");
  const box = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useSwipeDown(box, onClose, true);
  useFocusWhileMounted(field);
  const words = feed.mute ?? [];
  const typed = word.replace(/\s+/g, " ").trim();
  const has = words.some((w) => w.toLowerCase() === typed.toLowerCase());
  const add = () => {
    if (!typed || has) return;
    onMute(typed, true);
    setWord("");
  };
  return sheetLayer(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, onClose)}>
      <Trap>
        <form ref={box} noValidate className="panel sheet add-link mute-sheet" role="dialog" aria-modal="true" aria-label={`Mute words in ${feed.title}`} onSubmit={(e) => (e.preventDefault(), add())} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onClose())}>
          <h2>Mute words in {feed.title}</h2>
          <input ref={field} className="field" autoCapitalize="off" autoCorrect="off" enterKeyHint="done" maxLength={80} placeholder="A word or phrase" aria-label="Word or phrase to mute" value={word} onChange={(e) => setWord(e.target.value)} />
          <button className="pill-btn" type="submit" disabled={!typed || has}>
            Mute
          </button>
          {words.length ? (
            <ul className="pick-list">
              {words.map((w) => (
                <li key={w} className="mute-word">
                  <span className="phone-title">{w}</span>
                  <button type="button" className="phone-back" aria-label={`Remove ${w}`} onClick={() => onMute(w, false)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mute-none">Posts from {feed.title} with it in their title stay out of the Feed.</p>
          )}
        </form>
      </Trap>
    </div>,
  );
}

/** The Feed's list. `tick`: bumped when a post he read was closed, so read marks and kept posts show.
 *  `refresh`: set to the check for new posts, which the list's pull runs (Mail, News). */
export function PhoneFeed({ skills, tick, notify, onOpen, onFollow, refresh, at }: { /** The feed he picked in Search. */ at?: { url: string } | null; skills: Skill[]; tick: number; notify: Notify; onOpen: (post: FeedPost) => Promise<void>; onFollow: () => void; refresh: MutableRefObject<(() => void) | null> }) {
  const { data, loadError, check, checking, trying, retryRead, feedsIo, marks, setMute } = useFeedRead(tick, notify);
  const [view, setViewState] = useState<FeedViewId>(() => {
    const v = load("ore.feed.view");
    return v === "byfeed" || v === "later" ? v : "recent";
  });
  const [show, setShowState] = useState<FeedShow>(() => (load("ore.feed.show") === "all" ? "all" : "unread"));
  const setView = (v: FeedViewId) => (setViewState(v), save("ore.feed.view", v));
  const setShow = (v: FeedShow) => (setShowState(v), save("ore.feed.show", v));
  const loading = useOpening();
  const [muting, setMuting] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  /** Posts read while he is on the Feed stay in Unread, dimmed, until he leaves it: the list keeps its place (Mail). */
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    refresh.current = () => void check();
    return () => void (refresh.current = null);
  }, [refresh, check]);
  const slowOpen = useLate(!data && !loadError, 300);
  const slowRetry = useLate(trying, 300);

  const feeds = data?.feeds ?? [];
  // The first feed followed takes the empty Feed's Follow button away with focus on it: the view's button takes
  // it, never <body>, where a key has nothing to act on.
  const page = useRef<HTMLDivElement>(null);
  const none = !!data && !feeds.length;
  // With no feed left, what he kept for Later is still his (D385): the views stay in reach while any is there (F982).
  const laterKept = !!data?.posts.some((p) => p.later);
  const wasNone = useRef(none);
  useLayoutEffect(() => {
    if (wasNone.current && !none && (!document.activeElement || document.activeElement === document.body)) page.current?.querySelector<HTMLElement>(".phone-head-tool")?.focus({ preventScroll: true });
    wasNone.current = none;
  }, [none]);
  const shown = useMemo(() => shownPosts(data?.posts ?? [], { view, show, kept }), [data, view, show, kept]);
  const [whole, setWhole] = useState<ReadonlySet<string>>(new Set());
  const showWhole = (url: string) => setWhole((w) => new Set(w).add(url));
  const groups = useMemo(() => feedGroups(feeds, shown, whole), [feeds, shown, whole]);
  useFeedLanding(at, !!data, (url) => (setView("byfeed"), showWhole(url)));

  const setRead = (p: FeedPost) => void markFeedRead(p, !p.read, marks);
  const setLater = (p: FeedPost) => void markFeedLater(p, !p.later, marks);
  const open = (p: FeedPost) => {
    if (loading.size) return;
    setKept((k) => new Set(k).add(p.url));
    void opening(p.url, onOpen(p));
  };
  const said = (e: unknown) => void notify(errorText(e), "error");
  const older = (p: FeedPost) => (view === "later" ? [] : unreadPosts(data?.posts ?? [], { than: p, feed: view === "byfeed" ? p.feed : undefined }));
  /** The Mac's row menu (Feed.tsx `postActions`), less its key hints. */
  const postMenu = (p: FeedPost) => (): MenuAction[] => {
    const f = feeds.find((x) => x.url === p.feed);
    return [
      { id: "open", label: "Open", run: () => open(p) },
      { id: "read", label: p.read ? "Mark unread" : "Mark read", run: () => setRead(p) },
      { id: "read-later", label: p.later ? "Remove from Later" : "Read later", run: () => setLater(p) },
      ...(older(p).length ? [{ id: "older", label: "Mark older read", run: () => void markFeedRead(older(p), true, marks) }] : []),
      { id: "original", label: "Open original", divider: true, run: () => void openUrl(p.url).catch(said) },
      { id: "link", label: "Copy link", run: () => void copyLinks([p], notify) },
      { id: "copy", label: "Copy as Markdown", run: () => void copyCited(citeSources([p])).then(() => notify("Copied as Markdown"), said) },
      ...(f ? [{ id: "mute", label: `Mute words in ${f.title}…`, divider: true, run: () => setMuting(f.url) }] : []),
      ...(f ? [askFirst({ id: "unfollow", label: `Unfollow ${f.title}`, danger: true, run: () => void unfollowFeed(f, feedsIo) }, "Unfollow")] : []),
    ];
  };
  /** A feed's own menu, on its name in By feed: the Mac's, its skills a list in the same sheet. */
  const feedMenu = (f: FeedInfo) => (): MenuAction[] => {
    const i = feeds.indexOf(f);
    const unread = unreadPosts(data?.posts ?? [], { feed: f.url });
    return [
      ...(unread.length ? [{ id: "read", label: "Mark all read", run: () => void markFeedRead(unread, true, marks) }] : []),
      { id: "rename", label: "Rename…", run: () => setRenaming(f.url) },
      ...(skills.length
        ? [{
            id: "skills",
            label: "Skills",
            run: () => {},
            sub: skills.filter((k) => !k.archived || f.skills.includes(k.id)).map((k) => ({ id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: f.skills.includes(k.id), run: () => void fileFeed(f, f.skills.includes(k.id) ? f.skills.filter((s) => s !== k.id) : [...f.skills, k.id], feedsIo) })),
          }]
        : []),
      { id: "mute", label: "Mute words…", run: () => setMuting(f.url) },
      ...(f.site ? [{ id: "site", label: "Open site", run: () => void openUrl(f.site!).catch(said) }] : []),
      ...(i > 0 ? [{ id: "up", label: "Move up", run: () => void moveFeed(f, -1, feedsIo) }] : []),
      ...(i < feeds.length - 1 ? [{ id: "down", label: "Move down", run: () => void moveFeed(f, 1, feedsIo) }] : []),
      askFirst({ id: "unfollow", label: "Unfollow", danger: true, divider: true, run: () => void unfollowFeed(f, feedsIo) }, `Unfollow ${f.title}`),
    ];
  };
  /** Recent, By feed or Later, and Unread or All: one sheet from the title's right (the Mac's view menu); Follow a
   *  feed at its foot, as Podcasts keeps Follow a Show by URL in its list's menu. */
  const viewMenu = (): MenuAction[] => [
    ...(Object.keys(FEED_VIEWS) as FeedViewId[]).map((v) => ({ id: v, label: FEED_VIEWS[v], checked: view === v, run: () => setView(v) })),
    // Later lists every post kept for later, read or not: Unread / All has nothing to switch there.
    ...(view === "later" ? [] : (["unread", "all"] as const).map((v, i) => ({ id: v, label: v === "unread" ? "Unread" : "All", divider: i === 0, checked: show === v, run: () => setShow(v) }))),
    ...(view !== "later" && unreadPosts(data?.posts ?? []).length ? [{ id: "read-all", label: "Mark all read", divider: true, run: () => void markFeedRead(unreadPosts(data?.posts ?? []), true, marks) }] : []),
    { id: "follow", label: "Follow a feed…", divider: true, run: onFollow },
  ];
  const viewName = `${FEED_VIEWS[view]}${show === "all" && view !== "later" ? " · All" : ""}`;

  const row = (p: FeedPost, withFeed: boolean) => (
    <PostRow key={p.url} post={p} withFeed={withFeed} opening={loading.has(p.url)} menu={postMenu(p)} onOpen={() => open(p)} onRead={() => setRead(p)} onLater={() => setLater(p)} />
  );
  const failed = (f: FeedInfo) => (
    <p key={f.url} className="phone-error phone-feed-error" role="alert">
      <span>{view === "byfeed" ? f.error : `${f.title}: ${f.error}`}</span>
      <button className="phone-back" disabled={checking} onClick={() => void check()}>
        Try again
      </button>
      {/* A feed that is gone for good can go from here too, as on the Mac. Undo brings it back. */}
      <button className="phone-back" aria-label={`Unfollow ${f.title}`} onClick={() => void unfollowFeed(f, feedsIo)}>
        Unfollow
      </button>
    </p>
  );
  const muted = muting ? feeds.find((f) => f.url === muting) : undefined;
  // Its feed went (unfollowed here or on the Mac): the sheet goes with it, and an Undo never brings it back unasked.
  if (muting && data && !muted) setMuting(null);

  return (
    <div className="phone-sources phone-feed" ref={page}>
      <div className="phone-list-head">
        {checking && <Working label="Checking…" />}
        {/* In Later it stays, even with nothing left there: the way back to the other views, and where focus is. */}
        {(!!feeds.length || laterKept || view === "later") && <MoreButton label={`Feed view: ${viewName}`} className="phone-head-tool" icon={viewName} actions={viewMenu} />}
      </div>
      {loadError && (
        <p className="phone-error" role="alert">
          {loadError}{" "}
          <button className="phone-back" aria-busy={trying} aria-label={trying && slowRetry ? "Trying again…" : undefined} onClick={() => void retryRead()}>
            {trying && slowRetry ? <Working label="Trying again…" /> : "Try again"}
          </button>
        </p>
      )}
      {!data && !loadError && !checking && slowOpen && <p className="phone-empty"><Working label="Opening your feeds…" /></p>}
      {!data ? null : !feeds.length && (view !== "later" || !laterKept) ? (
        <div className="phone-empty phone-feed-empty">
          <p>Follow a blog, a newsletter or a YouTube channel to see its posts here. To save a post, tap Keep, highlight a passage or write a note.</p>
          <button className="pill-btn" onClick={onFollow}>
            <Plus size={12} weight="bold" aria-hidden="true" /> Follow
          </button>
        </div>
      ) : view === "later" ? (
        shown.length ? <ul>{shown.map((p) => row(p, true))}</ul> : <p className="phone-empty">Nothing kept for later. Swipe a post left to keep it here past its two weeks, until you have the time.</p>
      ) : view === "recent" ? (
        <>
          {feeds.filter((f) => f.error).map(failed)}
          {shown.length ? (
            <ul>{shown.map((p) => row(p, true))}</ul>
          ) : checking || emptyRecent(data, show) === "unknown" ? null : (
            <p className="phone-empty">
              {emptyRecent(data, show) === "read" ? (
                <>
                  All read.{" "}
                  <button className="link" onClick={() => setShow("all")}>
                    Show all
                  </button>
                </>
              ) : (
                EMPTY_RECENT[emptyRecent(data, show) as "kept" | "none"]
              )}
            </p>
          )}
        </>
      ) : (
        groups.map((g) => (
          <section key={g.feed.url} data-feed={g.feed.url}>
            {renaming === g.feed.url ? (
              <div className="phone-row-rename">
                <TitleField value={g.feed.title} label="Feed name" onSave={(t) => renameFeed(g.feed, t, feedsIo)} onClose={() => setRenaming(null)} />
              </div>
            ) : (
              <WithMenu actions={feedMenu(g.feed)} hold>
                <h2 tabIndex={0}>{g.feed.title}</h2>
              </WithMenu>
            )}
            {g.feed.error && failed(g.feed)}
            {g.posts.length ? <ul>{g.posts.map((p) => row(p, false))}</ul> : g.feed.error ? null : <p className="quiet phone-feed-none">{checking && !g.feed.checked_at ? "Checking…" : show === "unread" ? "Nothing unread" : "No posts in the last two weeks"}</p>}
            {g.more > 0 && <button className="phone-feed-more" onClick={() => showWhole(g.feed.url)}>Show all {g.posts.length + g.more}</button>}
          </section>
        ))
      )}
      {muted && <MuteSheet feed={muted} onMute={(word, on) => void setMute(muted, word, on)} onClose={() => setMuting(null)} />}
    </div>
  );
}
