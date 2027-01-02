import { sourceFor } from "../reader-object";
import { addedAgain, importHistory } from "../import-actions";
import { sourceLists, useSourceSearch, WantsLine } from "../source-rows";
import { store } from "../store";
// The iPhone shell: the main destinations at the foot, with a source and Review pushed over them.
// Archive and No skill open over Sources and Skills, keeping the list underneath for Back.
// Everything inside the screens is the Mac app's own code.
import { settleOpenNotes } from "../open-notes";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Archive, ArrowClockwise, BookOpen, CaretLeft, CaretRight, Check, FileText, GearSix, GraduationCap, House, MagnifyingGlass, Pin, Plus, Rss, XSmall } from "../icons";
import { flushSync } from "react-dom";
import { createContext, memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Boundary } from "../Boundary";
import { FillingLine, useFilling } from "../Filling";
import { AddLink, WaitingLinks, macOnly, retryMessage, type Followed, type Waiting } from "./AddLink";
import { PhoneFeed } from "./Feed";
import { closeFeedPost, dropFeedPost, feedProof, openFeedPost, type FeedPost } from "../feed-actions";
import { useHorizontalDrag, useRowSwipe } from "./row-swipe";
import { LongList, OnScreen } from "../Lite";
import { asksWhat, knowsDue, lastToday, pickerSkills, rememberToday, ReviewPick } from "../ReviewPick";
import { usePullToSearch } from "./pull-search";
import { EmptyStart, Home, rowLine } from "../Home";
import type { Sub } from "../Forge";
import { SkillPage } from "../SkillPage";
import { PhoneSettings } from "./Settings";
import { useSyncJob } from "../Settings";
import { isTauri, libraryDir } from "./tauri-core";
import { planReminders } from "./reminder";
import { followAppearance } from "./appearance";
import { useNativeUndo } from "./native-undo";
import { SkillIcon } from "../IconPicker";
import { copyNote, settleNote, type SideTab } from "../Notes";
import type { LinkTarget } from "../editor/NoteEditor";
import { BAR_OPEN } from "../keys";
import { MoreButton, WithMenu, type MenuAction } from "../Menu";
import { PickBar } from "../PickBar";
import { linesOf, type Line } from "../lines";
import { FIELDS, kindLabel, oneSkill, options, passes, sinceLabel, summary, toggle, type Filter } from "../filters";
import { Palette, snippet } from "../Palette";
import { SkillEditor, SkillSaid, sidebarGroups, skillMade } from "../Skills";
import { TitleField } from "../TitleField";
import { citeSources, copyCited, copyLinks } from "../cite";
import { skillMenu } from "./skill-menu";
import { Exercises } from "../Exercises";
import { manyImportanceActions, sourceImportanceActions } from "../importance";
import { PHONE, courseThumb, fillOwed, inListOrder, inTab, lessonsOf, opt, ore, previewSkills, pullFromMac, rereadLocal, shareOpen, shareSkills, type AddedSource, type PhoneImports, type Item, type Skill, type Today, touched, whileOut } from "../ore";
import { Reader } from "../Reader";
import { Review } from "../Review";
import type { Straight } from "../review-drafts";
import { Thumb } from "../Thumb";
import { ThumbLine } from "../Ring";
import { useToast } from "../Toast";
import { Working } from "../Working";
import { change, type Change } from "../change";
import { skillActions, sourceActions, type Lists } from "../list-actions";
import { motionMs } from "../glide";
import { count, errorText, inQuotes, load, stepLanded, usable, useKeptScroll, wakeOpenScreens, wakeScreens, type Notify } from "../util";

// The reading page's Auto follows the iPhone's Light or Dark mode (D311).
if (PHONE) followAppearance();

/** How far left the screen underneath sits while another covers it, as a share of its width (iOS's push). */
const UNDER = -30;
/** Start animating pushes after the first touch. A screen restored at launch appears in place. */
let touchSlide: KeyframeAnimationOptions | undefined;
function slideOptions() {
  const style = getComputedStyle(document.documentElement);
  return { duration: motionMs("--t-4", 300), easing: style.getPropertyValue("--ease-out").trim() || "ease-out" };
}
// Read the fixed tokens before a push changes the list to inert. A style read during the push
// makes WebKit lay out the whole list before the Reader can ask for its text.
if (PHONE) addEventListener("pointerdown", () => (touchSlide = slideOptions()), { capture: true, once: true });
/** One slide on the motion tokens (DESIGN.md "Motion": what slides in). Nothing under Reduce Motion. */
function slide(el: Element | null | undefined, from: string, to: string) {
  if (!el?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
  return el.animate([{ transform: from }, { transform: to }], touchSlide ?? slideOptions());
}
/** Slides a pushed screen away, then runs what closes it: Back does (and Review's Done), as the edge swipe does. */
const Pop = createContext<(done: () => void) => void>((done) => done());

/** A pushed screen, as iOS pushes one (D331): it slides in from the right while the screen
 *  under it moves a little left, and slides back out on Back. iOS's edge swipes: from the left edge the screen
 *  moves with the finger; let go past a third of
 *  the way (or with a flick) and it slides off and goes back, otherwise it springs back. A screen
 *  with a second page (a source and its note, `.reader`) pages instead: from the right edge to the
 *  note, and from the left edge back to the source, each keeping its scroll. */
function Screen({ onBack, onForward, stay, className, children, covered, locked, toTabs }: { toTabs?: boolean; covered?: boolean; locked?: boolean; onBack: () => void; onForward?: (open: boolean) => void; /** Back is a step inside this screen (a skill's Tries back to the skill): the screen stays. */ stay?: boolean; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const edge = useRef<"left" | "right">("left");
  const strip = useRef<HTMLElement | null>(null);
  const clamp = (dx: number) => (edge.current === "left" ? Math.max(0, dx) : Math.min(0, dx));
  /** The screen under this one: the pushed screen before it, or the tabs. */
  const under = () => {
    let el = ref.current?.previousElementSibling;
    while (el && !el.matches(".phone-full, .phone-shell")) el = el.previousElementSibling;
    return el as HTMLElement | null | undefined;
  };
  /** Where the screen under sits when this one has come `dx` px back off it. */
  const underAt = (dx: number) => `translateX(${dx ? UNDER * (1 - dx / (ref.current?.clientWidth || 1)) : UNDER}%)`;
  useLayoutEffect(() => {
    if (!touchSlide) return;
    slide(ref.current, "translateX(100%)", "none");
    slide(under(), "none", underAt(0));
  }, []);
  /** Off to the right from `dx`, the screen under coming back with it; then `done` takes it away. Once: a second
   *  Back or swipe while it goes is the same leaving. */
  const leaving = useRef(false);
  const leave = useCallback((done: () => void, dx = 0) => {
    const el = ref.current;
    if (leaving.current) return;
    // A note on the leaving screen puts its step on the history now, not when the slide ends and the screen is
    // taken away: a ⌘Z during the slide took back the step before it (real-use round 9).
    void settleOpenNotes();
    const going = el && slide(el, `translateX(${dx}px)`, "translateX(100%)");
    const below = under();
    const tabs = toTabs && !locked && below?.matches(".phone-shell") ? below : null;
    if (tabs) {
      tabs.inert = false;
      tabs.removeAttribute("aria-hidden");
      tabs.querySelector<HTMLElement>(".phone-tabs [aria-current=page]")?.focus({ preventScroll: true });
    }
    if (!el || !going) return done();
    leaving.current = true;
    slide(below, underAt(dx), "none");
    if (tabs) {
      // The exposed part of the tabs is live. Keep the moving surface over the rest,
      // with its controls out of reach. Finish Back before the next action can open
      // another source (or the same Settings), even if the slide hasn't landed yet.
      el.setAttribute("aria-hidden", "true");
      for (const child of el.children) if (child instanceof HTMLElement) child.inert = true;
      const untilGone = new AbortController();
      const finish = () => {
        if (untilGone.signal.aborted) return;
        untilGone.abort();
        if (el.isConnected) flushSync(done);
      };
      for (const event of ["pointerdown", "keydown", "click"]) tabs.addEventListener(event, finish, { capture: true, signal: untilGone.signal });
      going.finished.then(finish, finish);
      return;
    }
    // Held off screen until React takes it away; put back if it is still here (a close that was refused).
    el.style.transform = "translateX(100%)";
    const gone = () => {
      done();
      setTimeout(() => ((leaving.current = false), el.isConnected && (el.style.transform = "")), 100);
    };
    // A slide that was cut short still closes.
    going.finished.then(gone, gone);
  }, [toTabs, locked]);
  useHorizontalDrag(ref, {
    accept: (t) => {
      if (locked || leaving.current) return false;
      // Grab owns the pointer even when the highlight starts inside the Back swipe's 24 pt.
      if (t.target instanceof Element && t.target.closest(".grab-edge")) return false;
      const pages = onForward ? ref.current?.querySelector<HTMLElement>(".reader") : null;
      const noting = !!pages?.classList.contains("noting");
      if (t.clientX <= 24) edge.current = "left";
      else if (pages && !noting && t.clientX >= innerWidth - 24) edge.current = "right";
      else return false;
      strip.current = noting || edge.current === "right" ? (pages ?? null) : null;
      return true;
    },
    begin: (dx) => {
      if (!clamp(dx)) return false;
      if (strip.current) strip.current.classList.add("dragging");
      window.getSelection()?.removeAllRanges();
      // The keyboard goes as the swipe starts, as in iOS.
      (document.activeElement as HTMLElement | null)?.blur();
    },
    move: (raw) => {
      const dx = clamp(raw);
      if (strip.current) return strip.current.style.setProperty("--drag", `${dx}px`);
      ref.current!.style.transform = `translateX(${dx}px)`;
      const below = under();
      if (below) [below.style.transition, below.style.transform] = ["none", underAt(dx)];
    },
    end: (raw, flick, cancelled) => {
      const el = ref.current!;
      const dx = clamp(raw);
      const go = !locked && !cancelled && (Math.abs(dx) > el.clientWidth / 3 || Math.abs(flick) > 0.5);
      if (strip.current) {
        // Set the page at once so it slides on from where the finger let go; React agrees after.
        if (go) strip.current.classList.toggle("noting", edge.current === "right");
        strip.current.classList.remove("dragging");
        strip.current.style.removeProperty("--drag");
        if (go) onForward?.(edge.current === "right");
        return;
      }
      // From where the finger let go: on out, or back into place.
      const below = under();
      if (below) [below.style.transition, below.style.transform] = ["", ""];
      el.style.transform = "";
      if (go && !stay) return leave(onBack, dx);
      // Back into place: let go too soon, or Back here is a step inside this screen.
      slide(el, `translateX(${dx}px)`, "none");
      slide(below, underAt(dx), underAt(0));
      if (go) onBack();
    },
  });
  return (
    <Pop.Provider value={leave}>
      <div className={className} ref={ref} inert={covered} aria-hidden={covered || undefined}>
        {children}
      </div>
    </Pop.Provider>
  );
}

const TABS = [
  { id: "today", Icon: House },
  { id: "feed", Icon: Rss },
  { id: "sources", Icon: BookOpen },
  { id: "skills", Icon: GraduationCap },
] as const;
/** Keep the saved names for the two lists now reached from a tab (D345). */
type TabId = typeof TABS[number]["id"] | "loose" | "archive";
const TAB_NAMES: Record<TabId, string> = { today: "Today", feed: "Feed", sources: "Sources", skills: "Skills", loose: "No skill", archive: "Archive" };

/** The four tabs share a scroller. A list pushed over one gets its own. Each keeps its place
 *  through a tab change and across a relaunch. Pulling on Feed refreshes, elsewhere it searches. */
function LibraryPage({ tab, part, onPull, children }: { tab: TabId; part?: Place["part"]; onPull: () => void; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  usePullToSearch(main, cue, onPull);
  useKeptScroll(main, tab === "sources" ? `phone:sources:${part}` : `phone:${tab}`);
  return (
    <>
      <div className="phone-pull" ref={cue} aria-hidden="true">
        {tab === "feed" ? <ArrowClockwise size={16} /> : <MagnifyingGlass size={16} />}
      </div>
      <main className="phone-page" ref={main}>{children}</main>
    </>
  );
}

/** Give a keyboard or VoiceOver a place to resume when the focused screen disappears (F399). */
function focusDestination() {
  const top = [...document.querySelectorAll(".phone-app > .phone-full")].at(-1);
  const target = top ? top.querySelector<HTMLElement>(".phone-bar .phone-back") : document.querySelector<HTMLElement>(".phone-tabs [aria-current='page']");
  target?.focus({ preventScroll: true });
}

/** Where he was, so a relaunch comes back to it, as Apple's apps do. */
type Place = { tab: TabId; part?: "toread" | "done"; skill: string | null; /** The skill's Tries, or one try's page, open over its page. */ skillSub?: Sub; course?: string | null; settings?: boolean; openId: string | null; /** The source open is a Feed post not kept yet: its title. */ preview?: string; /** It was Done already: he is rereading it. */ done?: boolean; noting?: boolean; side?: SideTab; finishing?: boolean; review: { pick: string[] | null; source?: string; short?: boolean; paused?: { before: string | null; exercise: string; /** The passage whose note led to the skill open over it. */ from?: string } } | null };
export const PLACE = "ore-phone-place";
function loadPlace(): Place {
  try {
    return { tab: "today", skill: null, openId: null, review: null, ...JSON.parse(localStorage.getItem(PLACE) ?? "{}") };
  } catch {
    return { tab: "today", skill: null, openId: null, review: null };
  }
}

/** What a source row does, shared by its swipes and its long-press menu. `retitle` is false when the write failed. */
type RowActions = {
  behindReader: boolean;
  mayAnswer?: Map<string, string[]>;
  archive: (item: Item) => void;
  toggle: (item: Item) => void;
  menu: (item: Item, rename?: () => void) => MenuAction[];
  retitle: (item: Item, title: string) => Promise<boolean>;
  /** A course row: a tap opens its lessons; a long press its menu. */
  course: (id: string) => void;
  courseMenu: (line: Extract<Line, { kind: "course" }>, rename?: () => void) => MenuAction[];
  renameCourse: (line: Extract<Line, { kind: "course" }>, title: string) => Promise<boolean>;
  /** Picking several sources (Mail's Select, the Mac's ⌘-click): the ids picked, or null when a tap opens. */
  picked: string[] | null;
  pick: (id: string) => void;
  /** The library's skills, for the icons at a row's right. */
  skills: Skill[];
};

/** A list row with Mail's swipes (row-swipe.ts): left archives, right moves it between To read and Done. */
function SwipeRow({ id, item, row, onOpen, passage }: { id: string; item: Item; passage?: ReactNode; row: RowActions; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [renaming, setRenaming] = useState(false);
  const filling = useFilling(item.id);
  const picking = useRef(false);
  picking.current = !!row.picked;
  const on = !!row.picked?.includes(item.id);
  const at = Number(load(`ore.pos.${item.id}`) ?? 0) || 0;
  const said = [item.unavailable ? "Unavailable" : rowLine(item, at), row.mayAnswer?.get(item.id)?.[0]].filter(Boolean).join(" · ");
  const line = item.unavailable ? said : passage ?? said;
  const pin = item.pinned_at && <><Pin className="phone-pin" role="img" aria-label="Pinned" />{" "}</>;
  const mine = item.skills.flatMap((id) => row.skills.find((k) => k.id === id) ?? []);
  const { side, swiped } = useRowSwipe(ref, {
    // While he picks, a row only takes taps, as Mail's do in Select.
    on: () => !renaming && !picking.current,
    // An archived row only restores, to the left.
    only: (dx) => (item.archived_at ? Math.min(0, dx) : dx),
    act: (to) => (to === "left" ? row.archive : row.toggle)(item),
  });
  return (
    // Rename… goes after Open, and edits the title in place (Finder, the Mac's rows); not on an archived row.
    // Select starts a pick with this row in it (Files, Photos), in a list only: Today's rows have no pick.
    <WithMenu actions={() => row.menu(item, () => setRenaming(true))}>
      <li id={id}>
        {side && <span className={`phone-swipe ${side}`}>{side === "left" ? (item.archived_at ? "Restore" : "Archive") : item.status === "done" ? "To read" : "Done"}</span>}
        {renaming && (
          <div className="phone-row-rename">
            <Thumb item={item} className="thumb phone-thumb" />
            <TitleField value={item.title} onSave={(t) => row.retitle(item, t)} onClose={() => (flushSync(() => setRenaming(false)), ref.current?.focus({ preventScroll: true }))} />
          </div>
        )}
        {/* Hidden, not gone, while renaming: its swipes and hold are on this element. */}
        <button ref={ref} hidden={renaming} aria-pressed={row.picked ? on : undefined} onClick={() => (row.picked ? row.pick(item.id) : swiped.current || onOpen(item.id))} onTouchEnd={() => setTimeout(() => (swiped.current = false), 350)}>
          {row.picked && <span className="phone-pick-dot" data-on={on || undefined} aria-hidden="true">{on && <Check size={12} />}</span>}
          {/* Matter's and Speechify's row (Tyler, 2026-11-23): a small picture with how far he is on its foot, the
              title, one line of what he picks a source by, and its skills at the right. */}
          <span className="thumb-at">
            <Thumb item={item} className="thumb phone-thumb" />
            {at > 0 && item.status !== "done" && <ThumbLine share={at} />}
          </span>
          {filling ? (
            <span className="phone-title phone-two">
              <span>{item.title}</span>
              <FillingLine filling={filling} row>{pin}</FillingLine>
            </span>
          ) : (
            <span className="phone-title phone-lined">
              <span>{item.title}</span>
              {(line || pin) && <small className={passage ? "palette-passage" : undefined}>{pin}{line}</small>}
            </span>
          )}
          {/* A finished lesson's tick, as in the Mac's list of a course. */}
          {item.course && item.status === "done" && <Check className="done-mark" size={14} weight="bold" aria-label="Done" />}
          {mine.length > 0 && (
            <span className="phone-row-skills" aria-hidden="true">
              {mine.slice(0, 2).map((k) => <SkillIcon key={k.id} icon={k.icon} color={k.color} dot />)}
            </span>
          )}
        </button>
      </li>
    </WithMenu>
  );
}

/** A course as one row (Podcasts' show): its picture, its title and the lesson a tap goes on with; the tap opens its lessons. */
function CourseRow({ id, line, row }: { id: string; line: Extract<Line, { kind: "course" }>; row: RowActions }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [renaming, setRenaming] = useState(false);
  const cover = courseThumb(line.lessons);
  const started = line.lessons.some((l) => l.status !== "inbox");
  return (
    <WithMenu actions={() => row.courseMenu(line, () => setRenaming(true))} hold>
      <li id={id}>
        {renaming && (
          <div className="phone-row-rename">
            <TitleField value={line.title} onSave={(t) => row.renameCourse(line, t)} onClose={() => (flushSync(() => setRenaming(false)), ref.current?.focus({ preventScroll: true }))} />
          </div>
        )}
        <button ref={ref} hidden={renaming} className="phone-course" onClick={() => row.course(line.id)}>
          {cover ? <Thumb item={cover} className="thumb phone-thumb" /> : <span className="thumb phone-thumb none" aria-hidden="true"><GraduationCap size={16} /></span>}
          <span className="phone-title phone-two">
            <span>{line.title}</span>
            <small>{line.next && started ? `${line.next.course!.part} · ${line.next.title}` : count(line.lessons.length, "lesson")}</small>
          </span>
          <CaretRight size={16} aria-hidden="true" />
        </button>
      </li>
    </WithMenu>
  );
}

/** The list stays mounted behind the Reader for its Back swipe. Avoid rebuilding hundreds
 *  of inert rows while reading. Back always renders with current data and handlers. */
const Rows = memo(function Rows({ lines, row, onOpen, place, search }: { lines: Line[]; search?: ReturnType<typeof useSourceSearch>; row: RowActions; onOpen: (id: string) => void; place?: string }) {
  // Keep every title, selection and button available to VoiceOver and scroll restoration.
  // As on the Mac, only build the heavy context menus as their rows approach the screen.
  const list = useId();
  return (
    <ul>
      <LongList place={place}>
        {lines.map((l, i) => {
          const key = l.kind === "course" ? `course:${l.id}` : l.item.id;
          const id = `${list}-${key}`;
          const snip = search?.hits.snip.get(key);
          return (
            <OnScreen id={id} key={key} full={i < 24}>
              {search && snip === "" && <WantsLine id={key} want={search.wantSnippet} />}
              {l.kind === "course" ? <CourseRow id={id} line={l} row={row} /> : <SwipeRow id={id} item={l.item} row={row} onOpen={onOpen} passage={search && snip ? snippet(snip, search.hits.q) : undefined} />}
            </OnScreen>
          );
        })}
      </LongList>
    </ul>
  );
}, (_prev, next) => next.row.behindReader);

/** A source on a skill's Up next shelf (D438): its picture large, 16:10, the title on two
 *  lines and where he is in it. A tap opens it; held, the row's own menu (Archive, Done, Rename…). */
function ShelfCard({ line, row, onOpen }: { line: Line; row: RowActions; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [renaming, setRenaming] = useState(false);
  if (line.kind === "course") {
    const cover = courseThumb(line.lessons);
    return (
      <WithMenu actions={() => row.courseMenu(line)} hold>
        <li>
          <button className="shelf-card" onClick={() => row.course(line.id)}>
            <span className="shelf-pic">{cover ? <Thumb item={cover} className="thumb" iconSize={16} /> : <span className="thumb none" aria-hidden="true"><GraduationCap size={20} /></span>}</span>
            <span className="shelf-title">{line.title}</span>
            <small>{count(line.lessons.length, "lesson")}</small>
          </button>
        </li>
      </WithMenu>
    );
  }
  const item = line.item;
  const at = Number(load(`ore.pos.${item.id}`) ?? 0) || 0;
  const on = !!row.picked?.includes(item.id);
  const said = [item.unavailable ? "Unavailable" : rowLine(item, at), row.mayAnswer?.get(item.id)?.[0]].filter(Boolean).join(" · ");
  return (
    <WithMenu actions={row.picked || renaming ? [] : () => row.menu(item, () => setRenaming(true))} hold>
      <li>
        <button ref={ref} className="shelf-card" disabled={renaming} aria-hidden={renaming || undefined} aria-pressed={row.picked ? on : undefined} onClick={() => row.picked ? row.pick(item.id) : onOpen(item.id)}>
          <span className="shelf-pic thumb-at">
            <Thumb item={item} className="thumb" iconSize={16} />
            {at > 0 && <ThumbLine share={at} />}
            {row.picked && <span className="phone-pick-dot" data-on={on || undefined} aria-hidden="true">{on && <Check size={12} />}</span>}
          </span>
          {!renaming && <span className="shelf-title">{item.title}</span>}
          {!renaming && said && <small>{said}</small>}
        </button>
        {renaming && (
          <div className="phone-row-rename">
            <TitleField value={item.title} onSave={(t) => row.retitle(item, t)} onClose={(byKey) => {
              flushSync(() => setRenaming(false));
              if (byKey) ref.current?.focus({ preventScroll: true });
            }} />
          </div>
        )}
      </li>
    </WithMenu>
  );
}

/** Sources by To read and Done, as one list; `flat`: as given, no sections or courses (Archive, a course's lessons). */
function SourceList({ title, items, onOpen, row, place, head, tools, flat, only, filters = [], empty = "Nothing here yet. Add one with +.", onAdd }: { title?: string; items: Item[] | null; onOpen: (id: string) => void; row: RowActions; /** Where its scroll is kept (LibraryPage). */ place?: string; head?: ReactNode; /** At the title's right: Filter and Select. */ tools?: ReactNode; flat?: boolean; /** The one part shown, picked above the list. */ only?: "toread" | "done"; filters?: Filter[]; empty?: ReactNode; /** An empty library's list opens on the mole and its button, as the Mac's All sources does (D449). */ onAdd?: () => void }) {
  return (
    <div className="phone-sources">
      <div className="phone-list-head">
        {title && <h1>{title}</h1>}
        {tools}
      </div>
      {head}
      {items === null ? null : !items.length && onAdd ? (
        <EmptyStart onAdd={onAdd}>Nothing to read yet. Add a link, any text, a file or a photo with +.</EmptyStart>
      ) : !items.length ? (
        <p className="phone-empty">{empty}</p>
      ) : flat ? (
         <Rows lines={items.map((item) => ({ kind: "item", item }))} row={row} onOpen={onOpen} place={place} />
      ) : (
        ([
          ["toread", "To read", linesOf(items, "toread", filters)],
          ["done", "Done", linesOf(items, "done", filters)],
        ] as const).filter(([id]) => !only || id === only).map(([id, label, lines]) =>
          lines.length ? (
            <section key={id}>
              <h2 className={only && "sr-only"}>{label}</h2>
              <Rows lines={lines} row={row} onOpen={onOpen} place={place && `${place}:${id}`} />
            </section>
          ) : only ? <p key={id} className="phone-empty">{filters.length ? empty : id === "done" ? "Nothing finished yet." : "Nothing left to read. Add one with +."}</p> : null,
        )
      )}
    </div>
  );
}


type RefusedSkill = { name: string; error: string; slot?: string };

/** New skill: a name typed in place, as the Mac's sidebar and Files' New Folder do. Return or a tap
 *  away makes it, and its page opens; empty, it goes away. A name he already has is refused in place. */
function NewSkill({ skills, refused, notify, onEdit, onDone, onFailed }: {
  skills: Skill[];
  notify: Notify;
  refused?: RefusedSkill;
  onEdit: () => void;
  onDone: (made: Skill | null, here?: boolean) => void;
  onFailed: (refusal: RefusedSkill) => void;
}) {
  const slot = useId();
  const [name, setName] = useState(refused?.name ?? "");
  const [busy, setBusy] = useState(false);
  const error = refused?.error;
  // The last rows in Skills sit where the keyboard comes up: the field, and its refusal once shown, stay above it.
  const form = useRef<HTMLFormElement>(null);
  // In braces: an effect may return only its clean-up, and a browser whose scrollIntoView answers with a promise
  // (Chromium does) had React call that promise as one, which took the whole app down (F446).
  useLayoutEffect(() => {
    // Back in Skills the field says why. Only remove the notice for this refusal.
    if (refused?.slot) notify("", "quiet", undefined, undefined, undefined, undefined, refused.slot);
    form.current?.scrollIntoView({ block: "nearest" });
  }, [refused, notify]);
  const create = async () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return onDone(null);
    if (busy) return;
    const taken = skills.find((s) => s.name.toLowerCase() === n.toLowerCase());
    if (taken) return onFailed({ name, error: `“${taken.name}” is taken` });
    setBusy(true);
    try {
      // Undo needs the new skill's ID. Wait for skillMade to put that step on the history.
      const made = await whileOut(ore<Skill>("skills", "add", opt("name", n), opt("collection", "")));
      // As on the Mac, keep the write and its Undo when he has left this field. Leave his new page alone.
      onDone(made, !!form.current && !form.current.closest("[inert]"));
    } catch (e) {
      setBusy(false);
      const error = errorText(e);
      if (!form.current) notify(error, "error", undefined, undefined, undefined, undefined, slot);
      onFailed({ name, error, slot: form.current ? undefined : slot });
    }
  };
  return (
    <form ref={form} className="phone-new-skill" onSubmit={(e) => (e.preventDefault(), void create())}>
      <SkillIcon dot />
      <input
        autoFocus={!refused}
        aria-label="New skill name"
        placeholder="Skill name"
        enterKeyHint="done"
        autoComplete="off"
        value={name}
        readOnly={busy}
        onChange={(e) => {
          if (error) onEdit();
          setName(e.target.value);
        }}
        onBlur={() => !busy && !error && void create()}
        onKeyDown={(e) => e.key === "Escape" && onDone(null)}
      />
      {error && <p className="phone-new-error" role="alert">{error}</p>}
    </form>
  );
}

/** Back slides its screen away, then closes it. `stay`: this Back is a step inside the screen (the note back to its source).
 *  `title`: the screen's name, shown small in the bar once its big title has scrolled up under it (iOS's large title). */
function Back({ label, onClick, stay, title, mark, children, disabled }: { mark?: ReactNode; children?: ReactNode; disabled?: boolean; label: string; onClick: () => void; stay?: boolean; title?: string }) {
  const pop = useContext(Pop);
  const bar = useRef<HTMLElement>(null);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    // The page's own heading, by its words: behind Collected the source still has one.
    const big = title ? [...(bar.current?.parentElement?.querySelectorAll("h1") ?? [])].find((h) => h.textContent?.trim() === title) : null;
    if (!big || !bar.current) return void setSmall(false);
    const top = bar.current.getBoundingClientRect().bottom;
    const watch = new IntersectionObserver(([e]) => setSmall(!!e && !e.isIntersecting && e.boundingClientRect.top < top), { rootMargin: `-${Math.round(top)}px 0px 0px 0px` });
    watch.observe(big);
    return () => watch.disconnect();
  }, [title]);
  return (
    <header className="phone-bar" ref={bar}>
      <button className="phone-back" disabled={disabled} onClick={() => (stay ? onClick() : pop(onClick))}>
        <CaretLeft size={16} aria-hidden="true" /> {label}
      </button>
      {title && (
        <span className="phone-bar-title" data-shown={small || undefined} aria-hidden={!small}>
          {mark}{title}
        </span>
      )}
      {children}
    </header>
  );
}

export function PhoneApp() {
  const [ready, setReady] = useState(() => !isTauri());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = useCallback(() => {
    setBusy(true);
    setError("");
    void libraryDir().then((folder) => folder ? setReady(true) : setError("Ore couldn’t open its folder on this iPhone. Unlock it and try again."), (e) => setError(errorText(e)))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => { if (isTauri()) open(); }, [open]);
  if (ready) return <LibraryApp />;
  if (!error) return <div className="phone-root"><p className="phone-empty phone-opening"><Working label="Opening library" /></p></div>;
  return (
    <div className="phone-app">
      <div className="phone-root">
        <main className="phone-page phone-settings phone-library-choice">
          <h1>Couldn’t open Ore</h1>
          <div className="settings-card phone-settings-found">
            <button className="phone-settings-result" disabled={busy} onClick={() => open()}>Try again</button>
          </div>
          {busy && <Working label="Opening library" />}
          <p className="phone-error" role="alert">{error}</p>
        </main>
      </div>
    </div>
  );
}

function LibraryApp() {
  const [start] = useState(loadPlace);
  const [tab, setTab] = useState<TabId>(start.tab);
  const [part, setPart] = useState<"toread" | "done">(start.part === "done" ? "done" : "toread");
  const rootTab = tab === "archive" ? "sources" : tab === "loose" ? "skills" : tab;
  const child = tab === "archive" || tab === "loose" ? tab : null;
  /** Feed posts open as previews; leaving one keeps it if he highlighted or wrote in it, else drops it (as on the Mac). */
  const previews = useRef(new Map<string, string>(start.openId && start.preview ? [[start.openId, start.preview]] : []));
  const [feedTick, setFeedTick] = useState(0);
  const [items, setItems] = useState<Item[] | null>(null);
  const [archived, setArchived] = useState<Item[] | null>(null);
  /** Live sources filed under no skill, as the Mac's No skill row counts them. */
  const known = useMemo(() => [...(items ?? []), ...(archived ?? [])], [items, archived]);
  const loose = useMemo(() => items?.filter((i) => !i.archived_at && !i.preview && !i.skills.length) ?? null, [items]);
  // The preview includes the entire layout. Edits start from the rows on
  // screen, even if their writes must wait for the library to finish reading.
  const [skillRows, setSkills] = useState<Skill[] | null>(null);
  const skills = skillRows ?? [];
  const editSkills = (change: (all: Skill[]) => Skill[]) => setSkills(all => change(all ?? []));
  const [skillsKnown, setSkillsKnown] = useState(false);
  const [skill, setSkill] = useState<string | null>(start.skill);
  const skillNow = useRef(skill);
  skillNow.current = skill;
  const [skillBar, setSkillBar] = useState<HTMLSpanElement | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [skillError, setSkillError] = useState<string | null>(null);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const error = sourceError ?? skillError ?? inboxError;
  const [openId, setOpenId] = useState<string | null>(start.openId);
  // Back may blur before its tap in WebKit. On closing a source or skill (Back, Archive, Undo),
  // return focus to the screen revealed, including a note a link took him away from (F399, F1195).
  const wasOpen = useRef({ openId, skill });
  useLayoutEffect(() => {
    const left = (wasOpen.current.openId && !openId) || (wasOpen.current.skill && !skill);
    if (left && (!document.activeElement || document.activeElement === document.body)) focusDestination();
    wasOpen.current = { openId, skill };
  }, [openId, skill]);
  /** The source open now, for a callback made while another was (Finish's moment). */
  const openNow = useRef(openId);
  openNow.current = openId;
  const [noting, setNoting] = useState(!!start.noting);
  /** What the page beside the source shows: the note, or what he collected (a tap on the collected count). */
  const [side, setSide] = useState<SideTab>(start.side ?? "note");
  // Once that page has slid away it is the note again, so the edge swipe always brings the note.
  useEffect(() => {
    if (noting) return;
    const t = setTimeout(() => setSide("note"), 300);
    return () => clearTimeout(t);
  }, [noting]);
  const [jumpTo, setJumpTo] = useState<string | undefined>();
  const [finishing, setFinishing] = useState(!!start.finishing);
  /** Finish has recorded the source Done: a relaunch from here on never opens Finish again (its closing moment shows). */
  const [recorded, setRecorded] = useState(false);
  useEffect(() => void (finishing || setRecorded(false)), [finishing]);
  /** `source`: Review this source, only its exercises. While paused on a passage, keep the Reader
   *  that launched Review (if any) separate from the source he is looking at. */
  const [reviewing, setReviewing] = useState<(Place["review"] & { first?: string; straight?: Straight; run: number }) | null>(
    start.review && { ...start.review, first: start.review.paused?.exercise, straight: !!start.review.paused, run: 0 },
  );
  /** A review he starts is its own session, also over one paused under a passage. */
  const startReview = (r: Omit<NonNullable<typeof reviewing>, "run">) => setReviewing((was) => ({ ...r, run: (was?.run ?? -1) + 1 }));
  const [reviewOver, setReviewOver] = useState(false);
  const [exercisesOf, setExercisesOf] = useState<{ item: string } | { skill: string } | null>(null);
  /** The skill whose editor (name, icon, colour, collection) is open. */
  const [editingSkill, setEditingSkill] = useState<string | null>(null);
  /** The course whose lessons are open, pushed over the list it was tapped in. */
  const [course, setCourse] = useState<string | null>(start.course ?? null);
  /** Where the skill's page is: itself, its Tries, or one try's page. Back goes up one. */
  const [skillSub, setSkillSub] = useState<Sub>(start.skill ? (start.skillSub ?? null) : null);
  // Another skill starts on its own page; the one the app reopened on keeps the Tries or try he was in.
  // A plan opened from Today has no Tries or skill page behind it.
  const [directPlan, setDirectPlan] = useState<Sub>(null);
  const subOf = useRef(skill);
  const skillNotes = useRef<{ id: string; direct: Sub }[]>([]);
  useEffect(() => {
    if (subOf.current !== skill) {
      skillNotes.current = [];
      setDirectPlan(null);
      setSkillSub(null);
    }
    subOf.current = skill;
  }, [skill]);
  const viaForge = !!skillSub && skillSub !== directPlan;
  const stayInSkill = viaForge || skillNotes.current.length > 0;
  const [skillFind, setSkillFind] = useState<{ id: string; query: string } | null>(null);
  if (skillFind && skillFind.id !== skill) setSkillFind(null);
  const skillBack = () => {
    setSkillFind(null);
    if (viaForge) return setSkillSub(skillSub === "forge" || skillSub === "note" ? null : "forge");
    const from = backToSourceNote.current;
    const previous = skillNotes.current.pop();
    if (previous) {
      if (from) from.skill = previous.id;
      subOf.current = previous.id;
      setSkill(previous.id);
      setDirectPlan(previous.direct);
      return setSkillSub("note");
    }
    backToSourceNote.current = null;
    if (from && from.skill === skill) {
      setSkill(null);
      open(from.source, undefined, "link");
      setSide("note");
      return setNoting(true);
    }
    setSkill(null);
  };
  const [mayAnswer, setMayAnswer] = useState(() => new Map<string, string[]>());
  const [skillQuery, setSkillQuery] = useState("");
  useEffect(() => setSkillQuery(""), [skill]);
  const [settings, setSettings] = useState(!!start.settings);
  // Join and Off restart the app. Don't open another editor while the last writes drain.
  const switching = !!useSyncJob();
  /** The New skill field at the end of the Skills list. */
  const [naming, setNaming] = useState(false);
  // A refusal belongs to the attempt that made it. A newer name, or Esc, retires that attempt
  // even if its answer comes after leaving Skills. A restored field must not take Search's focus.
  const [attempt, setAttempt] = useState<{ refused?: RefusedSkill }>({});
  const startName = () => (setAttempt({}), setNaming(true));
  const newSkillRef = useRef<HTMLButtonElement>(null);
  /** Add a link from a skill's page files it there. */
  const [adding, setAdding] = useState<{ skill?: string; fileError?: string } | null>(null);
  const [tick, setTick] = useState(0);
  const { notify, progress, clear: clearProgress, view: toast, history, undo, redo } = useToast();
  useNativeUndo(history, undo, redo);
  const actions = useRef([]);
  const [searching, setSearching] = useState(false);
  /** The search the open source was picked from: Back returns to its results, as in Notes and Mail. */
  const searched = useRef<{ q: string; unfolded: Set<string> } | null>(null);
  /** The Feed's Follow sheet: Add's sheet, taking one link to follow. */
  const [following, setFollowing] = useState<boolean | string>(false);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  /** Links he removed whose remove hasn't run yet: a refresh meanwhile doesn't show them again. */
  const removing = useRef(new Set<string>());
  // In the touch's handler, so iOS lets the field take focus and bring up the keyboard.
  const search = () => {
    // A pull can leave the name focused. Give it the same save on blur as a tap before removing the field.
    document.querySelector<HTMLInputElement>(".phone-new-skill input:focus")?.blur();
    searched.current = null;
    setAsking(null);
    flushSync(() => (setNaming(false), setSearching(true)));
  };
  const [feedAt, setFeedAt] = useState<{ url: string } | null>(null);
  const feedRefresh = useRef<(() => void) | null>(null);
  /** Keep Sources' filters together with its scroll position when he goes elsewhere and back. */
  const [filters, setFilters] = useState<Filter[]>([]);
  /** The sources picked to act on together (Mail's Select; the Mac's ⌘-click, D283), or null when a tap opens one. */
  const [picking, setPicking] = useState<string[] | null>(null);
  // A pick belongs to the list it was made in: another list, or a source or review opened over it, ends it.
  useEffect(() => setPicking(null), [tab, skill, course, openId, reviewing]);
  const go = (t: TabId) => {
    if (t === tab) return document.querySelector(child ? ".phone-sublist main" : ".phone-root main")?.scrollTo({ top: 0 });
    backToSourceNote.current = null;
    setTab(t);
    setNaming(false);
    setSkill(null);
    setCourse(null);
  };

  useEffect(() => {
    try {
      localStorage.setItem(PLACE, JSON.stringify({ tab, part: tab === "sources" || tab === "archive" ? part : undefined, skill, skillSub, course, settings, openId, preview: (openId && previews.current.get(openId)) || undefined, done: items ? !recorded && items.some((i) => i.id === openId && i.status === "done") : start.done, noting, side, finishing: finishing && !recorded, review: reviewOver ? null : reviewing && { pick: reviewing.pick, source: reviewing.source, short: reviewing.short, paused: reviewing.paused && (openId || linkedNow.current) ? { ...reviewing.paused, from: linkedNow.current ? backToSourceNote.current?.source : undefined } : undefined } } satisfies Place));
    } catch {}
  }, [tab, part, skill, skillSub, course, settings, openId, noting, side, finishing, recorded, reviewing, reviewOver]);
  /** The Mac's changes have come in: every screen reads again, and the reminders follow a goal met there. */
  const pulled = () => {
    setTick((t) => t + 1);
    wakeScreens();
    void refresh();
    void planReminders();
  };
  // Whether the library has answered for the source the saved place opens on (below, F120).
  const [startKnown, setStartKnown] = useState(!start.openId);
  // A partial list can open a source, but only the first complete one can dismiss a saved place.
  const [confirmed, setConfirmed] = useState(false);
  const [{ refresh, listChange: changeList, preview }] = useState(() => sourceLists({
    ore, items: setItems, archived: setArchived,
    // Every tab but Feed shows sources: the last list, until the files are read.
    cached: start.tab !== "feed",
    error: (reason) => {
      setSourceError(reason);
      // A failed read cannot tell us the saved source is gone. Let the Reader explain (F128).
      if (reason) setStartKnown(true);
      else setConfirmed(true);
    },
    alongside: () => [
      {
        error: setSkillError,
        read: ore<Skill[]>("skills").then((skills) => () => {
          setSkills(skills);
          setSkillsKnown(true);
          void shareSkills(skills.filter((k) => !k.archived));
        }),
      },
      {
        error: setInboxError,
        read: ore<Waiting[]>("inbox").then((inbox) => () => setWaiting(inbox.filter((l) => !removing.current.has(l.id)))),
      },
    ],
  }));
  const listChange = (c: Change) => changeList(notify, c);
  // A place saved for a source that has since left the library (deleted on the Mac, or a new build) opens on
  // where he was before it, not on an error with the source's id.
  const loaded = items !== null;
  const needsList = rootTab !== "feed" || searching || !!skill || !!course;
  useEffect(() => {
    if (!needsList) return;
    preview();
    if (skillRows !== null || !isTauri()) return;
    // A current answer (even an empty list) or an edit beats a late preview.
    void previewSkills().then(early => {
      if (early) setSkills(shown => shown ?? early);
    }).catch(() => { /* The full skills request reports a failure. */ });
  }, [needsList, preview, skillRows]);
  // The same for a Review this source he left open: it goes back to Today, not to an error.
  useEffect(() => {
    if (confirmed && reviewing?.source && !items!.some((i) => i.id === reviewing.source)) setReviewing(null);
  }, [confirmed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Until the library has said the saved source is still there, its reader stays shut over Today: opened at
  // once, it showed `no item matches "01M4…"` for as long as the two lists took to load (F120).
  useEffect(() => {
    const id = start.openId;
    if (!confirmed || !id) return;
    const saved = items!.find((i) => i.id === id);
    // Finished since, here or on the Mac: a new visit starts on Today, not deep in a source he is done with.
    if (saved?.status === "done" && !start.done && !startKnown) {
      setNoting(false);
      setFinishing(false);
      setOpenId(null);
      setSkill(null);
      setCourse(null);
      setTab("today");
    }
    if (saved) return setStartKnown(true);
    // A Feed post he was reading is in no list: it is still there unless it was cleared meanwhile (a day on).
    void (start.preview ? ore("show", id).then(() => [{ id }], () => []) : Promise.resolve(archived ?? []))
      .then((archived) => {
        if (archived.some((i) => i.id === id)) return;
        previews.current.delete(id);
        // Only if he is still on it: he may have opened another source (and its note) meanwhile.
        setOpenId((now) => {
          if (now !== id) return now;
          setNoting(false);
          return null;
        });
      })
      .catch(() => {})
      .finally(() => setStartKnown(true));
    // Once, on the first list: later a missing source is one he just archived from inside it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed]);
  // Links waiting in the inbox (added with +, or shared from another app) are imported here, by the Mac's
  // own importer (D235). One this phone can't read keeps its reason, and the Mac tries it.
  const [reading, setReading] = useState(false);
  const readingNow = useRef(false);
  // The share card's Open (D235): the app comes forward and shows what that shared item became, once it is in.
  const came = useRef(new Map<string, string>());
  const [wanted, setWanted] = useState<string | null>(null);
  const jumping = useRef<() => Promise<void>>(async () => {});
  const jump = useCallback(async () => {
    // A relaunch can cut the module's load short (WebKit rejects the import): nothing was asked for then.
    const want = await shareOpen().catch(() => null);
    if (!want) return;
    setWanted(want);
    await pullFromMac();
    await jumping.current();
  }, []);
  // An episode is in at once (D227); its audio is downloaded and heard after, while the app stays his. Each
  // one that lands wakes the lists and the reader that shows it.
  // A relaunch can cut the module's load short (WebKit rejects the import): the next pass fills it.
  const fill = useCallback(() => void fillOwed(() => (stepLanded({}), void refresh())).catch(() => {}), [refresh]);
  // Asked for while one is running (a share that arrived after it listed the inbox): it runs once more after.
  const readAgain = useRef(false);
  const bringInRef = useRef<() => Promise<void>>(async () => {});
  // Today and Sources list each link coming in with its reason, so a toast there said the same failure twice.
  const comingShown = useRef(false);
  // Skills load after launch. Reading their names must not start another pass over the inbox.
  const importSkills = useRef(skills);
  importSkills.current = skills;
  const reportAdded = useCallback((t: AddedSource | PhoneImports["added"][number]) => {
    const { undo, redo } = importHistory([t], ore, refresh, (at) => setOpenId((id) => id === at ? null : id));
    if (!t.kept) notify(`Added “${t.title}”`, "made", undo, redo);
    else if (undo) notify(addedAgain(t.title, t.filed ?? [], !!t.restored, importSkills.current), "made", undo, redo);
    else notify(`Already here: “${t.title}”`, "info");
  }, [refresh, notify]);
  const bringIn = useCallback(async () => {
    if (readingNow.current) return void (readAgain.current = true);
    readingNow.current = true;
    // Nothing waiting changes no list: reading them all again after every launch's look was a third of a second
    // at 1,900 sources, on a phone still opening (F931).
    let tried = false;
    try {
      if (!(await ore<Waiting[]>("inbox")).length) return;
      tried = true;
      setReading(true);
      const r = await ore<PhoneImports>("inbox", "--import", "--owe");
      for (const a of r.added) {
        came.current.set(a.inbox, a.id);
        reportAdded(a);
      }
      for (const f of r.failed) {
        if (comingShown.current) continue;
        const mac = macOnly(f.error);
        notify(mac ?? retryMessage(`Couldn’t read ${f.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]} here.`), mac ? "info" : "error");
      }
    } catch {
      // The list says what is still waiting.
    } finally {
      readingNow.current = false;
      setReading(false);
      void (tried ? refresh() : Promise.resolve()).then(() => {
        fill();
        if (!readAgain.current) return;
        readAgain.current = false;
        void bringInRef.current();
      });
    }
  }, [refresh, notify, fill, reportAdded]);
  bringInRef.current = bringIn;
  /** A link from Search or from a source's own text: it waits in the inbox as a shared one does, and is brought in now. */
  const addLink = useCallback((url: string) => void ore("inbox", "--add", url).then(() => refresh().then(bringIn), (e) => notify(errorText(e), "error")), [refresh, bringIn, notify]);
  jumping.current = () => refresh().then(bringIn);
  useEffect(() => void (jump(), refresh().then(bringIn), planReminders()), [jump, refresh, bringIn]);
  // The Mac's changes arrive through Ore Sync: read them in when the app comes back, and every 30 s while it shows.
  useEffect(() => {
    const check = () => void (jump(), fill(), pullFromMac().then((changed) => changed && (pulled(), void bringIn())));
    const back = () => !document.hidden && check();
    // Leaving the screen plans the reminders again: today's goes once the goal is met (the Mac's changes, in `pulled`).
    const seen = () => (document.hidden ? void planReminders() : check());
    const every = setInterval(back, 30_000);
    const failed = (e: Event) => notify(`Couldn’t save changes: ${(e as CustomEvent<string>).detail}`, "error");
    // Ore Sync's news (phone/sync.ts): a conflict, a refusal, a sync that failed.
    const synced = (e: Event) => notify((e as CustomEvent<{ text: string; kind: "info" | "error" }>).detail.text, (e as CustomEvent<{ text: string; kind: "info" | "error" }>).detail.kind);
    addEventListener("visibilitychange", seen);
    addEventListener("ore:save-failed", failed);
    addEventListener("ore:sync-said", synced);
    // A long pull from Ore Sync (phone/sync.ts): how far, in the toast at the foot, turned into its result at the end.
    // It saves as it goes, so closing Ore loses nothing: the next open carries on.
    const coming = (e: Event) => {
      const { done, of } = (e as CustomEvent<{ done: number; of: number }>).detail;
      progress(`Bringing in your library: ${done.toLocaleString()} of ${of.toLocaleString()} files`, done / of, undefined, "You can close Ore. It carries on from here next time.", "sync");
    };
    const came = () => notify("Your library is up to date with your Mac.", "info", undefined, undefined, undefined, undefined, "sync");
    const stopped = () => clearProgress("sync");
    addEventListener("ore:sync-progress", coming);
    addEventListener("ore:sync-done", came);
    addEventListener("ore:sync-clear", stopped);
    // A command read the Mac's changes in before it ran (phone/core.ts `freshen`): the screens show them now.
    addEventListener("ore:folder-changed", back);
    return () => (clearInterval(every), removeEventListener("visibilitychange", seen), removeEventListener("ore:save-failed", failed), removeEventListener("ore:sync-said", synced), removeEventListener("ore:sync-progress", coming), removeEventListener("ore:sync-done", came), removeEventListener("ore:sync-clear", stopped), removeEventListener("ore:folder-changed", back));
  }, [refresh, notify, bringIn]); // eslint-disable-line react-hooks/exhaustive-deps

  // The on-screen keyboard covers fixed screens (Review) instead of shrinking them: lift them by its
  // height, and keep the answer's buttons in sight when it opens.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let full = innerHeight, wide = innerWidth;
    let kb = 0;
    const fit = () => {
      // Against the full screen: with some fields iOS also shrinks innerHeight, while fixed screens still
      // lay out on the whole screen. The app is portrait only, so its height doesn't change; a browser window
      // turned or resized is a new screen, measured afresh: its old height read as a keyboard 454 pt tall and
      // Review collapsed to nothing (real-use round 7).
      if (innerWidth !== wide) (wide = innerWidth), (full = innerHeight);
      full = Math.max(full, innerHeight);
      kb = Math.max(0, Math.round(full - vv.height));
      document.documentElement.style.setProperty("--keyboard", `${kb}px`);
      if (!kb) return;
      document.querySelector(".phone-full .review-foot")?.scrollIntoView({ block: "end" });
      const field = document.activeElement;
      if (!(field instanceof HTMLElement)) return;
      // ...but never past the field he is typing in: Edit exercise's question sat above the foot, under the head.
      if (field.closest(".phone-full .review-body")) return field.scrollIntoView({ block: "nearest" });
      // New skill keeps its refusal under it in sight too.
      if (field.closest(".phone-skills")) return (field.closest("form") ?? field).scrollIntoView({ block: "nearest" });
      // The source note is one tall editor: bring the caret, not the editor, into view, once the screen has shrunk.
      if (field.isContentEditable) return void (field.closest(".phone-reader, .phone-skill") && requestAnimationFrame(keepCaret));
      // Every other field, wherever it is (Settings' daily plan sat under the keyboard while a list of screens was kept
      // here): the page gives the keyboard room at its foot (styles.css), sheets and Review lift themselves by it.
      field.scrollIntoView({ block: "nearest" });
    };
    // iOS reveals the caret just above its own keyboard, which leaves it under the note's keyboard bar: as he
    // types past it, scroll the note so the line he is writing stays above the bar (Notes keeps it in sight).
    const keepCaret = () => {
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !field.isContentEditable || !field.closest(".phone-reader, .phone-skill")) return;
      const sel = getSelection();
      // A caret, not a selection he is dragging out: moving the page under his finger would fight the handle.
      if (!sel?.rangeCount || !sel.isCollapsed) return;
      let caret = sel.getRangeAt(0).getBoundingClientRect();
      // On a new empty line WebKit gives the caret no box: use its line's.
      if (!caret.height) {
        const node = sel.focusNode;
        const line = node instanceof Element ? node : node?.parentElement;
        if (!line) return;
        caret = line.getBoundingClientRect();
      }
      let box: HTMLElement | null = field;
      while (box && !(box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY !== "visible")) box = box.parentElement;
      if (!caret.height || !box) return;
      const bar = document.querySelector(".kb-bar")?.getBoundingClientRect().top ?? Infinity;
      const below = caret.bottom + 24 - Math.min(box.getBoundingClientRect().bottom, bar, vv.offsetTop + vv.height);
      if (below > 0) box.scrollTop += below;
    };
    const typed = () => requestAnimationFrame(keepCaret);
    // Focus moved with the keyboard up (iOS's ‹ ›, a tap on the next field) resizes nothing.
    const focused = () => kb && requestAnimationFrame(fit);
    document.addEventListener("focusin", focused);
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    document.addEventListener("selectionchange", typed);
    document.addEventListener(BAR_OPEN, typed);
    return () => {
      document.removeEventListener(BAR_OPEN, typed);
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      document.removeEventListener("selectionchange", typed);
      document.removeEventListener("focusin", focused);
    };
  }, []);

  /** Sources a note's link left, newest last: Back returns to each one's note (Codex UX sweep 9), as iOS pushes. */
  const backTo = useRef<string[]>([]);
  /** The source whose note a link to a skill left: that skill's Back opens it again, on its note (real-use round 13).
   *  Only that skill's: another one reached since has its own way back. */
  const backToSourceNote = useRef<{ source: string; skill: string } | null>(start.review?.paused?.from && start.skill ? { source: start.review.paused.from, skill: start.skill } : null);
  const linkedNow = useRef(false);
  const open = (id: string, at?: string, from?: "link" | "search") => {
    if (from !== "link") {
      backTo.current = [];
      // Opened from a skill a paused Review's passage led to, Back is that skill, and its own Back that passage.
      if (!linkedNow.current) backToSourceNote.current = null;
    }
    if (!from) searched.current = null;
    // A source he opens himself is never held back, the saved one included.
    setStartKnown(true);
    // As on the Mac: the same place asked for again is a new jump.
    setJumpTo((was) => (at && was === at ? (requestAnimationFrame(() => setJumpTo(at)), undefined) : at));
    setFinishing(false);
    setNoting(false);
    setOpenId(id);
  };
  // Leaving and returning is still a change of destination, including Search over the same tab.
  const destination = useRef(0);
  /** Start review waits for today's numbers: going anywhere else meanwhile calls it off. */
  const waitingToStart = useRef(false);
  useLayoutEffect(() => {
    destination.current++;
    if (waitingToStart.current) setAsking(null);
  }, [tab, openId, reviewing, skill, skillSub, course, settings, searching, following, naming, editingSkill, exercisesOf, picking]);
  // Closing Add after success is part of that same request. Opening another sheet is a new one.
  useLayoutEffect(() => { if (adding) destination.current++; }, [adding]);
  /** A post tapped in the Feed opens in the reader as a preview. He went elsewhere, or tapped another
   *  post, while it loaded: it never opens over that, and its preview goes. */
  const openingPost = useRef<{ url: string; at: number } | null>(null);
  const openPost = async (post: FeedPost) => {
    if (openingPost.current?.url === post.url) {
      openingPost.current.at = destination.current;
      return;
    }
    const request = { url: post.url, at: destination.current };
    openingPost.current = request;
    try {
      const r = await openFeedPost(() => ore<{ id: string; title: string; preview: boolean }>("feed", "open", post.url));
      const mine = openingPost.current === request;
      if (mine) openingPost.current = null;
      if (!mine || request.at !== destination.current) {
        if (r.preview && openingPost.current?.url !== post.url) dropFeedPost(previews.current, r.id, ore);
        return;
      }
      if (r.preview) previews.current.set(r.id, r.title);
      open(r.id);
    } catch (e) {
      if (openingPost.current === request) openingPost.current = null;
      notify(errorText(e), "error");
    }
  };
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    const left = lastOpen.current;
    lastOpen.current = openId;
    if (!left || left === openId) return;
    void closeFeedPost(previews.current, left, { notify, run: ore, settle: settleNote, kept: () => void refresh() }).then((closed) => closed && setFeedTick((n) => n + 1));
  }, [openId, notify, refresh]);
  /** A feed followed from the Feed's sheet: said by name, with Undo to unfollow it. What it holds is not said as on
   *  the Mac: its posts are in the list behind the toast, and the phone's toast has two short lines. */
  const followed = (r: Followed, link: string, skill?: string) => {
    setFeedTick((n) => n + 1);
    if (r.already) return go("feed"), void notify(`Already following ${r.feed.title}`, "info");
    const again = () => setFeedTick((n) => n + 1);
    notify(r.found.posts ? `Following ${r.feed.title}` : `Following ${r.feed.title} · ${feedProof(r.found)}`, "info", () => ore("feed", "unfollow", r.feed.url).then(again), () => ore("feed", "follow", link, ...(skill ? ["--skill", skill] : [])).then(again));
  };
  // What a note's [[ link and the keyboard bar's link button pick from, and where a tapped link goes (as on the Mac).
  const targets: LinkTarget[] = useMemo(
    () => [
      ...skills.map((s) => ({ kind: "skill" as const, id: s.id, title: s.name })),
      ...[...(items ?? [])].sort((a, b) => b.captured_at.localeCompare(a.captured_at)).map((i) => ({ kind: "item" as const, id: i.id, title: i.title })),
    ],
    [skills, items],
  );
  // What a link names opens over the note it was tapped in. A skill's page stays under it, so Back from the source
  // is back on it (F1001); from a source's note, Back comes back to that note; a Linked from row (`note`) opens the note it quotes.
  const pendingLink = useRef<{ id: string; note: boolean; at: number } | null>(null);
  const openLink = (t: Omit<LinkTarget, "title">, note = false) => {
    pendingLink.current = null;
    if (t.kind === "skill") {
      if (!skillsKnown && !skillError) {
        pendingLink.current = { id: t.id, note, at: destination.current };
        return;
      }
      if (!skillsKnown || !skills.some((s) => s.id === t.id)) {
        notify(skillError || "That skill is no longer in your library. Edit the link to point somewhere else, or remove it.", "error");
        return;
      }
    }
    const from = noting && openId && openId !== t.id ? openId : null;
    setNoting(false);
    if (t.kind === "item") {
      // From a skill's note, with no source open: the last search didn't lead here.
      if (!openId) searched.current = null;
      open(t.id, t.highlight && `ann:${t.highlight}`, "link");
      if (from) backTo.current.push(from);
      if (note) (setSide("note"), setNoting(true));
    } else {
      backTo.current = [];
      if (!openId && skill && skillSub === "note") {
        if (skill !== t.id) skillNotes.current.push({ id: skill, direct: directPlan });
        // Keep a passage's Review paused through further links.
        if (backToSourceNote.current) backToSourceNote.current.skill = t.id;
      } else {
        skillNotes.current = [];
        // Back still leads to the passage while Review waits under it.
        const passage = from ?? (linkedNow.current ? backToSourceNote.current?.source : undefined);
        backToSourceNote.current = passage ? { source: passage, skill: t.id } : null;
      }
      setOpenId(null);
      setSkill(t.id);
      // A Linked from row quoting a skill's note opens that note (Codex UX sweep 9); from a source's note, Back is that note.
      subOf.current = t.id;
      setDirectPlan(note && (from || skillNotes.current.length) ? "note" : null);
      setSkillSub(note ? "note" : null);
    }
  };
  // A native preview is not proof a skill exists. Follow only if still on the linking note.
  useEffect(() => {
    const link = pendingLink.current;
    if (!link) return;
    if (link.at !== destination.current || (openId && !noting)) pendingLink.current = null;
    else if (skillsKnown || skillError) openLink({ kind: "skill", id: link.id }, link.note);
  });
  /** Back from a source: to the note a link left (on its note, nothing of this source's left over), else out. Back
   *  to a note is a step inside the source's screen (`stay`): it stays, the earlier source in place of this one. */
  const backFromSource = () => {
    const prev = backTo.current.pop();
    if (!prev) {
      if (reviewing?.paused && !linkedNow.current) {
        setReviewing({ ...reviewing, paused: undefined });
        setJumpTo(undefined);
        return setOpenId(reviewing.paused.before);
      }
      setSearching(!!searched.current);
      return setOpenId(null);
    }
    open(prev, undefined, "link");
    setSide("note");
    setNoting(true);
  };
  // What the share card's Open asked for, as soon as it is in the list; given up after half a minute (it
  // couldn't be read here, or another device took it), so it never pulls him out of something later.
  useEffect(() => {
    if (!wanted) return;
    const id = came.current.get(wanted);
    if (id && items?.some((i) => i.id === id)) {
      setWanted(null);
      setReviewing(null);
      open(id);
      return;
    }
    const late = setTimeout(() => setWanted(null), 30_000);
    return () => clearTimeout(late);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, items, reading]);
  /** Text pasted into Add is a source at once: it opens when its sheet was still up, as on the Mac (D109), and the
   *  toast says what happened, each with Undo: new (archived again), filed under a skill too, or back from Archived. */
  const added = (text: AddedSource | undefined, show: boolean) => {
    if (!text) return refresh().then(bringIn);
    const here = destination.current;
    // The refresh can finish after he leaves. Keep the new source and its Undo in either case.
    void whileOut(refresh().then(() => {
      reportAdded(text);
      if (!show || destination.current !== here) return;
      setReviewing(null);
      open(text.id);
    }));
  };
  // What the lists do is written once for the Mac and the iPhone (list-actions.ts); here, how he asks for it.
  const lists: Lists = {
    ore,
    skills,
    items: (f) => setItems((all) => all && f(all)),
    archived: (f) => setArchived((all) => all && f(all)),
    setSkills: editSkills,
    change: listChange,
    skillChange: listChange,
    // The lists' one read brings the skills too.
    reloadSkills: () => {},
  };
  const sources = sourceActions(lists);
  /** Archive from the source's menu: back to the list at once, with Undo, as on the Mac. */
  const archive = (item: Item) => {
    // A swipe finishes after the row slides away. He may already be reading another source.
    setOpenId((id) => id === item.id ? null : id);
    void sources.archive(item);
  };
  const restore = (item: Item) => void sources.restore(item);
  const { moveTo, fileUnder, setImportance, pin } = sources;
  /** The pinned sources of Sources' To read, in their order (inListOrder: oldest pin first). */
  const pinned = () => (items ?? []).filter((i) => i.pinned_at && !i.archived_at && i.status !== "done").sort((a, b) => a.pinned_at!.localeCompare(b.pinned_at!));
  // Move up and Move down only where the list is ordered by pin and holds every pinned source: Sources' To read (a
  // skill's list shows some of them, and Done lists by when each was finished).
  const pinMoves = (item: Item): MenuAction[] => (item.status === "done" || skill || tab !== "sources" ? [] : sources.pinMoves(item, pinned()));
  const [renamingCollection, setRenamingCollection] = useState<{ collection: string; draft?: string } | null>(null);
  // Skills and Search both get the saved skill before the next read. Otherwise the
  // missing-skill check closes its page while the old list is still on screen.
  const madeSkill = (made: Skill, here = true) => {
    flushSync(() => {
      editSkills((all) => all.some((s) => s.id === made.id) ? all : [...all, made]);
      if (here) setSkill(made.id);
    });
    if (here) focusDestination();
    skillMade(made, notify, () => void refresh(), (id) => {
      if (skillNow.current === id) setSkill(null);
    });
    void refresh();
  };
  const menuOf = skillMenu({
    skills,
    actions: skillActions(lists),
    open: (s) => setSkill(s.id),
    review: (s) => startReview({ pick: [s.id] }),
    reviewAll: (pick) => startReview({ pick }),
    exercises: (s) => setExercisesOf({ skill: s.id }),
    edit: (s) => setEditingSkill(s.id),
    copyNote: (s) => void copyNote({ skill: s.id }, notify),
  });
  /** Every listed lesson of a course, whatever this list shows of it. */
  const wholeCourse = (id: string) => (items ?? []).filter((i) => i.course?.id === id);
  /** A course archived from its menu: every lesson, at once, with Undo; out of its lessons' list too. */
  const archiveCourse = (c: Extract<Line, { kind: "course" }>) => {
    setCourse((now) => (now === c.id ? null : now));
    void sources.archiveCourse(c, (items ?? []).filter((i) => i.course?.id === c.id));
  };
  /** What the picked sources can do together: the Mac's pick bar (Mark done or To read, Skills, Archive; Restore in
   *  Archive), each one step with one Undo. The pick ends when it is acted on. */
  const manyActions = (sel: Item[]): MenuAction[] => {
    if (!sel.length) return [];
    const what = count(sel.length, "source");
    // A change that takes them out of this list ends the pick; one the library refused gives it back, as on the Mac:
    // the same tap tries again (real-use round 10).
    const act = (run: () => Promise<boolean>) => () => (setPicking(null), void run().then((ok) => !ok && setPicking((now) => now ?? sel.map((i) => i.id))));
    // Keep visible rows picked for the next action (F1141). As before, a move on the skill page ends the pick.
    const stay = (run: () => Promise<boolean>) => () => void run();
    const moved = skill ? act : stay;
    if (sel.every((i) => i.archived_at)) return [{ id: "restore", label: `Restore ${what}`, run: act(() => sources.restoreMany(sel)) }];
    const to: Item["status"] = sel.every((i) => i.status === "done") ? "reading" : "done";
    return [
      { id: to === "done" ? "done" : "toread", label: `Move ${what} to ${to === "done" ? "Done" : "To read"}`, run: moved(async () => {
        // Keep Mark done → To read available with the same rows in sight.
        const here = destination.current;
        const follow = tab === "sources" && !skill && !course;
        setFiling(picking);
        if (follow) setPart(to === "done" ? "done" : "toread");
        const ok = await sources.moveMany(sel, to);
        if (follow && !ok && destination.current === here) setPart(part);
        setFiling((now) => now === picking ? null : now);
        return ok;
      }) },
      ...(skills.length
        ? [{
            id: "skills",
            label: "Skills",
            run: () => {},
            sub: skills.map((k) => {
              const all = sel.every((i) => i.skills.includes(k.id));
              return { id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: all, run: () => {
                setFiling(picking);
                void sources.fileMany(sel, k, !all).then(() => setFiling((now) => now === picking ? null : now));
              } };
            }),
          }]
        : []),
      { id: "pin", label: sel.every((i) => i.pinned_at) ? `Unpin ${what}` : `Pin ${what} to top`, run: stay(() => sources.pinMany(sel)) },
      { id: "importance", label: "Importance", run: () => {}, sub: manyImportanceActions(sel, skills, (p) => void sources.importanceMany(sel, p)) },
      { id: "copy", label: `Copy ${what} as Markdown`, run: () => void copyCited(citeSources(sel)).then(() => notify(`Copied ${what} as Markdown`), (e) => notify(errorText(e), "error")) },
      { id: "archive", label: `Archive ${what}`, danger: true, run: act(() => sources.archiveMany(sel)) },
    ];
  };
  /** Sources' filter sheet: a field, then its values with how many sources each holds; a tap ticks one and the sheet stays (D286). */
  const live = useMemo(() => (items ?? []).filter((i) => !i.archived_at), [items]);
  const skillLabel = (id: string) => skills.find((k) => k.id === id)?.name ?? id;
  const filterActions = (): MenuAction[] =>
    FIELDS.flatMap((f) => {
      const on = filters.find((x) => x.field === f.id)?.values ?? [];
      const sub = options(live, f.id, skillLabel).map((o) => {
        const k = f.id === "skill" ? skills.find((x) => x.id === o.value) : undefined;
        return { id: o.value || "no-skill", label: o.label, count: o.n, icon: k && <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: on.includes(o.value), keep: true, run: () => setFilters((all) => toggle(all, f.id, o.value)) };
      });
      return sub.length ? [{ id: f.id, label: f.label, run: () => {}, sub }] : [];
    });
  const valueLabel = (f: Filter) => (v: string) => (f.field === "skill" ? (v ? skillLabel(v) : "No skill") : f.field === "kind" ? kindLabel(v) : f.field === "opened" ? sinceLabel(v) : v);
  const select = (list: Item[] | null) => !picking && !!list?.length && (
    <button className="phone-head-tool" onClick={() => setPicking([])}>Select</button>
  );
  const readerOpen = !!openId && (startKnown || openId !== start.openId);
  // Search offers the Mac's choice (D80). Today's main button keeps its own one-tap start.
  const [asking, setAsking] = useState<Today | "loading" | null>(null);
  const askReview = () => {
    const seen = lastToday();
    const choices = pickerSkills(seen, skills, !skillsKnown);
    if (!seen || !knowsDue(seen, choices)) return setAsking("loading");
    if (asksWhat(seen, choices)) setAsking(seen);
    else startReview({ pick: null });
  };
  const gettingToday = asking === "loading";
  const waitSlot = useId();
  useEffect(() => {
    if (!gettingToday) return;
    waitingToStart.current = true;
    const say = (words: string, kind: "progress" | "quiet") => notify(words, kind, undefined, undefined, undefined, undefined, waitSlot);
    // Said once it has taken a moment, so a quick answer never flashes it.
    let said = false;
    const t = setTimeout(() => (said = true, say("Getting today’s exercises…", "progress")), 300);
    return () => {
      waitingToStart.current = false;
      clearTimeout(t);
      if (said) say("", "quiet");
    };
  }, [gettingToday]);
  const choosing = !!asking;
  useEffect(() => {
    if (!choosing) return;
    // A late count cannot reopen a dismissed picker or start a second session.
    const here = destination.current;
    let left = false;
    const start = () => {
      setAsking(null);
      startReview({ pick: null });
    };
    ore<Today>("today").then((today) => {
      if (left) return;
      if (destination.current !== here) return setAsking(null);
      rememberToday(today);
      if (asking !== "loading") setAsking(today.due ? today : null);
      else if (asksWhat(today, pickerSkills(today, skills, !skillsKnown))) setAsking(today);
      else start();
    }, () => {
      if (left || asking !== "loading") return;
      if (destination.current !== here) setAsking(null);
      else start();
    });
    return () => { left = true; };
  }, [choosing]);
  const endReview = () => {
    setReviewing(null);
    void planReminders();
    setTick((t) => t + 1);
  };
  // As on the Mac, refresh a skill left open underneath only on exit. A swipe can beat the rating save.
  const wasReviewing = useRef(false);
  useEffect(() => {
    if (wasReviewing.current && !reviewing) void store.landed(["reviews"]).then(wakeOpenScreens);
    wasReviewing.current = !!reviewing;
  }, [reviewing]);

  // A full screen opens over the tabs, which stay underneath for the swipe back to reveal.
  // Keep the same session underneath the passage (even while it reopens) and a skill its note linked to.
  const linkedSkill = !!reviewing?.paused && !!skill && backToSourceNote.current?.skill === skill;
  const paused = !!reviewing?.paused && (!!openId || linkedSkill);
  linkedNow.current = linkedSkill;
  const review = reviewing && (!reviewing.source || confirmed || items?.some((i) => i.id === reviewing.source && !i.unavailable)) ? (
      <Screen key="review" className="phone-full" onBack={endReview} covered={paused}>
        <Boundary onBack={endReview}>
          <Review
            key={reviewing.run}
            pick={reviewing.pick}
            source={reviewing.source}
            short={reviewing.short}
            first={reviewing.first}
            straight={reviewing.straight}
            skills={skills}
            paused={paused}
            onOpenSource={(item, at, exercise) => {
              setReviewing({ ...reviewing, paused: { before: openId, exercise } });
              open(item, at);
            }}
            // Keep going after the mole's two minutes is a full session, as on the Mac.
            onClose={(again) => (again ? setReviewing({ ...again, run: reviewing.run + 1 }) : endReview())}
            onOver={setReviewOver}
            // Undo or Redo after Review closed changes Today's numbers and what the open skill shows.
            onLogged={() => (setTick((t) => t + 1), wakeOpenScreens())}
            notify={notify}
            // Closed, focus goes to Today's Start review (else the screen's first control), never the page (Codex sweep 3, a11y).
            giveBack={() => [".home .home-go", ".phone-app :is(main, .phone-page) button"].map((q) => document.querySelector<HTMLElement>(q)).find(usable)}
          />
        </Boundary>
      </Screen>
    ) : null;
  const reader = readerOpen && (!review || paused) ? (
      <Screen className="phone-full phone-reader phone-source" onBack={backFromSource} toTabs={!searched.current} onForward={setNoting} stay={backTo.current.length > 0}>
        {/* From the note, Back returns to the source, as the left-edge swipe does. */}
        <Back label={noting ? "Source" : "Back"} title={noting && side === "questions" ? "Collected" : undefined} stay={noting || backTo.current.length > 0} onClick={() => (noting ? setNoting(false) : backFromSource())} />
        <Boundary onBack={() => ((backTo.current = []), setOpenId(null))}>
          <Reader
            key={openId}
            id={openId}
            skills={skills}
            finishing={finishing}
            setFinishing={setFinishing}
            onFinishRecorded={setRecorded}
            notesOpen={noting}
            sideTab={side}
            onShowSide={(t) => (setSide(t), setNoting(true))}
            onCloseSide={() => setNoting(false)}
            onToggleSide={() => setNoting((v) => !v)}
            renameSource={0}
            known={items?.find((i) => i.id === openId && !i.preview) ?? archived?.find((i) => i.id === openId && !i.preview)}
            priority={items?.find((i) => i.id === openId)?.priority}
            onImportance={(item, p) => void setImportance(item, p)}
            actionsRef={actions}
            onArchive={(item) => (item.archived_at ? (setOpenId(null), restore(item)) : void archive(item))}
            lessons={(() => {
              const c = (items ?? []).find((i) => i.id === openId)?.course;
              return c ? lessonsOf(items ?? [], c.id) : undefined;
            })()}
            onOpenLesson={(id) => open(id)}
            onReview={paused ? undefined : (item) => startReview({ pick: null, source: item.id })}
            onExercises={(item) => setExercisesOf({ item: item.id })}
            linkedSource={(href) => sourceFor(items ?? [], href)}
            onAddLink={addLink}
            jumpTo={jumpTo}
            blocked={false}
            targets={targets}
            onOpenLink={openLink}
            onBack={backFromSource}
            onChanged={() => void refresh(openId && !error ? [openId] : undefined)}
            onSkillsChanged={() => void refresh()}
            onDone={() => {
              // Only the source he finished closes: one he opened during the moment's second stays, and so does a
              // Finish he started on it (Codex UX sweeps 16, 17).
              if (openNow.current !== openId) return void refresh();
              setOpenId(null);
              setFinishing(false);
              void refresh();
            }}
            notify={notify}
          />
        </Boundary>
      </Screen>
    ) : null;

  /** Sources as its filters leave it. */
  const shownItems = useMemo(() => (items && filters.length ? items.filter((i) => passes(i, filters)) : items), [items, filters]);
  const skillOf = skills.find((s) => s.id === skill);
  const courseOf = course ? lessonsOf(items ?? [], course) : [];
  const childItems = child === "archive" ? archived : loose;
  const mine = useMemo(() => skill && items ? items.filter((i) => i.skills.includes(skill)) : [], [items, skill]);
  const q = skillQuery.trim();
  // Searched, the sources that match, best first, lessons on their own (the Mac's filter, D203).
  const readingSearch = useSourceSearch(mine, skills, q, confirmed, !!openId);
  const matches = skill && q ? [...readingSearch.byTitle, ...readingSearch.byText] : [];
  // A skill search and a filtered list show individual lessons; otherwise a course stands for them.
  const list = course ? courseOf : skill ? (q ? matches : mine) : child ? childItems : shownItems;
  const grouped = !course && (skill ? !q : child ? child === "loose" : !filters.length);
  const many = picking ? (list ?? []).filter((i) => picking.includes(i.id)
    && (!grouped || !i.course) && (course || skill || child || inTab(i.status, part))) : [];
  // A refused filing puts the rows back. Keep their ids only until it settles, and only for
  // this pick: a new tap starts with the visible rows, even while the write is out.
  const [filing, setFiling] = useState<string[] | null>(null);
  const picked = picking && many.map((i) => i.id);
  if (picked && picked.length !== picking?.length && picking !== filing) setPicking(picked);
  const row: RowActions = {
    behindReader: readerOpen,
    skills,
    picked,
    pick: (id) => setPicking(picked?.includes(id) ? picked.filter((x) => x !== id) : [...(picked ?? []), id]),
    course: setCourse,
    renameCourse: (c, t) => sources.renameCourse(c, [...wholeCourse(c.id), ...(archived ?? []).filter((i) => i.course?.id === c.id)], t),
    courseMenu: (c, rename) => [
      { id: "open", label: c.next && c.next.status !== "inbox" ? "Continue" : "Open", run: () => open((c.next ?? c.lessons[0]!).id) },
      { id: "lessons", label: "Show lessons", run: () => setCourse(c.id) },
      ...(rename ? [{ id: "rename", label: "Rename…", run: rename }] : []),
      sources.courseMove(c, wholeCourse(c.id)),
      ...(skills.length
        ? [{
            id: "skills",
            label: "Skills",
            run: () => {},
            sub: skills.map((k) => {
              const all = wholeCourse(c.id).every((i) => i.skills.includes(k.id));
              return { id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: all, run: () => void sources.fileItems(wholeCourse(c.id), inQuotes(c.title), k, !all) };
            }),
          }]
        : []),
      { id: "importance", label: "Importance", run: () => {}, sub: manyImportanceActions(wholeCourse(c.id), skills, (p) => void sources.importanceMany(wholeCourse(c.id), p, inQuotes(c.title))) },
      ...(c.url ? [{ id: "original", label: "Open original", run: () => void openUrl(c.url!).catch((e) => notify(errorText(e), "error")) }] : []),
      { id: "archive", label: "Archive course", danger: true, divider: true, run: () => archiveCourse(c) },
    ],
    archive: (item) => (item.archived_at ? restore(item) : void archive(item)),
    toggle: (item) => void moveTo(item, item.status === "done" ? "reading" : "done"),
    // Long-press: the Mac row menu, less what needs a Finder or a keyboard.
    retitle: (item, t) => sources.retitle(item.id, item.title, t),
    menu: (item, rename) => [
      { id: "open", label: "Open", run: () => open(item.id) },
      ...(rename ? [{ id: "select", label: "Select", run: () => row.pick(item.id) }] : []),
      ...(item.archived_at ? [{ id: "restore", label: "Restore", run: () => restore(item) }] : [
        // Lists supply their inline editor; Today and the overview bind Rename themselves.
        { id: "rename", label: "Rename…", run: rename ?? (() => {}) },
        { id: "review-source", label: "Review this source", run: () => startReview({ pick: null, source: item.id }) },
        { id: "exercises", label: "Edit exercises…", run: () => setExercisesOf({ item: item.id }) },
        { id: "pin", label: item.pinned_at ? "Unpin" : "Pin to top", run: () => void pin(item) },
        ...pinMoves(item),
        { id: "move", label: item.status === "done" ? "Move to To read" : "Move to Done", run: () => row.toggle(item) },
        ...(item.url ? [
          { id: "original", label: "Open original", run: () => void openUrl(item.url!).catch((e) => notify(errorText(e), "error")) },
          { id: "link", label: "Copy link", run: () => void copyLinks([item], notify) },
        ] : []),
        ...(skills.length
          ? [{ id: "skills", label: "Skills", run: () => {}, sub: skills.map((k) => ({ id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: item.skills.includes(k.id), run: () => void fileUnder(item, k) })) }]
          : []),
        { id: "importance", label: "Importance", run: () => {}, sub: sourceImportanceActions(item, skills, (p) => void setImportance(item, p)) },
        { id: "archive", label: "Archive", danger: true, divider: true, run: () => row.archive(item) },
      ]),
    ],
  };
  // A skill gone from the library (deleted on the Mac) closes its page and note, as a gone source does.
  const skillGone = skillsKnown && !!skill && !skillOf;
  useEffect(() => void (skillGone && setSkill(null)), [skillGone]);
  // However a source was left (Back, archived or deleted from its menu, an error's way out): no note waits behind
  // the next one he opens.
  useEffect(() => {
    if (!openId) backTo.current = [];
  }, [openId]);
  // A course archived or gone (on the Mac) closes its screen.
  const courseGone = confirmed && !error && !!course && !courseOf.length;
  useEffect(() => void (courseGone && setCourse(null)), [courseGone]);
  const removeWaiting = (l: Waiting) => {
    // Keep the descriptor and attachment in core; Undo restores the same entry, including shared files.
    const id = l.id;
    const clear = () => removing.current.delete(id);
    return change(notify, {
      message: l.file ? "Removed the file" : "Removed the link",
      show: (on) => {
        if (!on) return clear();
        removing.current.add(id);
        setWaiting((all) => all.filter((w) => w.id !== id));
      },
      write: (on) => on ? ore("inbox", "--remove", id, "--keep") : ore("inbox", "--restore", id),
      settled: () => (clear(), void refresh()),
    }).then((ok) => ok || void refresh());
  };

  const pickBar = picking && (!review || paused) && !reader && !searching && !adding && <PickBar n={many.length} actions={manyActions(many)} onClear={() => setPicking(null)} />;
  const pushed = !!(skillOf || courseOf.length || settings || review || reader);
  const covered = !!child || pushed;
  // Tries uses the skill's own screen. Only a layer above it takes focus and shortcuts away.
  const skillCovered = !!(reader || (review && !linkedSkill) || courseOf.length || settings ||
    adding || exercisesOf || searching || following || editingSkill || (asking && asking !== "loading"));
  comingShown.current = (rootTab === "today" || rootTab === "sources") && !covered && !openId && !adding && !searching && !following;
  // Only the page in front can announce the read.
  const [checking, setChecking] = useState(false);
  const tryAgain = async () => {
    setChecking(true);
    try {
      await rereadLocal({ lists: false });
      await refresh(undefined, { retry: true });
    } catch (e) {
      setSourceError(errorText(e));
    } finally {
      setChecking(false);
    }
  };
  const waitingForSkills = !skillsKnown && (rootTab === "skills" || rootTab === "today");
  // Today opens on its last numbers (lastToday): a line over them would push them down until the list lands.
  const homeShown = rootTab === "today" && !!lastToday();
  const readError = error && (
    <div className="phone-error">
      <p role="alert">{error}</p>
      <button className="pill-btn" disabled={checking} aria-label={checking ? "Checking…" : undefined} onClick={tryAgain}>
        {checking ? <Working label="Checking…" /> : "Try again"}
      </button>
    </div>
  );
  const readStatus = error ? !searching && readError : (child ? childItems === null : !homeShown && (!loaded || waitingForSkills)) && (
    <p className="phone-empty phone-opening">
      <Working label="Opening your library" />
    </p>
  );
  const closeList = () => {
    flushSync(() => go(rootTab));
    const button = document.querySelector<HTMLElement>(".phone-root .phone-list-link");
    if (button) button.focus({ preventScroll: true });
    else focusDestination();
  };
  const add = (
    <button className="phone-icon phone-add" aria-label="Add a source" onClick={() => (setNaming(false), setAdding({}))}>
      <Plus size={16} aria-hidden="true" />
    </button>
  );

  return (
    <div className="phone-app">
      <div className="phone-shell" inert={covered} aria-hidden={covered || undefined}>
        <div className="phone-root">
          <header className="phone-bar">
            <h1>{TAB_NAMES[rootTab]}</h1>
            {rootTab === "today" && (
              <button className="phone-icon" aria-label="Settings" onClick={() => setSettings(true)}>
                <GearSix size={16} aria-hidden="true" />
              </button>
            )}
            {add}
          </header>
          <LibraryPage tab={rootTab} part={part} onPull={rootTab === "feed" ? () => feedRefresh.current?.() : search}>
            {!child && !skillOf && readStatus}
            {/* A share's Open lands here: what is still downloading or being heard shows where he is looking. */}
            {rootTab === "today" && waiting.length > 0 && (
              <div className="phone-sources phone-coming">
                <WaitingLinks links={waiting} reading={reading} onRemove={removeWaiting} onRetry={() => void bringIn()} />
              </div>
            )}
            {rootTab === "feed" ? (
              <PhoneFeed skills={skills} tick={feedTick} notify={notify} onOpen={openPost} onFollow={() => setFollowing(true)} refresh={feedRefresh} at={feedAt} />
            ) : rootTab === "today" ? (
              <Home
                notify={notify}
            onAdd={() => (setNaming(false), setAdding({}))}
                items={items ?? []}
                empty={items?.length === 0 && !waiting.length}
                skills={skills}
                skillsLoading={!skillsKnown}
                itemsReady={!!items}
                reload={tick}
                onReview={(pick, short, first, straight) => startReview({ pick, short, first, straight })}
                onOpenSource={(id) => open(id)}
                blocked={!!(skill || openId || reviewing)}
                onOpenSkill={(id, sub = null) => {
                  setDirectPlan(sub);
                  subOf.current = id;
                  setSkill(id);
                  setSkillSub(sub);
                }}
                sourceMenu={row.menu}
                onRename={row.retitle}
              />
            ) : rootTab === "skills" ? (
              <div className="phone-skills">
                {/* Only while some source has no skill, as on the Mac: one read with no skill behind it has a place to be found. */}
                {(loose?.length || tab === "loose") ? (
                  <button className="phone-list-link" onClick={() => go("loose")}>
                    <FileText size={16} aria-hidden="true" />
                    <span className="phone-title">No skill</span>
                  </button>
                ) : null}
                {/* The Mac sidebar's order (sidebarGroups): the skills in no collection first, with no heading beside collections. */}
                {/* By place, not name: a heading renamed (or put back by Undo) stays the element that has focus. */}
                {/* Only a collection has a heading here: over the one group of a library with none, "Skills" said the
                    screen's title again, and with no skill at all it stood alone in an empty box. */}
                {sidebarGroups(skills).filter((g) => g.skills.length).map((g, i) => (
                  <section key={i} className={g.collection ? undefined : "bare"}>
                    {g.collection &&
                      (renamingCollection?.collection === g.collection ? (
                        <input
                          className="field phone-collection-name"
                          aria-label="Collection name"
                          defaultValue={renamingCollection.draft ?? g.collection}
                          autoFocus
                          enterKeyHint="done"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            else if (e.key === "Escape") (e.currentTarget.value = g.collection), e.currentTarget.blur();
                          }}
                          onBlur={(e) => {
                            const typed = e.currentTarget.value;
                            setRenamingCollection(null);
                            // Refused, the field opens again with what he typed, to try again (TitleField's way).
                            void menuOf.renameCollection(g.collection, typed).then((ok) => ok || setRenamingCollection({ collection: g.collection, draft: typed }));
                            // Focus goes to the heading it became, not to <body> (Finder after a rename).
                            requestAnimationFrame(() => [...document.querySelectorAll<HTMLElement>(".phone-skills h2[tabindex]")].find((h) => [typed.trim(), g.collection].includes(h.textContent ?? ""))?.focus({ preventScroll: true }));
                          }}
                        />
                      ) : (
                        <WithMenu actions={() => menuOf.collection(g.collection, () => setRenamingCollection({ collection: g.collection }))} hold>
                          <h2 tabIndex={0}>{g.name}</h2>
                        </WithMenu>
                      ))}
                    {g.skills.map((s) => (
                      <WithMenu key={s.id} actions={() => menuOf(s)} hold>
                        <button onClick={() => (setNaming(false), setSkill(s.id))}>
                          <SkillIcon icon={s.icon} color={s.color} dot />
                          <span className="phone-title">{s.name}</span>
                        </button>
                      </WithMenu>
                    ))}
                  </section>
                ))}
                {naming || (attempt.refused && !covered && !searching && !adding) ? (
                  <NewSkill skills={skills} refused={attempt.refused} notify={notify} onEdit={startName} onFailed={(refused) => {
                    setAttempt((current) => current === attempt ? { refused } : current);
                  }} onDone={(made, here = true) => {
                    // Made, the keyboard goes as its page opens (Files' New Folder); let go, focus goes back to New skill.
                    flushSync(() => {
                      if (here) setNaming(false);
                      setAttempt((current) => current === attempt ? {} : current);
                    });
                    if (!made) return newSkillRef.current?.focus({ preventScroll: true });
                    madeSkill(made, here);
                  }} />
                ) : (
                  <button ref={newSkillRef} className="phone-new" onClick={startName}>
                    <Plus size={16} aria-hidden="true" />
                    <span className="phone-title">New skill</span>
                  </button>
                )}
              </div>
            ) : (
              <SourceList
                items={shownItems}
                onOpen={open}
                row={row}
                place="phone:sources"
                filters={filters}
                only={part}
                tools={
                  <>
                    {!!items?.length && (
                      <div className="seg phone-which" role="group" aria-label="Sources shown">
                        {([["toread", "To read"], ["done", "Done"]] as const).map(([id, label]) => (
                          <button key={id} className="seg-item" data-state={part === id ? "on" : "off"} aria-pressed={part === id} onClick={() => {
                            // A tap leaves the destination of a pending Add. A bulk move following its rows doesn't.
                            if (part !== id) destination.current++;
                            setPart(id);
                            setPicking((p) => p && []);
                          }}>{label}</button>
                        ))}
                      </div>
                    )}
                    <span className="fold-fill" />
                    <button className="phone-head-tool phone-list-link" aria-label="Archive" onClick={() => go("archive")}>
                      <Archive size={20} aria-hidden="true" />
                    </button>
                    {!picking && !!items?.length && <MoreButton label="Filter by kind, skill, author or last opened" className="phone-head-tool" icon="Filter" actions={filterActions} />}
                    {select(shownItems)}
                  </>
                }
                head={
                  <>
                    {filters.length > 0 && (
                      <div className="phone-filters">
                        {filters.map((f) => { const one = oneSkill(f, skills); return (
                          <button key={f.field} className="phone-filter-tag" aria-label={`Remove the ${f.field} filter: ${summary(f, valueLabel(f))}`} onClick={() => setFilters((all) => all.filter((x) => x.field !== f.field))}>
                            <span>{one ? <SkillSaid skill={one} /> : summary(f, valueLabel(f))}</span>
                            <XSmall aria-hidden="true" />
                          </button>
                        ); })}
                      </div>
                    )}
                    <WaitingLinks links={waiting} reading={reading} onRemove={removeWaiting} onRetry={() => void bringIn()} />
                  </>
                }
                onAdd={items?.length === 0 && !waiting.length ? () => (setNaming(false), setAdding({})) : undefined}
                empty={
                  filters.length && items?.length ? <>No sources here match these filters. <button className="link clear-filters" onClick={() => setFilters([])}>Clear them</button></>
                  : waiting.length ? "" : undefined
                }
              />
            )}
          </LibraryPage>
          <nav className="phone-tabs" aria-label="Library">
            {TABS.map(({ id, Icon }) => (
              <button key={id} aria-current={rootTab === id ? "page" : undefined} onClick={() => go(id)}>
                <Icon size={16} aria-hidden="true" />{TAB_NAMES[id]}
              </button>
            ))}
            <button aria-label="Search" aria-haspopup="dialog" aria-expanded={searching} onClick={search}>
              <MagnifyingGlass size={16} aria-hidden="true" />Search
            </button>
          </nav>
        </div>
      </div>
      {child && (
        <Screen className="phone-full phone-sublist" toTabs onBack={closeList} covered={pushed}>
          <Back label={TAB_NAMES[rootTab]} title={TAB_NAMES[child]} onClick={closeList}>
            {add}
            <button className="phone-icon" aria-label="Search" onClick={search}>
              <MagnifyingGlass size={16} aria-hidden="true" />
            </button>
          </Back>
          <LibraryPage tab={child} onPull={search}>
            <SourceList
              title={TAB_NAMES[child]}
              head={readStatus}
              items={childItems}
              onOpen={open}
              row={row}
              place={`phone:${child}`}
              flat={child === "archive"}
              tools={select(childItems)}
              empty={child === "archive" ? "Nothing archived. Swipe a source left to archive it." : undefined}
            />
          </LibraryPage>
        </Screen>
      )}
      {linkedSkill && review}
      {/* A skill's page (D46 in one column), pushed from Today or Skills. A source opens over it. */}
      {skill && skillOf && (
        <Screen className="phone-full" onBack={skillBack} toTabs={backToSourceNote.current?.skill !== skill} stay={stayInSkill} covered={skillCovered}>
          <Back label={viaForge ? (skillSub === "forge" || skillSub === "note" ? skillOf.name : "Tries") : stayInSkill || backToSourceNote.current?.skill === skill ? "Back" : TAB_NAMES[tab]} title={skillSub ? undefined : skillOf.name} mark={<SkillIcon icon={skillOf.icon} color={skillOf.color} dot className="palette-icon" />} stay={stayInSkill} onClick={skillBack}>
            {/* The note's Contents goes here (SkillPage puts it in this slot). */}
            <span className="phone-bar-tools" ref={setSkillBar} />
          </Back>
          <div className="phone-page phone-skill">
            <SkillPage
              key={skill}
              skill={skillOf}
              onReview={(item) => startReview({ pick: null, source: item })}
              search={{ value: skillQuery, set: setSkillQuery, keys: () => {} }}
              targets={targets}
              blocked={skillCovered}
              onOpen={openLink}
              onQuestion={(q) => open(q.item, q.id)}
              onOpenSource={(id) => open(id)}
              onOpenAt={(id, at) => open(id, at)}
              onReviewSkill={(short, first, straight) => startReview({ pick: [skill], short, first, straight })}
              sourceMenu={row.menu}
              onRename={row.retitle}
              // What a recap offers to read next: the first of Up next, as the Sources sheet orders it.
              shelf={items ? { toread: inListOrder(items.filter((i) => i.skills.includes(skill) && i.status !== "done")), finished: items.filter((i) => i.skills.includes(skill) && i.status === "done").length, archived: 0 } : undefined}
              unread={!!sourceError}
              onAdded={() => void refresh()}
              onAddSource={() => setAdding({ skill })}
              onSkillChanged={() => void refresh()}
              importance={menuOf(skillOf).find((a) => a.id === "importance")?.sub ?? []}
              onBringBack={() => menuOf(skillOf).find((a) => a.id === "unarchive")?.run()}
              notify={notify}
              onMatches={setMayAnswer}
              findInNote={skillFind?.query}
              onFound={() => setSkillFind(null)}
              sub={skillSub}
              onSub={(sub) => { if (sub !== "note") setSkillFind(null); setDirectPlan(null); setSkillSub(sub); }}
              phone={{ bar: skillBar, onCloseReading: () => setPicking(null), covered: skillCovered || !!(skillSub && skillSub !== "note") }}
            >
              {(() => {
                const { hits } = readingSearch;
                const current = hits.q === q ? readingSearch : undefined;
                const readingRow = { ...row, mayAnswer };
                const found: Line[] = matches.map((item) => ({ kind: "item", item }));
                const next = linesOf(mine, "toread");
                const done = linesOf(mine, "done");
                const coming = q ? [] : waiting.filter((l) => l.skills.includes(skill));
                return (
                  <div className="phone-sources">
                    <WaitingLinks links={coming} reading={reading} onRemove={removeWaiting} onRetry={() => void bringIn()} />
                    {readStatus}
                    {!course && pickBar}
                    {q ? (
                      <>
                        {found.length > 0 && <Rows lines={found} row={readingRow} search={current} onOpen={(id) => open(id, current?.hits.at.get(id))} />}
                        {!readStatus && (!current ? <p className="quiet"><Working label="Searching sources…" /></p>
                          : hits.error ? <p className="quiet" role="alert">Couldn’t search the text: {hits.error} Titles still filter.</p>
                          : !found.length && <p className="quiet">No sources match “{q}”.</p>)}
                      </>
                    ) : (
                      <>
                        {/* Up next as big pictures, a shelf he swipes along (Apple Books' Continue); Done as plain rows. */}
                        <h3 className="sheet-sec">Up next</h3>
                        {next.length ? (
                          <ul className="phone-shelf">
                            {next.map((l) => <ShelfCard key={l.kind === "course" ? `course:${l.id}` : l.item.id} line={l} row={readingRow} onOpen={open} />)}
                          </ul>
                        ) : readStatus || coming.length ? null : (
                          <p className="quiet">Nothing to read. Add one with +.</p>
                        )}
                        {done.length > 0 && (
                          <>
                            <h3 className="sheet-sec">Done</h3>
                            <Rows lines={done} row={readingRow} onOpen={open} />
                          </>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}
            </SkillPage>
          </div>
        </Screen>
      )}
      {/* A course's lessons in order, pushed over the list its row was in; a lesson opens over it. */}
      {courseOf.length > 0 && (
        <Screen className="phone-full" toTabs onBack={() => setCourse(null)}>
          <Back label={skillOf?.name ?? TAB_NAMES[tab]} title={courseOf[0]!.course!.title} onClick={() => setCourse(null)} />
          <div className="phone-page">
            <SourceList title={courseOf[0]!.course!.title} items={courseOf} onOpen={open} row={row} flat />
          </div>
        </Screen>
      )}
      {settings && (
        <Screen className="phone-full" toTabs locked={switching} onBack={() => setSettings(false)}>
          <Back label={TAB_NAMES[tab]} title="Settings" disabled={switching} onClick={() => setSettings(false)} />
          <PhoneSettings switching={switching} reload={tick} notify={notify} />
        </Screen>
      )}
      {!linkedSkill && review}
      {reader}
      {exercisesOf && <Exercises of={exercisesOf} sourceOf={(id) => items?.find((i) => i.id === id)?.title} notify={notify} onOpenSource={open} onClose={() => setExercisesOf(null)} />}
      {asking && asking !== "loading" && (
        <ReviewPick today={asking} skills={pickerSkills(asking, skills, !skillsKnown)}
          onClose={() => setAsking(null)}
          onStart={(pick) => { setAsking(null); startReview({ pick }); }} />
      )}
      {searching && (
        <Palette
          actions={[
            { id: "review", label: "Start review", keywords: ["cards", "quiz"], run: askReview },
            { id: "today", label: "Today", keywords: ["home"], run: () => go("today") },
            { id: "feed", label: "Feed", keywords: ["posts", "blogs", "newsletters"], run: () => go("feed") },
            { id: "follow", label: "Follow a feed…", keywords: ["rss", "newsletter", "blog", "subscribe", "channel"], typed: true, run: () => setFollowing(true) },
            { id: "sources", label: "Sources", keywords: ["library"], run: () => go("sources") },
            ...(loose?.length ? [{ id: "loose", label: "No skill", keywords: ["unfiled", "sources"], run: () => go("loose") }] : []),
          ]}
          recent={[...(items ?? [])].sort((a, b) => touched(b).localeCompare(touched(a))).slice(0, 8)}
          items={items ?? []}
          loading={!confirmed && !sourceError}
          sourceError={sourceError}
          loadingSkills={!skillsKnown && !skillError}
          skillError={skillError}
          retrySources={() => refresh(undefined, { retry: true })}
          skills={skills}
          skill={null}
          onSkill={(id) => setSkill(id)}
          onSkillNote={(id, query) => { setSkillFind({ id, query }); setSkill(id); }}
          onOpen={(id, at) => open(id, at, "search")}
          left={searched}
          onFeed={(url) => (setFeedAt({ url }), go("feed"))}
          onLink={{
            follow: (url) => setFollowing(url),
            add: addLink,
          }}
          onCollection={(collection, rename) => {
            flushSync(() => {
              go("skills");
              setRenamingCollection(rename ? { collection } : null);
            });
            const target = rename ? document.querySelector<HTMLInputElement>(".phone-collection-name")
              : [...document.querySelectorAll<HTMLElement>(".phone-skills h2[tabindex]")].find((h) => h.textContent === collection);
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: "center" });
          }}
          onCreated={madeSkill}
          onClose={() => setSearching(false)}
        />
      )}
      {following && <AddLink notify={notify} follow start={following === true ? undefined : following} onClose={() => setFollowing(false)} onAdded={() => {}} onFollowed={followed} />}
      {(!skill || course) && pickBar}
      {adding && <AddLink notify={notify} skill={adding.skill} fileError={adding.fileError} onClose={() => setAdding(null)} have={known} onOpen={open} onAdded={added} onFollowed={followed}
        onRetryFiles={(fileError) => setAdding({ skill: adding.skill, fileError })} />}
      {editingSkill && skills.some((s) => s.id === editingSkill) && (
        <SkillEditor
          skill={skills.find((s) => s.id === editingSkill)!}
          collections={[...new Set(skills.flatMap((s) => (s.collection ? [s.collection] : [])))]}
          onSaved={() => void refresh()}
          onClose={() => setEditingSkill(null)}
          notify={notify}
        />
      )}
      {toast}
    </div>
  );
}
