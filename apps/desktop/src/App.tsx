import { sourceFor } from "./reader-object";
import { clampSide } from "./split";
import { lastKey } from "./input-mode";
import { useLate, Working } from "./Working";
import { tellUndrafted } from "./drafting";
import { addedAgain, courseAdded, importHistory } from "./import-actions";
import { sourceLists, useSourceSearch, WantsLine } from "./source-rows";
import { ranked } from "./match";
import { AskIcon, ReadIcon, Eye, Archive, ArrowLeft, ArrowRight, CaretRight, Check, Folder, GraduationCap, Pin, Tick, MagnifyingGlass, SidebarSimple, X } from "./icons";
import { ThumbLine } from "./Ring";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { HeadTabs, type HeadTab } from "./HeadTabs";
import { DndContext, useDraggable, useSensor, useSensors } from "@dnd-kit/core";
import { pointer, RowSensor, skillUnder } from "./drag";
import { blankStart, dragRows, type RowPick } from "./marquee";
import { TitleField } from "./TitleField";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { AUDIOBOOK_LABEL } from "./Audiobook";
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { inTextField, is, isNotes, label, useKeymap, type KeyId } from "./keys";
import { AddBox, DropOverlay, type Dropping } from "./Add";
import { copiedFiles, pastesFiles, watchCopies } from "./copied";
import { cancelOre, courseAuthor, courseThumb, inListOrder, lessonsOf, loadSkills, ore, searchFieldsOf, oreJob, opt, PHONE, type AddedCourse, type AddedSource, type InboxImports, type FeedImport, type Item, type Priority, type Skill, type Tab, type Today, inTab } from "./ore";
import { openOriginal, pathOf, revealInFinder } from "./original";
import { Palette, snippet, type Action } from "./Palette";
import { Tutor, TutorBubble, useTutorChat, useUnheard } from "./Tutor";
import { Radio } from "./Radio";
import { PickBar } from "./PickBar";
import { useGlide } from "./glide";
import { lift } from "./carry";
import { morph, morphing, settleMorph } from "./morph";
import { FullText } from "./full-text";
import { CHANNELS } from "./channels";
import { stop as stopAmbience, toggle as playAmbience, ambienceState } from "./ambience";
import { Reader, type PracticeRef } from "./Reader";
import { copyNote, settleNote, setSidebarShown, useSideWidth, type SideTab } from "./Notes";
import type { LinkTarget } from "./editor/NoteEditor";
import { Settings, useReminderAgent, type SettingsSection } from "./Settings";
import { Shortcuts } from "./Shortcuts";
import { SkillIcon } from "./IconPicker";
import { Hint } from "./Hint";
import { LongList, OnScreen } from "./Lite";
import { citeSources, copyCited, copyLinks } from "./cite";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { Boundary } from "./Boundary";
import { comingBackHome, EmptyStart, Home, timeLeft } from "./Home";
import { Feed, feedProof, useFirstFollow, type FeedPost, type FoundFeed } from "./Feed";
import { closeFeedPost, dropFeedPost, openFeedPost } from "./feed-actions";
import { Exercises } from "./Exercises";
import { asksWhat, lastToday, pickerSkills, rememberToday, ReviewPick } from "./ReviewPick";
import { Review } from "./Review";
import type { Straight } from "./review-drafts";
import type { KeepGoing } from "./review-session";
import { useAskChats } from "./Ask";
import { useToast } from "./Toast";
import { courseGroups, lineAfter, lineKey, type Line } from "./lines";
import { toEnd, TYPE_GAP, typeJump, typesTitle } from "./typeahead";
import { store } from "./store";
import { change, type Change } from "./change";
import { skillJump } from "./cite-pills";
import { skillActions, sourceActions, type Lists } from "./list-actions";
import { useMenu } from "./menubar";
import { setQuizShortcut, setTray, trayOn } from "./quick";
import { SkillPage } from "./SkillPage";
import { askDig, useDigResult } from "./Dig";
import { Sidebar } from "./Sidebar";
import { Thumb } from "./Thumb";
import { FilterButton, FilterTags } from "./FilterBar";
import { kindLabel, kindOf, NO_SKILL, onlyNoSkill, passes, type Filter } from "./filters";
import { importanceActions, LEVELS, manyImportanceActions, sourceImportanceActions } from "./importance";
import { CHIP_LOOKS, chipLook, DeleteSkill, setChipLook, SkillChips, SkillEditor, skillMade, SkillPicker } from "./Skills";
import type { Sub } from "./Forge";
import { addArgs, dropPoint, entries, entryName, FILE_TYPES, fileKind, isFeedList, manyAdded, noteImage, pastedHtml, withHtml, type Entry, type FileKind } from "./paste";
import { keepInSync } from "./sync";
import { keepListScroll } from "./list-scroll";
import type { SkillDrop } from "./SkillDrops";
import { forgetView, openOnNote } from "./skill/SkillDesk";
import { count, errorText, focusQuietly, inOrder, inQuotes, load, save, usable, wakeOpenScreens, wakeScreens, useNarrow } from "./util";
import { byline, DETAILS, loadDetails, saveDetails, siteOf, type Detail } from "./details";
import { setTheme, THEMES, useTheme } from "./theme";
import { bigger, DEFAULT_SIZE, FONTS, PAGES, setFont, setPage, setSize, setSpacing, setWidth, smaller, SPACINGS, useReading, WIDTHS } from "./reading";

// dnd-kit rebuilds the listeners for every source when this object changes. Moving the
// keyboard cursor has no effect on what starts a drag.
const ROW_DRAG = { activationConstraint: { distance: 6 } };
/** wry on macOS reports file-drop positions in CSS points (see dropPoint). */
const MAC = navigator.userAgent.includes("Mac");

const LAST_SKILLS = "ore.skills.last";
/** The skills the sidebar showed last time, or none: only a stand-in until `ore skills` answers. */
function lastSkills(): Skill[] {
  try {
    const all: unknown = JSON.parse(load(LAST_SKILLS) ?? "[]");
    return Array.isArray(all) && all.every((s) => s && typeof s.id === "string" && typeof s.name === "string") ? (all as Skill[]) : [];
  } catch {
    return [];
  }
}

/** Whether some source was in no skill last time: it holds the No skill row's place until the sources are read. */
const LAST_LOOSE = "ore.loose.last";

const TABS: { id: Tab; label: string; key: KeyId }[] = [
  { id: "toread", label: "To read", key: "go-toread" },
  { id: "done", label: "Done", key: "go-done" },
];

/** Sources a skill page lists before "Show all". */
const SKILL_CAP = 8;

const lessonFirst = (l: Extract<Line, { kind: "course" }>) => l.next ?? l.lessons[0]!;

const added = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};

/** Which sources the list shows, as folder tabs on the list's rule (D226): To read, Done, and Archived once
 *  there is any. */
function ViewMenu({ status, archived, go }: { status: Tab; archived: boolean; go: (s: Tab, focusList?: boolean) => void }) {
  const views: HeadTab<Tab>[] = [
    { id: "toread", label: "To read", icon: ReadIcon, tone: "read", keys: "go-toread" },
    { id: "done", label: "Done", icon: Check, tone: "done", keys: "go-done" },
    ...(archived || status === "archived" ? [{ id: "archived" as Tab, label: "Archived", icon: Archive, tone: "archived" }] : []),
  ];
  return <HeadTabs label="Sources shown" tabs={views} value={status} onChange={(s) => go(s, false)} />;
}

/** Set once, so it is an icon: its name is on hover. */
function RowDetails({ details, toggle }: { details: Detail[]; toggle: (d: Detail) => void }) {
  return (
    <DropdownMenu.Root modal={false}>
      <Hint text="Which details each row shows">
        <DropdownMenu.Trigger asChild>
          <button className="view-menu" aria-label="Row details">
            <Eye size={14} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
      </Hint>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="popover menu-list" align="start" sideOffset={4} collisionPadding={8}>
          {/* Linear's Display properties: toggling keeps the menu open so he sees the rows change. */}
          {DETAILS.map((c) => (
            <DropdownMenu.CheckboxItem
              key={c.id}
              className="menu-item check"
              checked={details.includes(c.id)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => toggle(c.id)}
            >
              <span className="menu-tick">
                <DropdownMenu.ItemIndicator>
                  <Tick />
                </DropdownMenu.ItemIndicator>
              </span>
              <span className="menu-label">{c.label}</span>
            </DropdownMenu.CheckboxItem>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function empty(status: Tab, keys: Record<KeyId, string>): ReactNode {
  if (status === "toread")
    return (
      <>
        Nothing to read. Paste a link, a file or any text with <b>{label(keys.add)}</b>, or drop files here.
      </>
    );
  if (status === "archived") return <>Nothing archived. Sources you archive land here, ready to restore.</>;
  return (
    <>
      No finished sources yet. Press <b>{label(keys["finish-source"])}</b> in the reader to finish one.
    </>
  );
}

/** The tab and skill filter the app reopens on (To read on first run). */
function lastView(): { status: Tab; skill: string | null; sub: Sub } {
  try {
    const v = JSON.parse(load("ore.view") ?? "{}");
    const skill = typeof v.skill === "string" ? v.skill : null;
    // The skill's Tries or a try's page, as the iPhone keeps (F1104); a try that is gone opens Tries (SkillPage).
    const sub: Sub = skill && typeof v.sub === "string" && (v.sub === "forge" || v.sub.startsWith("try:")) ? v.sub : null;
    return { status: v.status === "done" ? "done" : "toread", skill, sub };
  } catch {
    return { status: "toread", skill: null, sub: null };
  }
}

export function App() {
  useReminderAgent();
  const [items, setItems] = useState<Item[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [sourcesReady, setSourcesReady] = useState(false);
  // The skills as last seen stand in until this launch's answer comes (D299): the sidebar opens
  // whole, where it used to open as three bare words and jump when the icons arrived (F300).
  const [skills, setSkills] = useState<Skill[]>(lastSkills);
  const importSkills = useRef(skills);
  importSkills.current = skills;
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [status, setStatus] = useState<Tab>(() => lastView().status);
  /** Archived sources, for the Archived tab. */
  const [archived, setArchived] = useState<Item[]>([]);
  const [skill, setSkill] = useState<string | null>(() => lastView().skill);
  useDigResult(skill);
  /** Where a skill's page is (its Tries, a try's page): kept with its skill, so another skill opens on its own page. */
  const [subOf, setSubOf] = useState<{ skill: string | null; sub: Sub }>(() => ({ skill: lastView().skill, sub: lastView().sub }));
  const sub = subOf.skill === skill ? subOf.sub : null;
  const setSub = useCallback((s: Sub) => setSubOf({ skill: subSkill.current, sub: s }), []);
  const subSkill = useRef(skill);
  subSkill.current = skill;
  /** What this list's rows show besides the title (D108), remembered per list: each skill's To read,
   *  Done and Archived, and All sources', keep their own. */
  const detailView = `${skill ?? "all"}/${status}`;
  const [detailsTick, bumpDetails] = useReducer((n: number) => n + 1, 0);
  const details = useMemo(() => loadDetails(detailView), [detailView, detailsTick]);
  const toggleDetail = (d: Detail) => {
    saveDetails(detailView, details.includes(d) ? details.filter((x) => x !== d) : [...details, d]);
    bumpDetails();
  };
  /** The row menus' "Show" submenu: toggling keeps it open, so he sees the rows change (Linear's Display properties). */
  const showMenu: MenuAction = { id: "show", label: "Show", divider: true, run: () => {}, sub: DETAILS.map((d) => ({ id: d.id, label: d.label, checked: details.includes(d.id), keep: true, run: () => toggleDetail(d.id) })) };
  const [revealAdded, setRevealAdded] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  /** Sources picked with ⇧ or ⌘ (Linear, Finder), by id; the row actions then act on all of them.
   *  `anchor` is where a ⇧ range starts. */
  const [picked, setPicked] = useState<string[]>([]);
  const anchor = useRef<string | null>(null);
  /** Courses whose lessons are listed under their row (D79): closed by default, remembered. */
  const [openCourses, setOpenCourses] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(load("ore.courses-open") ?? "[]");
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  const toggleCourse = useCallback((id: string, open?: boolean) => {
    setOpenCourses((cur) => {
      const on = open ?? !cur.includes(id);
      const next = on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
      save("ore.courses-open", JSON.stringify(next));
      return next;
    });
  }, []);
  /** The selected row shows only once the arrow keys are used, as in Linear; the pointer hides it again. */
  const [keyed, setKeyed] = useState(false);
  /** The app opens on Home (D58), or in the source whose note he was writing when it closed (Tyler 2026-12-01,
   *  D399): `ore.writing` is the open source once his caret has been in its note, until he leaves it. */
  const [openId, setOpenId] = useState<string | null>(() => load("ore.writing") || null);
  const reopened = useRef(openId);
  /** With no source or skill page open: Home (D58, where the app opens) or the sources list. */
  const [place, setPlace] = useState<Place>("home");
  /** Review mode (D59) over the window, for these skills (null: all). */
  /** `run` counts sessions, so "Keep going" mounts a fresh Review. */
  /** `paused`: the source he opened from a card (Open in source); Review waits, hidden, on the same card. */
  const [reviewing, setReviewing] = useState<{ pick: string[] | null; source?: string; short?: boolean; first?: string; straight?: Straight; run: number; paused?: string } | null>(null);
  /** What to review (D80), asked by ⌘R and the palette; Home asks from its own button. */
  const [asking, setAsking] = useState<Today | null>(null);
  const [homeTick, setHomeTick] = useState(0);
  /** A highlight the reader scrolls to when it opens (a question on the skill page, D47). */
  const [jumpTo, setJumpTo] = useState<string | undefined>(undefined);
  /** A ⌘K match in a skill note: the words to find there, until the skill page has. */
  const [skillFind, setSkillFind] = useState<string | undefined>(undefined);
  const [finishing, setFinishing] = useState(false);
  const [renameSource, setRenameSource] = useState(0);
  const readerActions = useRef<MenuAction[]>([]);
  const [readerPractice] = useState<PracticeRef>(() => ({ current: null, pending: null }));
  const [palette, setPalette] = useState(false);
  /** Leaves Review as Esc does, without its end screen: a palette action run over Review goes there instead. */
  const leaveReview = useRef<(() => Promise<void>) | null>(null);
  // The tutor (D128): open, and the thread so far (kept while he moves around the app).
  const [tutorOpen, setTutorOpen] = useState(false);
  // What he has selected in the Reader (the highlight whose popup is open), for the tutor's "Selected" chip
  // (D380). The popup shuts as he clicks into the tutor's field, so the last one is kept with when it shut.
  const [chosen, setChosen] = useState<string | null>(null);
  const lastChosen = useRef<{ words: string; at: number } | null>(null);
  const choose = useCallback((words: string | null) => setChosen((was) => {
    if (was && !words) lastChosen.current = { words: was, at: Date.now() };
    return words;
  }), []);
  const [radioOpen, setRadioOpen] = useState(false);
  // Floating over the corner (Notion AI's default) or docked at the right, as he last chose (D128).
  const [tutorDock, setTutorDock] = useState(() => load("ore.tutor.fit") === "dock");
  const tutorDocked = tutorOpen && tutorDock;
  const openItemRef = useRef<{ id: string; title: string } | undefined>(undefined);
  const pageSkillRef = useRef<{ id: string; name: string } | undefined>(undefined);
  const tutorFrom = useRef<HTMLElement | null>(null);
  const openTutor = (message?: string) => {
    const scope = pageSkillRef.current;
    if (message) tutor.ask({ message, ...(openItemRef.current ? { item: openItemRef.current.id, title: openItemRef.current.title } : {}) }, scope ? [{ kind: "skill", id: scope.id, name: scope.name }] : []);
    if (!tutorOpen) tutorFrom.current = document.activeElement as HTMLElement | null;
    setTutorOpen(true);
  };
  const closeTutor = () => {
    const from = tutorFrom.current;
    // Focus moves only if the tutor had it (or nothing did): put away with ⌘J while he types in his note, it stays there.
    const now = document.activeElement;
    const had = !now || now === document.body || !!now.closest("aside.tutor:not(.review-chat)");
    // The ✦ that opened it is hidden while the tutor is open: focus goes to the one that comes back.
    flushSync(() => setTutorOpen(false));
    if (!had) return;
    // So is the bubble it said a reply from (D159): focus goes to the mole beside it. Opened with nothing focused
    // (its shortcut, ⌘K) or from something gone since, focus goes to the mole too: the tutor's own button.
    const back = from && from !== document.body && from.isConnected ? from : document.querySelector<HTMLElement>(".tutor-bubble:not(.review *)");
    if (back) focusQuietly(back);
  };
  const [adding, setAdding] = useState(false);
  /** Feed's Follow opened the add box: it takes one link and follows it (F385). Ends with the box. */
  const [following, setFollowing] = useState(false);
  useEffect(() => void (adding || setFollowing(false)), [adding]);
  const [help, setHelp] = useState(false);
  /** Edit exercises…: the exercises of one source or skill, from its menu. */
  const [exercisesOf, setExercisesOf] = useState<{ item: string } | { skill: string } | null>(null);
  /** Settings (⌘,) and the section it opens on (undefined: the last one he looked at). */
  const [settings, setSettings] = useState<false | { section?: SettingsSection }>(false);
  const [editing, setEditing] = useState<string | null>(null);
  /** The skill editor opened from Rename…, with its name in edit. */
  const [renaming, setRenaming] = useState(false);
  /** The skill whose delete dialog is open. */
  const [deleting, setDeleting] = useState<string | null>(null);
  const editSkill = useCallback((id: string, rename = false) => {
    setRenaming(rename);
    setEditing(id);
  }, []);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(load("ore.recent") ?? "[]");
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  const [hideSidebar, setHideSidebar] = useState(() => load("ore.sidebar") === "collapsed");
  // Its edge drags it from 180 (the title bar's buttons and a short skill name still fit) to 360, or 40% of a
  // narrow window so the content keeps its room (D44, D193). Everything sized off the sidebar reads --sidebar.
  /** Set once toggleSidebar exists below: the sidebar's edge dragged past its narrowest hides it (D304). */
  const foldSidebar = useRef<() => void>(undefined);
  const sideWidth = useSideWidth("ore.sidebarwidth", 216, 180, { left: true, share: 0.4, cap: 360, fold: () => foldSidebar.current?.() });
  useLayoutEffect(() => document.documentElement.style.setProperty("--sidebar", `${sideWidth.width}px`), [sideWidth.width]);
  const [notesOpen, setNotesOpen] = useState(() => load("ore.mynotes") !== "closed");
  const [sideTab, setSideTab] = useState<SideTab>(() => {
    const t = load("ore.sidetab");
    return t === "questions" || t === "original" ? t : "note";
  });
  const { width, size, page, font, spacing } = useReading();
  const theme = useTheme();
  const keys = useKeymap();
  /** Files dragged over the window: their kinds, and the skill they would go to (null: no skill). */
  const [dropping, setDropping] = useState<{ kinds: (FileKind | null)[]; skill: string | null } | null>(null);
  /** A source row being dragged: the row, the skill under the pointer, and where a pinned one would land among the
   *  pinned (Raycast's pinned reorder). */
  type RowDrag = { item: Item; course?: Extract<Line, { kind: "course" }>; many?: Item[]; skill: string | null; gap?: PinGap | null; at: { x: number; y: number } };
  const [rowDrag, setRowDrag] = useState<RowDrag | null>(null);
  const pinGapUnder = (d: RowDrag) => (!d.many && !d.course && d.item.pinned_at && !skillUnder() ? pinGap(pointer!, listRef.current) : null);
  /** The sidebar skill under a Continue reading row dragged from Home (F10), lit as the lists light theirs. */
  const [homeDrop, setHomeDrop] = useState<string | null>(null);
  const rowSensors = useSensors(useSensor(RowSensor, ROW_DRAG));
  const { notify, progress, clear: clearToast, view: toast } = useToast();
  const tutor = useTutorChat(notify);
  const asks = useAskChats(notify);
  const unheard = useUnheard(tutor.turns, tutorOpen);
  const listRef = useRef<HTMLDivElement>(null);

  const [{ refresh, listChange: changeList }] = useState(() => sourceLists({
    ore, items: setItems, archived: setArchived, error: setListError, cached: true, confirmed: () => setSourcesReady(true),
  }));
  const listChange = (c: Change) => changeList(notify, c);

  // Which reads of the skills land, against every write to a skill from any screen (`skills` in the window's store).
  const skillReads = useRef(store.reader()).current;
  /** Loads skills and drops a saved skill filter whose skill no longer exists. */
  const reloadSkills = useCallback(() => {
    const read = skillReads.begin(["skills"]);
    loadSkills().then(
      (all) => {
        // A read from before a later layout write (an Undo) would put its step back; that write reads again.
        if (!read.lands()) return;
        setSkills(all);
        setSkillsLoading(false);
        save(LAST_SKILLS, JSON.stringify(all));
        setSkill((k) => (k && !all.some((s) => s.id === k) ? null : k));
      },
      // Only a successful list, including an empty one, supersedes the
      // skills Today verified for the picker (D80).
      (e) => {
        if (!read.newest()) return;
        notify(errorText(e), "error", undefined, undefined, undefined, undefined, "skills");
      },
    );
  }, [notify]);
  useEffect(() => store.follow("skills", reloadSkills), [reloadSkills]);

  /** Loads the sources and the skills, at launch, on return and on a Try again after `ore` failed. */
  const reload = useCallback(() => {
    const lists = refresh();
    reloadSkills();
    return lists;
  }, [refresh, reloadSkills]);
  useEffect(() => {
    // A discarded development mount must not consume the launch snapshot.
    let live = true;
    queueMicrotask(() => { if (live) reload(); });
    return () => { live = false; };
  }, [reload]);
  // Links added on the iPhone wait in the library's inbox (D223): the Mac imports them when it opens or comes
  // back to the front, and the lists read in whatever else the phone changed meanwhile.
  useEffect(() => {
    let busy = false;
    const fromPhone = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await inOrder("inbox", () => ore<InboxImports>("inbox", "--import"));
        const waiting = new Map(r.errors.map((e) => [e.id, e.error]));
        const fresh = r.added.filter((a) => !a.kept && !waiting.has(a.inbox));
        if (fresh.length) {
          const { undo, redo } = importHistory(fresh, ore, reload);
          notify(fresh.length === 1 ? `Added ${inQuotes(fresh[0]!.title)} from your iPhone` : `Added ${fresh.length} sources from your iPhone`, "info", undo, redo);
        }
        for (const a of r.added.filter((a) => a.kept || waiting.has(a.inbox))) {
          const { undo, redo } = importHistory([a], ore, reload);
          const reason = waiting.get(a.inbox);
          if (reason) {
            notify(`“${a.title}” from your iPhone is incomplete. ${reason}`, "error", undo, redo);
            continue;
          }
          const restored = "lessons" in a ? a.restored.length > 0 : !!a.restored;
          const message = undo ? addedAgain(a.title, a.filed ?? [], restored, importSkills.current, [], false, "lessons" in a ? a.filings : undefined) : `Already here: ${inQuotes(a.title)}`;
          notify(`${message} (from your iPhone)`, "info", undo, redo);
        }
        for (const f of r.failed) if (!r.added.some((a) => a.inbox === f.id)) notify(`Couldn’t add ${f.url} from your iPhone: ${f.error}`, "error");
        if (r.added.length || r.filled?.length) reload();
      } catch (e) {
        notify(`Couldn’t bring in links from your iPhone: ${errorText(e)}`, "error");
      } finally {
        busy = false;
      }
    };
    // A moment after launch: the calls that draw Home go first (each `ore` call is a process of its own).
    const first = setTimeout(() => void fromPhone(), 1500);
    // Only after a real absence (10 s away): a click on a menu or a dialog closing doesn't reload the lists.
    let left = 0;
    // Focus moving into the video player (an iframe) blurs the window too: that isn't away.
    const away = () => setTimeout(() => document.activeElement?.tagName !== "IFRAME" && (left = Date.now()));
    const back = () => {
      if (!left || Date.now() - left < 10_000) return;
      left = 0;
      reload();
      void fromPhone();
      wakeScreens();
    };
    addEventListener("blur", away);
    addEventListener("focus", back);
    return () => (clearTimeout(first), removeEventListener("blur", away), removeEventListener("focus", back));
  }, [notify, reload]);

  useEffect(() => save("ore.view", JSON.stringify({ status, skill, sub })), [status, skill, sub]);
  // Ore Sync, when he turned it on (Settings › Ore Cloud): what it brought from the iPhone is read in at once.
  useEffect(() => keepInSync(() => (reload(), wakeScreens()), (text, kind) => notify(text, kind)), [notify, reload]);

  const openSource = useCallback((id: string, at?: string) => {
    lift(id);
    // The same place asked for again (a citation or search match clicked twice) is a new jump: the Reader lands on a change.
    setJumpTo((was) => (at && was === at ? (requestAnimationFrame(() => setJumpTo(at)), undefined) : at));
    setCursor(id);
    setFinishing(false);
    setOpenId(id);
    setRecent((r) => {
      const next = [id, ...r.filter((x) => x !== id)].slice(0, 7);
      save("ore.recent", JSON.stringify(next));
      return next;
    });
  }, []);

  /** Where he is; a new object each time he moves, so an add can tell whether he moved on while it ran. */
  const where = useMemo(() => ({ openId, skill, status, place }), [openId, skill, status, place]);
  const viewRef = useRef(where);
  viewRef.current = where;

  /** `ore add` each entry in turn, filed under the skills in `to`. One source added by hand opens in the
   *  reader (D109), filed or not (a source needs no skill; its byline's faint Skill is there to file it);
   *  Undo archives it and goes back.
   *  Otherwise (a list, a course, Learn this, or he moved on or was reading while it was added) he stays
   *  where he is: the toast says what went in, with Show (the last one selected in To read, on the open
   *  skill's page if it's one of them, else the first one's) and Undo (archives what was new). Returns the first error (shown as a toast unless the caller shows it)
   *  and the entries that failed, so the add box can keep only those and a retry never adds the rest twice. */
  /** Follows the feeds of an OPML file (set below, beside ⌘N's Follow). */
  const feedListRef = useRef<(path: string, to: string[], toastError: boolean) => Promise<string | null>>(async () => null);
  const addSources = useCallback(
    async (all: Entry[], to: string[], toastError = true, forQuestion?: string): Promise<{ failure: string | null; failed: Entry[]; first: string | null; cancelled: boolean }> => {
      // Another reader's export of what he follows: its feeds are followed, the rest added as sources.
      const lists = all.filter(isFeedList);
      const listFailed: Entry[] = [];
      let listFailure: string | null = null;
      for (const e of lists) {
        const why = await feedListRef.current(e.path, to, toastError);
        if (why) (listFailed.push(e), (listFailure ??= why));
      }
      const list = all.filter((e) => !isFeedList(e));
      if (!list.length) return { failure: listFailure, failed: listFailed, first: null, cancelled: false };
      let last: Pick<AddedSource, "id" | "title" | "status"> | null = null;
      // Cancel on the toast stops the entry being added (`ore` takes out what it wrote) and skips the
      // rest; the entries already in stay, as Finder keeps the files a cancelled copy finished.
      const job = `add-${Date.now()}-${Math.random()}`;
      let cancelled = false;
      const stopped: Entry[] = [];
      const cancel = PHONE ? undefined : () => ((cancelled = true), void cancelOre(job));
      let first: string | null = null;
      /** Where he was when the add began: an add that finishes after he moved on never takes him away. */
      const from = viewRef.current;
      let failure: string | null = null;
      const failed: Entry[] = [];
      const results: (AddedSource | AddedCourse)[] = [];
      let added = "";
      let here = 0;
      for (const [i, e] of list.entries()) {
        if (cancelled) {
          stopped.push(e);
          continue;
        }
        const { args, stdin } = addArgs(e);
        const course = args.includes("--course");
        // A list fills its bar entry by entry; a course by lesson, as `ore add --course` reports each one;
        // audio as it is transcribed (D96).
        progress(course ? "Reading the course…" : list.length > 1 ? `Adding ${i + 1} of ${list.length}…` : "Adding…", list.length > 1 && !course ? i / list.length : undefined, cancel);
        // A tutor reply streams on the same channel (its payload has no count).
        const stop = await listen<{ done: number; of: number; label: string }>("ore-progress", ({ payload: p }) =>
          cancelled || typeof p.done !== "number" || p.label === AUDIOBOOK_LABEL || progress(course ? `Adding “${p.label}”` : `${p.label}…`, p.done / p.of, cancel, course ? `Lesson ${p.done + 1} of ${p.of}` : undefined),
        ).catch(() => () => {});
        try {
          const r = await oreJob<AddedSource | AddedCourse>(job, stdin, ...args, ...to.map((k) => opt("skill", k)), ...(forQuestion ? [opt("for", forQuestion)] : [])).finally(stop);
          if (!("lessons" in r) || r.first) results.push(r); // not a course whose every lesson failed
          if ("lessons" in r) {
            // A course (D79): every lesson it could add, in order; adding the link again adds only the lessons still missing.
            last = r.lessons[0] ?? r.first ?? last;
            const c = e.kind === "link" && e.update && !r.lessons.length && !r.filled.length && !r.failed.length ? { added: `No new lessons in ${inQuotes(r.course.title)}`, here: true, failure: undefined } : courseAdded(r, skills, to);
            added = c.added;
            if (c.here) here++;
            if (c.failure) {
              failure ??= c.failure;
              failed.push(e);
            }
          } else {
            last = r;
            first ??= r.id;
            if (r.kept) {
              here++;
              added = addedAgain(r.title, r.filed ?? [], !!r.restored, skills, to, r.status === "done");
            }
          }
        } catch (err) {
          if (cancelled) {
            stopped.push(e);
            continue;
          }
          failure ??= list.length > 1 ? `${entryName(e)}: ${errorText(err)}` : errorText(err);
          failed.push(e);
        }
      }
      await refresh();
      // Filed under an archived skill, it brought the skill back (D173).
      if (results.some((r) => r.revived?.length)) reloadSkills();
      const at = last?.id;
      // Show opens the tab it is in: a source he finished is under Done.
      const done = last?.status === "done";
      const show = () => {
        if (!at) return;
        setStatus(done ? "done" : "toread");
        setPlace("sources");
        setSkill((k) => (k && to.includes(k) ? k : (to[0] ?? null)));
        setSub(null);
        setSkillFind(undefined);
        setCursor(at);
        setKeyed(true);
        setRevealAdded(at);
        setOpenId(null);
        setFinishing(false);
      };
      // One source added by hand, while not reading and still where he was: it opens (D109).
      const stillHere = !from.openId && viewRef.current === from;
      const opens = !!at && !failure && !forQuestion && list.length === 1 && !!first && first === at && stillHere;
      if (opens) openSource(at);
      else if (at && failure && stillHere) show();
      const message = list.length > 1 ? manyAdded(results.length, here) : added || (last ? `Added “${last.title}”` : "");
      const { undo, redo } = importHistory(results, ore, reload, opens ? (source) => setOpenId((id) => id === source ? null : id) : undefined);
      if (failure) {
        if (toastError) notify(failure, "error");
        else clearToast();
        // What did go in before one failed is still his to take back with ⌘Z.
        if (message && undo) notify(message, "quiet", undo, redo);
      } else if (message) notify(message, "info", undo, redo, opens ? undefined : show);
      return { failure, failed: [...failed, ...stopped], first, cancelled };
    },
    [notify, progress, refresh, skills, openSource, reloadSkills, reload],
  );

  /** New sources go where he works: the skill whose page is open, or inside a source the skill it sits under in
   *  the sidebar (`sideSkill` below; F2314), else no skill. Never an archived one he isn't on the page of: a source
   *  filed there brings the skill back (D173). */
  const filed = openId ? [...(items ?? []), ...archived].find((i) => i.id === openId)?.skills.filter((k) => skills.some((s) => s.id === k && !s.archived)) : undefined;
  const here = !openId ? skill : skill && filed?.includes(skill) ? skill : filed?.[0];
  const addTo = here && skills.some((s) => s.id === here) ? here : null;

  const files = (paths: string[]): Entry[] => paths.map((path) => ({ kind: "file", path }));
  /** The files he picks in the system's Open panel; none when he cancels. */
  const chooseFiles = useCallback(async () => {
    const picked = await openDialog({ multiple: true, directory: false, filters: [{ name: "Sources", extensions: FILE_TYPES }] });
    return picked === null ? [] : Array.isArray(picked) ? picked : [picked];
  }, []);
  const pickFiles = useCallback(async () => {
    setAdding(false);
    const paths = await chooseFiles();
    if (paths.length) await addSources(files(paths), addTo ? [addTo] : []);
  }, [addSources, addTo, chooseFiles]);

  // Dropping files: onto a skill in the sidebar files them there; anywhere else, under the open skill
  // page or in All sources. The webview gets no DOM drag events for files, so the target is found from the
  // pointer position Tauri reports (see dropPoint).
  const dropRef = useRef({ addSources, addTo });
  dropRef.current = { addSources, addTo };
  // Images dropped on a note go into the note, as in Notion (NoteEditor shows where and puts them in).
  useEffect(() => {
    let kinds: (FileKind | null)[] = [];
    let paths: string[] = [];
    let note: HTMLElement | null = null;
    const target = (p: { x: number; y: number }) => {
      const { x, y } = dropPoint(p, MAC, devicePixelRatio);
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-skill]");
      return el ? el.dataset.dropSkill || null : dropRef.current.addTo;
    };
    /** The note under the pointer, when every file dragged is an image a note can hold. */
    const noteAt = (p: { x: number; y: number }) => {
      if (!paths.length || !paths.every(noteImage)) return null;
      const { x, y } = dropPoint(p, MAC, devicePixelRatio);
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>(".note-editor");
      return el ? { el, x, y } : null;
    };
    /** The tutor under the pointer: files dropped there go with his message. */
    const tutorAt = (p: { x: number; y: number }) => {
      const { x, y } = dropPoint(p, MAC, devicePixelRatio);
      return paths.length ? (document.elementFromPoint(x, y)?.closest<HTMLElement>(".tutor") ?? null) : null;
    };
    const overTutor = (to: HTMLElement | null) => document.querySelectorAll<HTMLElement>(".tutor").forEach((el) => tell(el, "ore-tutor-drag", el === to));
    const tell = (el: HTMLElement, type: string, detail: unknown) => el.dispatchEvent(new CustomEvent(type, { detail }));
    /** Moves the note's drop line to `to`, taking it off a note the pointer left. */
    const over = (to: ReturnType<typeof noteAt>) => {
      if (note && note !== to?.el) tell(note, "ore-image-drag", null);
      note = to?.el ?? null;
      if (to) tell(to.el, "ore-image-drag", { x: to.x, y: to.y });
    };
    const off = getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload;
      if (p.type === "enter") {
        kinds = p.paths.map(fileKind);
        paths = p.paths;
      }
      if (p.type === "enter" || p.type === "over") {
        const n = noteAt(p.position);
        over(n);
        const t = tutorAt(p.position);
        overTutor(t);
        setDropping(kinds.length && !n && !t ? { kinds, skill: target(p.position) } : null);
      } else if (p.type === "leave") {
        over(null);
        overTutor(null);
        setDropping(null);
      }
      else if (p.type === "drop") {
        setDropping(null);
        paths = p.paths;
        const n = noteAt(p.position);
        over(null);
        const t = tutorAt(p.position);
        if (t) tell(t, "ore-tutor-drop", p.paths);
        else if (n) tell(n.el, "ore-image-drop", { paths: p.paths, x: n.x, y: n.y });
        else if (p.paths.length) {
          const to = target(p.position);
          void dropRef.current.addSources(files(p.paths), to ? [to] : []);
        }
      }
    });
    return () => {
      void off.then((f) => f());
    };
  }, []);

  // A link copied in another app is offered when the add box opens (copied.ts).
  useEffect(watchCopies, []);

  // Pasting anywhere outside a text field adds what was pasted, as Raindrop does with a link.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      // A paste a text field took (the note editor replaces the very line it landed on, so its target is gone by now).
      if (e.defaultPrevented || t.isContentEditable || t.closest("input, textarea, [contenteditable]") || overlayRef.current) return;
      const d = e.clipboardData;
      const add = (list: Entry[]) => {
        const to = dropRef.current.addTo;
        void dropRef.current.addSources(list, to ? [to] : []);
      };
      // A file copied in Finder pastes only its name: its path comes from the pasteboard.
      if (pastesFiles(d)) {
        e.preventDefault();
        void copiedFiles().then((list) => (list.length ? add(list) : notify("Couldn't read the copied file. Drag it in, or pick it with ⌘O.", "error")));
        return;
      }
      const text = d?.getData("text/uri-list") || d?.getData("text/plain") || "";
      const list = withHtml(entries(text), { text, html: pastedHtml(d) });
      if (!list.length) return;
      e.preventDefault();
      add(list);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [notify]);

  /** The list takes the keys on the next frame, once it is on screen; never from a sheet opened in that
   *  frame (⌘R right after All sources: What to review was left without the keys, F64), nor from a field he
   *  went to meanwhile: on a slow frame the search he clicked into lost the words he typed (F2226). */
  const listTakesKeys = () => {
    const from = document.activeElement;
    requestAnimationFrame(() => {
      const now = document.activeElement;
      if (now && now !== from && now !== document.body) return;
      if (!document.querySelector('[aria-modal="true"]')) listRef.current?.focus({ preventScroll: true });
    });
  };
  /** The tab No skill picked as Ore opened, until the sources are read (`openNoSkill`). */
  const pickedTab = useRef<{ tab: Tab; fromSaved: boolean } | null>(null);
  /** `focusList`: off for a folder tab chosen by click or arrow, which keeps focus so the next arrow moves on (F44). */
  const go = useCallback((s: Tab, focusList = true) => {
    pickedTab.current = null;
    setStatus(s);
    setPlace("sources");
    setOpenId(null);
    setFinishing(false);
    // The list takes the keys at once (Linear's ⌘1), also when it was not on screen (Home, a source).
    if (focusList) listTakesKeys();
  }, []);


  // The quick quiz (D76): its shortcut and menu bar item live here, since this window is always loaded.
  // "Open in source" there opens it here; putting it away refreshes Home's ring.
  const quizKey = keys["quick-quiz"];
  useEffect(() => {
    setQuizShortcut(quizKey).catch((e) => notify(errorText(e), "error"));
    void setTray(trayOn(), quizKey).catch(() => {});
  }, [quizKey, notify]);
  useEffect(() => {
    const opened = listen<{ item: string; at: string | null }>("open-source", ({ payload }) => {
      setReviewing(null);
      openSource(payload.item, payload.at ?? undefined);
    });
    // The quick quiz is its own window over this one, so a rating there shows here at once.
    const closed = listen("quiz-closed", () => (setHomeTick((n) => n + 1), wakeOpenScreens()));
    const changed = listen("ratings-changed", () => (setHomeTick((n) => n + 1), wakeOpenScreens()));
    return () => {
      for (const p of [opened, closed, changed]) void p.then((un) => un());
    };
  }, [openSource]);

  // The Mac menu bar: rebuilt when a shortcut or the screen changes, so Source and Review items
  // are greyed out where they do nothing.
  const [sound, setSound] = useState(false);
  const [listening, setListening] = useState(false);
  const [passages, setPassages] = useState<{ id: string; back: boolean; forward: boolean }>();

  /** A skill's page (D46): its stats, skill note, questions and sources. */
  const openSkill = useCallback((id: string | null, sub: Sub = null) => {
    setSubOf({ skill: id, sub });
    setSkillFind(undefined);
    setOpenId(null);
    setFinishing(false);
    setSkill(id);
    if (!id) {
      setPlace("sources");
      // From Home the list was not on screen: it takes the keys at once, as `go` does (⌘K → All sources, then ↓ ↵).
      listTakesKeys();
    }
  }, []);

  const goHome = useCallback(() => {
    setOpenId(null);
    setFinishing(false);
    setSkill(null);
    setPlace("home");
  }, []);

  /** The Feed: posts from what he follows, none saved until he keeps something from one. */
  const [feedAt, setFeedAt] = useState<{ url: string } | null>(null);
  const goFeed = useCallback(() => {
    setOpenId(null);
    setFinishing(false);
    setSkill(null);
    setPlace("feed");
  }, []);
  /** ⌘N's Follow: the feed behind a link; Undo unfollows, Show opens the Feed. */
  const followFeed = useCallback(async (url: string, to: string[]): Promise<string | null> => {
    try {
      const r = await ore<{ feed: { url: string; title: string }; already: boolean; found: FoundFeed }>("feed", "follow", url, ...to.map((k) => opt("skill", k)));
      setFeedTick((n) => n + 1);
      if (r.already) goFeed(), notify(`Already following ${r.feed.title}`);
      else notify(`Following ${r.feed.title} · ${feedProof(r.found)}`, "info", () => ore("feed", "unfollow", r.feed.url).then(() => setFeedTick((n) => n + 1)), () => ore("feed", "follow", url, ...to.map((k) => opt("skill", k))).then(() => setFeedTick((n) => n + 1)), goFeed);
      return null;
    } catch (e) {
      return errorText(e);
    }
  }, [notify, goFeed]);
  /** An OPML file dropped or picked (another reader's export): follows every feed it lists. Undo unfollows them. */
  feedListRef.current = async (path: string, to: string[], toastError: boolean) => {
    progress("Following the feeds in the list…");
    try {
      const r = await ore<FeedImport>("feed", "import", path, ...to.map((k) => opt("skill", k)));
      setFeedTick((n) => n + 1);
      const skipped = r.skipped.length ? `; couldn’t follow ${r.skipped.slice(0, 3).map((x) => x.title).join(", ")}${r.skipped.length > 3 ? ` and ${r.skipped.length - 3} more` : ""}` : "";
      const urls = r.followed.map((f) => f.url);
      if (!urls.length) {
        if (r.already.length) return notify(`Already following every feed in the list${skipped}`, "info", undefined, undefined, goFeed), null;
        const why = `Couldn’t follow any feed in the list${skipped}`;
        if (toastError) notify(why, "error");
        else clearToast();
        return why;
      }
      // Undo unfollows each feed it followed (one he unfollowed since is passed over); Redo puts them back, his names kept.
      // A write that fails for another reason fails the step, so it says so and stays to try again (F986).
      const each = async (args: (f: FeedImport["followed"][number]) => string[]) => {
        let failed: unknown;
        for (const f of r.followed) await ore("feed", ...args(f)).catch((e) => void (/not following/i.test(errorText(e)) || (failed ??= e)));
        setFeedTick((n) => n + 1);
        if (failed) throw failed;
      };
      notify(`Following ${count(urls.length, "feed")}${skipped}`, "info", () => each((f) => ["unfollow", f.url]), () => each((f) => ["restore", JSON.stringify(f), "--at", "100000"]), goFeed);
      return null;
    } catch (e) {
      clearToast();
      if (toastError) notify(errorText(e), "error");
      return errorText(e);
    }
  };
  /** Feed posts open as previews; leaving one keeps it if he highlighted or wrote in it, else drops it. */
  const previews = useRef(new Map<string, string>());
  /** The post last opened from the Feed, which reads beside the list while it is open (D289). */
  const [feedPost, setFeedPost] = useState<{ url: string; id: string } | null>(null);
  const feedStep = useRef<((by: 1 | -1) => void) | null>(null);
  const feedCheck = useRef<(() => void) | null>(null);
  const [feedTick, setFeedTick] = useState(0);
  const opening = useRef<{ url: string; from: unknown } | null>(null);
  const openPost = useCallback(async (post: FeedPost) => {
    const from = viewRef.current;
    // A second click or Enter on the post already loading waits for the first. (Asked again after going
    // away and coming back, it is a new ask: the first one is let go.)
    if (opening.current?.url === post.url && opening.current.from === from) return;
    const ask = (opening.current = { url: post.url, from });
    try {
      const r = await openFeedPost(() => ore<{ id: string; title: string; preview: boolean }>("feed", "open", post.url));
      // He went elsewhere, or opened another post, while it loaded: it never opens over that, and its preview goes.
      const mine = opening.current === ask;
      if (mine) opening.current = null;
      // (Unless he has asked for this same post again: that ask opens this preview.)
      if (viewRef.current !== from || !mine) return void (r.preview && opening.current?.url !== post.url && dropFeedPost(previews.current, r.id, ore));
      if (r.preview) previews.current.set(r.id, r.title);
      // The post beside the list gives way to this one: if it holds the keys, the list takes them until this one
      // shows, as when J is pressed in the post itself (`onStep`). A post that showed after J was pressed in the
      // list had taken them, and they fell to <body> with it until the next had loaded (F966).
      if (document.activeElement?.closest(".feed-read")) document.querySelector<HTMLElement>(".feed-col .feed-list")?.focus({ preventScroll: true });
      setFeedPost({ url: post.url, id: r.id });
      openSource(r.id);
    } catch (e) {
      if (opening.current === ask) opening.current = null;
      notify(errorText(e), "error");
    }
  }, [openSource, notify]);
  useEffect(() => {
    if ((load("ore.writing") || null) !== openId && load("ore.writing")) save("ore.writing", "");
    const writing = (e: FocusEvent) => openId && !previews.current.has(openId) && (e.target as Element | null)?.closest?.(".mynotes .note-editor") && save("ore.writing", openId);
    addEventListener("focusin", writing);
    return () => removeEventListener("focusin", writing);
  }, [openId]);
  // The source it reopened in is gone (archived or deleted elsewhere since): Home.
  useEffect(() => {
    if (!items || !sourcesReady || listError || !reopened.current) return;
    if (openId === reopened.current) {
      if (items.some((i) => i.id === openId)) setCursor(openId);
      else if (!archived.some((i) => i.id === openId)) setOpenId(null); // both lists land together; an archived source is one he can write in too
    }
    reopened.current = null;
  }, [items, archived, openId, sourcesReady, listError]);
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    const left = lastOpen.current;
    lastOpen.current = openId;
    if (!left || left === openId || !previews.current.has(left)) return;
    // Review started over it: leaving Review opens it again (`beforeReview`), so it is put aside, not closed. Closed,
    // it was gone when Review gave it back: `show` failed and focus fell to <body> (CI, #580).
    if (openId === null && beforeReview.current === left) return void (lastOpen.current = left);
    // Kept or dropped as the iPhone does it (feed-actions.ts); a failed note keeps its preview and draft, and leaving again retries.
    void closeFeedPost(previews.current, left, { notify, run: ore, settle: settleNote, kept: () => void refresh() }).then((closed) => closed && setFeedTick((n) => n + 1));
  }, [openId, notify, refresh]);
  // New posts are checked every few hours while the app runs, as well as when the Feed opens.
  useEffect(() => {
    const t = setInterval(() => void ore("feed", "--refresh").then(() => setFeedTick((n) => n + 1), () => {}), 3 * 3600_000);
    return () => clearInterval(t);
  }, []);

  /** ⌘R from anywhere: the reader closes, so none of its keys fire under the review. */
  /** The source open when review started: leaving review puts him back in it, where he was. */
  const beforeReview = useRef<string | null>(null);
  /** `source`: Review this source, only its exercises. */
  const startReview = useCallback((pick: string[] | null, source?: string, short?: boolean, first?: string, straight?: Straight) => {
    setOpenId((id) => {
      beforeReview.current = id;
      return null;
    });
    setFinishing(false);
    setReviewing((r) => ({ pick, source, short, first, straight, run: (r?.run ?? 0) + 1 }));
  }, []);

  /** ⌘R: ask what to review when more than one skill has cards due, else start. Home's last numbers
   *  open the picker at once; fresh ones replace them when they land. */
  const askReview = useCallback(() => {
    const show = (t: Today) => (asksWhat(t, pickerSkills(t, skills, skillsLoading)) ? setAsking(t) : startReview(null));
    const seen = lastToday();
    if (seen) show(seen);
    ore<Today>("today").then(
      (t) => {
        rememberToday(t);
        if (seen) setAsking((cur) => (cur && t.due ? t : null)); // nothing due after all: Home says so
        else show(t);
      },
      () => !seen && startReview(null),
    );
  }, [skills, skillsLoading, startReview]);

  const endReview = useCallback(
    (again?: KeepGoing) => {
      setReviewing((r) => (again ? { ...again, run: (r?.run ?? 0) + 1 } : null));
      if (!again && beforeReview.current) setOpenId(beforeReview.current);
      // Given back: a Feed post it held aside closes as usual from here on.
      if (!again) beforeReview.current = null;
      setHomeTick((n) => n + 1);
      void refresh();
    },
    [refresh],
  );

  // A check-in has no exercise session to finish, even while it is waiting on a read.
  const leaveForPalette = async () => leaveReview.current ? leaveReview.current() : endReview();

  // Review closed, by any way out: the screens left open under it read again. A rating changes a skill's gems and
  // depth, and its page showed the old ones until he left it and came back (real-use round 7). Once, as it closes,
  // not on every rating: nothing under Review is seen while it is up.
  const wasReviewing = useRef(false);
  useEffect(() => {
    if (wasReviewing.current && !reviewing) wakeOpenScreens();
    wasReviewing.current = !!reviewing;
  }, [reviewing]);

  // Leaving the source he opened from a card (Esc, the Back pill, a link) goes back to Review, on that card.
  useEffect(() => {
    if (reviewing?.paused && openId !== reviewing.paused) {
      setReviewing((r) => r && { ...r, paused: undefined });
      setOpenId(null);
    }
  }, [openId, reviewing?.paused]);

  /** A link in a note (D39): a source opens in the reader, a skill opens its page, or its note when the link quotes it (`note`). */
  const openLink = useCallback(
    (t: Omit<LinkTarget, "title">, note = false) => {
      // A link outlives what it points at (a skill deleted, a source folder removed in Finder).
      const there = t.kind === "skill" ? skills.some((s) => s.id === t.id) : !sourcesReady || !!listError || !items || [...items, ...archived].some((i) => i.id === t.id);
      if (!there) return notify(`That ${t.kind === "skill" ? "skill" : "source"} is no longer in your library. Edit the link to point somewhere else, or remove it.`, "error");
      if (t.kind === "item") openSource(t.id, t.highlight && `ann:${t.highlight}`);
      else (note && openOnNote(t.id), openSkill(t.id));
    },
    [openSource, openSkill, skills, items, archived, notify, sourcesReady, listError],
  );

  const targets: LinkTarget[] = useMemo(
    () => [
      ...skills.map((s) => ({ kind: "skill" as const, id: s.id, title: s.name })),
      ...[...(items ?? [])].sort((a, b) => b.captured_at.localeCompare(a.captured_at)).map((i) => ({ kind: "item" as const, id: i.id, title: i.title })),
    ],
    [skills, items],
  );

  // With the sidebar hidden, resting on the left edge or the toggle floats it out after a short delay,
  // as Notion and Arc do; it slides away once the pointer leaves, unless a field in it has focus.
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef(0);
  const peekIn = useCallback(() => {
    clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => (settleMorph(), setPeek(true)), 200);
  }, []);
  const peekOut = useCallback(() => clearTimeout(peekTimer.current), []);
  /** The sidebar is going away with focus in it: focus goes to the view's list where it has one (Tyler,
   *  2026-11-08), else the text or the page's first control, never to <body> with it. */
  const leaveSidebar = useCallback(() => {
    if (!document.activeElement?.closest(".sidebar")) return;
    setTimeout(() => (listRef.current ?? document.querySelector<HTMLElement>(".reader-scroll") ?? document.querySelector<HTMLElement>("main :is(button, a[href], [tabindex='0'])"))?.focus({ preventScroll: true }));
  }, []);
  // Out, it goes 300 ms after anything that can let it go, unless something still holds it: the pointer
  // on it, the edge or the toggle, a field in it, or one of its menus (portaled outside it, so its
  // trigger in the sidebar, open, stands for it). Not on the sidebar's mouseleave alone: the pointer on
  // one of its menus has left it, and Esc from its field or a menu, or a pick, moves no pointer.
  useEffect(() => {
    if (!peek) return;
    let t = 0;
    const held = () =>
      !!(document.querySelector(".sidebar:hover, .side-edge:hover, .side-toggle:hover, .sidebar[data-state=open], .sidebar [data-state=open]") || document.activeElement?.closest(".sidebar input"));
    const look = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        const go = () => (leaveSidebar(), setPeek(false));
        if (!held()) morphing() ? go() : morph(go); // never cutting short what his click just opened
      }, 300);
    };
    const events = ["pointerout", "pointerup", "keyup", "focusout"] as const;
    for (const e of events) document.addEventListener(e, look);
    look(); // the pointer can have left as it came out, before this listened: it stayed out
    return () => {
      clearTimeout(t);
      for (const e of events) document.removeEventListener(e, look);
    };
  }, [peek, leaveSidebar]);

  // In a narrow window, a source with its note open hides the sidebar so the column keeps its measure
  // (D27), as Notion does; it comes back when the window widens or the note closes. ⌘\ still shows it.
  const narrow = useNarrow(1100);
  // One panel at the right: the docked tutor takes the side panel's place, which comes back when it closes.
  const sideShown = notesOpen && !tutorDocked;
  // A post read beside the Feed folds the sidebar away, so the list and the post share the window (D289).
  const feedSplit = !PHONE && !!openId && place === "feed" && feedPost?.id === openId;
  // With the note open too, in a narrow window the list gives way as the sidebar does: the post had no width left.
  const feedAway = narrow && (sideShown || tutorDocked);
  const onSkillPage = !openId && !!skill && skills.some((s) => s.id === skill);
  const onHome = !openId && !onSkillPage && place === "home";
  // Home needs the compact path (260px) and its two 32px margins. Test with the sidebar open
  // even when folded: the dock can grow into the space a wide sidebar gives back (D193).
  const [tightHome, setTightHome] = useState(false);
  useLayoutEffect(() => {
    const dock = onHome && tutorDocked && document.querySelector<HTMLElement>(".app > .tutor");
    if (!dock) return;
    const fit = () => {
      const width = clampSide(dock.offsetWidth, window.innerWidth, { min: 300, less: 8 + Math.max(0, sideWidth.width - 216) });
      setTightHome(window.innerWidth - sideWidth.width - width - 8 < 324);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(dock);
    resize.observe(dock.parentElement!);
    return () => resize.disconnect();
  }, [onHome, tutorDocked, sideWidth.width]);
  const autoHide = (onHome && tutorDocked && tightHome) || feedSplit || (!!openId && (sideShown || tutorDocked) && narrow);
  const [showAnyway, setShowAnyway] = useState(false);
  const [newSkill, setNewSkill] = useState(0);
  /** A collection ⌘K found, for the sidebar to go to or rename. */
  const [collectionAsk, setCollectionAsk] = useState<{ name: string; rename: boolean; n: number } | null>(null);
  useEffect(() => setShowAnyway(false), [autoHide]);
  const collapsed = hideSidebar || (autoHide && !showAnyway);
  // A right-hand panel gives back what the shown sidebar takes past 216 (D193).
  useLayoutEffect(() => setSidebarShown(collapsed ? 0 : sideWidth.width), [collapsed, sideWidth.width]);

  const toggleSidebar = useCallback(() => {
    clearTimeout(peekTimer.current);
    setPeek(false);
    if (!collapsed) leaveSidebar();
    if (autoHide && !hideSidebar) return setShowAnyway((v) => !v);
    setHideSidebar((v) => {
      save("ore.sidebar", v ? "open" : "collapsed");
      return !v;
    });
  }, [autoHide, hideSidebar, collapsed, leaveSidebar]);
  foldSidebar.current = toggleSidebar;

  /** Back from Settings; Home re-reads the goal it may have changed. */
  const closeSettings = useCallback(() => {
    setSettings(false);
    setHomeTick((n) => n + 1);
  }, []);

  // Finish asks closed-book, in the corner the tutor floats over: the tutor closes, its chat kept.
  useEffect(() => {
    if (finishing) setTutorOpen(false);
  }, [finishing]);

  const setSideOpen = useCallback((open: boolean) => {
    save("ore.mynotes", open ? "open" : "closed");
    setNotesOpen(open);
  }, []);
  /** The reader's side panel (D75): opens on `tab`, or closes when it already shows it. `stay` keeps it open. */
  const showSide = useCallback(
    (tab: SideTab, stay = false) => {
      save("ore.sidetab", tab);
      setSideTab(tab);
      if (tutorDocked) setTutorOpen(false);
      setSideOpen(stay || !(sideShown && sideTab === tab));
    },
    [sideShown, tutorDocked, sideTab, setSideOpen],
  );
  /** The side panel toggle: with the tutor docked in its place, the panel comes back and the tutor closes. */
  const toggleSide = useCallback(() => {
    if (tutorDocked) setTutorOpen(false);
    setSideOpen(!sideShown);
  }, [tutorDocked, sideShown, setSideOpen]);
  const toggleNotes = useCallback(() => showSide("note"), [showSide]);

  /** Learn this's Read now (D97): the source he went to and the passage he left, for the Back pill. */
  const [sideQuest, setSideQuest] = useState<{ to: string; from: { id: string; title: string }; question: string } | null>(null);
  useEffect(() => {
    if (sideQuest && openId !== sideQuest.to && openId !== sideQuest.from.id) setSideQuest(null);
  }, [openId, sideQuest]);
  const learnAdd = useCallback(
    async (urls: string[], to: string[], question: string, now: boolean, from: { id: string; title: string }) => {
      const here = viewRef.current;
      const r = await addSources(urls.map((url) => ({ kind: "link" as const, url })), to, true, question);
      // Read now, unless he went elsewhere while it was added.
      if (!now || !r.first || viewRef.current !== here) return;
      setSideQuest({ to: r.first, from, question });
      openSource(r.first);
      // His question waits in the panel, at the top as "May be answered here": what he writes there answers it (D75).
      showSide("questions", true);
    },
    [addSources, openSource, showSide],
  );

  /** All sources' filters (D286, D288): by kind, skill or author, let go on leaving the list for another skill. */
  const [filters, setFilters] = useState<Filter[]>([]);
  /** A list's search; see `byTitle` below. */
  const [query, setQuery] = useState("");
  /** The skill the list's search and filters are for: another skill's list starts with neither, but Back
   *  and Forward bring back the ones that view had (they set this first, so they aren't let go). */
  const listSkill = useRef(skill);
  useEffect(() => {
    if (listSkill.current === skill) return;
    listSkill.current = skill;
    setQuery("");
    setFilters([]);
  }, [skill]);
  const history = useHistory({ openId, skill, sub, status, place, query, filters }, (v, by) => {
    if (v.openId && !(items ?? []).some((i) => i.id === v.openId)) return false;
    if (v.skill && !skills.some((s) => s.id === v.skill)) return false;
    if (by < 0 && v.place === "home" && !v.openId && !v.skill) comingBackHome();
    if (openId && !v.openId) lift(openId, true);
    else if (v.openId && v.openId !== openId) lift(v.openId);
    setJumpTo(undefined);
    setFinishing(false);
    setStatus(v.status);
    setPlace(v.place);
    setSkill(v.skill);
    setSubOf({ skill: v.skill, sub: v.sub });
    setOpenId(v.openId);
    if (v.openId) setCursor(v.openId);
    listSkill.current = v.skill;
    setQuery(v.query);
    setFilters(v.filters);
    return true;
  });

  /** Live sources filed under no skill, as the list's No skill filter counts them (`filters.ts`). */
  const looseOnes = useMemo(() => (items ?? []).filter((i) => !i.archived_at && !i.preview && !i.skills.length), [items]);
  // At launch the skills show at once, from last time: a No skill row that came in later pushed them down a row
  // under a click (F2325).
  const loose = looseOnes.length > 0 || (!sourcesReady && load(LAST_LOOSE) === "1");
  useEffect(() => {
    if (sourcesReady) save(LAST_LOOSE, loose ? "1" : "");
  }, [sourcesReady, loose]);
  /** The sidebar's No skill row: All sources, narrowed to the sources with no skill by the same tag the
   *  Filter button would put in the search, so what hides the rest is in sight and × lets it go. On a tab
   *  that holds none of them (they are all read, or the list is on Archived) it opens the tab that does. */
  const openNoSkill = () => {
    openSkill(null);
    listSkill.current = null;
    setQuery("");
    setFilters([{ field: "skill", values: [NO_SKILL] }]);
    const tab = looseTab();
    setStatus(tab);
    pickedTab.current = sourcesReady ? null : { tab, fromSaved: !!items };
  };
  const looseTab = (): Tab => {
    const has = (t: Tab) => looseOnes.some((i) => inTab(i.status, t));
    return !looseOnes.length || has(status) ? status : has("toread") ? "toread" : "done";
  };
  /** Pressed as Ore opens, before the sources are read, the tab is picked again when they are: from the last list saved,
   *  then once more from the sources as they are now (one finished on the iPhone since is in Done). Anything he does
   *  in between (another tab, a source opened, a row finished) ends it: the tab on screen is then his. */
  useEffect(() => {
    const was = pickedTab.current;
    if (!items || !was) return;
    pickedTab.current = null;
    const still = place === "sources" && !openId && !skill && !query && onlyNoSkill(filters) && status === was.tab;
    if (!still || (was.fromSaved && !sourcesReady)) return;
    const tab = looseTab();
    history.settle(tab);
    setStatus(tab);
    if (!sourcesReady) pickedTab.current = { tab, fromSaved: true };
  }, [items, sourcesReady]);
  useEffect(() => void (sourcesReady && !PHONE && tellUndrafted(items ?? [], ore, notify)), [sourcesReady]); // eslint-disable-line react-hooks/exhaustive-deps
  /** All sources, whole: from the No skill list its tag goes too, or the click would change nothing. */
  const openAll = () => {
    if (onlyNoSkill(filters)) {
      setFilters([]);
      setQuery("");
    }
    openSkill(null);
  };

  // A skill opens on its note (D440); Back from a source opened there, on the tab he left. So the tab is let go of
  // once he is on another skill or list.
  const lastSkill = useRef(skill);
  useEffect(() => {
    if (openId || lastSkill.current === skill) return;
    forgetView(lastSkill.current);
    lastSkill.current = skill;
  }, [openId, skill]);
  /** The sidebar row a source sits under (Finder, Linear): the skill he came from when it holds the
   *  source, else the source's first skill, else All sources. */
  const openItem = openId ? (items ?? []).find((i) => i.id === openId) : undefined;
  openItemRef.current = openItem;
  const courseId = openItem?.course?.id;
  const lessons = useMemo(() => courseId ? lessonsOf(items ?? [], courseId) : undefined, [items, courseId]);
  const lesson = lessons?.findIndex((i) => i.id === openId) ?? -1;
  const inSource = passages?.id === openId ? passages : undefined;
  useMenu({ reader: !!openId, review: !!reviewing && !reviewing.paused, settings: !!settings, picking: !!asking, sound: !!openId && sound, sidebar: !collapsed,
    canBack: history.canBack || !!inSource?.back, canForward: history.canForward || !!inSource?.forward,
    prevLesson: !finishing && lesson > 0, nextLesson: !finishing && lesson >= 0 && lesson + 1 < (lessons?.length ?? 0),
    panel: !!openId && sideShown, note: !!openId && sideShown && sideTab === "note",
    pinned: !!openItem?.pinned_at, listening: !!openId && listening });
  /** The skill whose page is the tutor's context (D191): none when it has no sources, which would leave it nothing to search. */
  const pageSkill = onSkillPage && (items ?? []).some((i) => i.skills.includes(skill)) ? skill : null;
  pageSkillRef.current = pageSkill ? skills.find((s) => s.id === pageSkill) : undefined;
  const sideSkill = !openItem ? skill : skill && openItem.skills.includes(skill) ? skill : (openItem.skills.find((k) => skills.some((s) => s.id === k)) ?? null);
  // The window round the page takes the open skill's colour (D460), so he sees which skill he is in
  // from the edge of his eye. Before paint: the page and its frame change as one.
  const frame = skills.find((s) => s.id === sideSkill)?.color;
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!frame) return;
    root.dataset.frame = frame;
    root.style.setProperty("--frame", `var(--c-${frame})`);
    return () => {
      delete root.dataset.frame;
      root.style.removeProperty("--frame");
    };
  }, [frame]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Review and its picker handle their own keys; ⌘K and ⌘/ still open over Review (controls-08).
      if (asking || (reviewing && !reviewing.paused && !is(e, "palette") && !is(e, "shortcuts") && !is(e, "ambience"))) return;
      if (is(e, "settings")) {
        e.preventDefault();
        setPalette(false);
        setAdding(false);
        setHelp(false);
        setEditing(null);
        setDeleting(null);
        return settings ? closeSettings() : setSettings({});
      }
      if (settings) {
        // Settings handles its own keys; ⌘K and ⌘/ still work over it, leaving it (Linear).
        if (!is(e, "palette") && !is(e, "shortcuts")) return;
        closeSettings();
      }
      const close = () => {
        e.preventDefault();
        setPalette(false);
        setAdding(false);
        setHelp(false);
        setEditing(null);
        setDeleting(null);
      };
      // Pressed in a field: a name being typed is saved as a click away saves it, before the page goes.
      const leave = () => (close(), inTextField(e) && (e.target as HTMLElement).blur());
      if (is(e, "palette")) {
        close();
        setPalette(!palette);
      } else if (is(e, "tutor")) {
        close();
        if (tutorOpen) closeTutor();
        else openTutor();
      } else if (is(e, "ambience") && !PHONE) {
        close();
        setRadioOpen((o) => !o);
      } else if (is(e, "add")) {
        close();
        setAdding(true);
      } else if (is(e, "file")) {
        close();
        void pickFiles();
      } else if (is(e, "shortcuts")) {
        close();
        setHelp(!help);
      } else if (is(e, "nav-back") || is(e, "nav-forward")) {
        // ⌘[ and ⌘] also indent lists in the note editor, so a text field keeps them.
        if (inTextField(e)) return;
        close();
        if (is(e, "nav-back")) history.back();
        else history.forward();
      } else if (is(e, "home")) {
        leave();
        goHome();
      } else if (is(e, "go-feed")) {
        leave();
        goFeed();
      } else if (is(e, "review")) {
        close();
        askReview();
      } else if (is(e, "sidebar")) {
        e.preventDefault();
        toggleSidebar();
      } else if (is(e, "side-panel")) {
        e.preventDefault();
        if (openId && !finishing) toggleSide();
      } else if (is(e, "filter")) {
        // On a page of words it finds on the page (Reader, SkillPage), in the list it filters the list, and anywhere
        // else it searches everything.
        if (openId || onSkillPage) return;
        close();
        if (!filterRef.current) return void setPalette(!palette);
        setPlace("sources");
        requestAnimationFrame(() => filterRef.current?.focus());
      } else if (isNotes(e)) {
        if (openId && !finishing) {
          close();
          toggleNotes();
        } else close(); // on a skill page it focuses the skill note (SkillPage)
      } else {
        const s = TABS.find((x) => is(e, x.key));
        if (s) {
          leave();
          go(s.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, goHome, askReview, reviewing, asking, pickFiles, toggleSidebar, setSideOpen, toggleSide, notesOpen, toggleNotes, palette, help, openId, onSkillPage, finishing, history, settings, closeSettings, tutorOpen]);

  const inSkill = useMemo(() => (items ?? []).filter((i) => !skill || i.skills.includes(skill)), [items, skill]);
  const archivedInSkill = useMemo(() => archived.filter((i) => !skill || i.skills.includes(skill)), [archived, skill]);
  const tabAll = useMemo(
    // Last touched (added or opened) first, D110. Archived: last archived first.
    () =>
      status === "archived"
        ? [...archivedInSkill].sort((a, b) => (b.archived_at ?? "").localeCompare(a.archived_at ?? ""))
        : inListOrder(inSkill.filter((i) => inTab(i.status, status))),
    [inSkill, archivedInSkill, status],
  );
  /** A skill page's side column (D440): its sources to read, in the To read list's order, and how many are finished and archived. */
  const shelf = useMemo(() => {
    const toread = inListOrder(inSkill.filter((i) => inTab(i.status, "toread")));
    return { toread, finished: inSkill.filter((i) => i.status === "done").length, archived: archivedInSkill.length };
  }, [inSkill, archivedInSkill]);
  const tabRows = useMemo(() => (filters.length ? tabAll.filter((i) => passes(i, filters)) : tabAll), [tabAll, filters]);
  /** A list's search (⌘F on All sources, the magnifying glass on a skill page, D203): sources known by
   *  the words first, best match first (title, then course, author, site, skill, type; a typo still
   *  finds it), then sources whose text, highlights or note match (`ore search`), each with its line. */
  const filterRef = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const { byTitle, byText, titled, hits, wantSnippet, pasted } = useSourceSearch(tabRows, skills, q, sourcesReady);
  const searchSources = (value: string, input?: InputEvent) => {
    const next = value.trim();
    pasted.current = next !== q && input?.inputType === "insertFromPaste" && !input.isComposing ? next : null;
    setQuery(value);
    setCursor(null);
  };
  /** The other tabs that hold a source known by the words, when this one has none: the search says where it is
   *  (an archived source he looked for read as gone, real-use rounds 8 to 13). By name only, as the first rows are. */
  const elsewhere = useMemo(() => {
    if (!q || byTitle.length) return [];
    const tabs: { id: Tab; label: string; rows: Item[] }[] = [...TABS.map((t) => ({ id: t.id, label: t.label, rows: inSkill.filter((i) => inTab(i.status, t.id)) })), { id: "archived", label: "Archived", rows: archivedInSkill }];
    return tabs.flatMap((t) => {
      const rows = t.id === status ? [] : filters.length ? t.rows.filter((i) => passes(i, filters)) : t.rows;
      const n = ranked(rows, q, searchFieldsOf(rows, skills)).length;
      return n ? [{ id: t.id, label: t.label, n }] : [];
    });
  }, [q, byTitle, inSkill, archivedInSkill, status, filters, skills]);
  /** Opens a row of the list: one found by its text at the match, as ⌘K opens it. */
  const openRow = useCallback(
    (id: string) => openSource(id, byText.some((r) => r.id === id) && (place === "sources" || onSkillPage) ? hits.at.get(id) : undefined),
    [openSource, byText, hits, place, onSkillPage],
  );
  /** On a skill page, the open questions each source may answer (D75's matches), so picking what to read
   *  next and chasing a question are one act (D130): a question mark on the row, the questions in its hint. */
  const [mayAnswer, setMayAnswer] = useState<Map<string, string[]>>(new Map());
  /** On a skill page the first few, so Questions below stays in sight; "Show all" lists the rest. */
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [skill, status]);
  const rows = useMemo(
    () => (q ? [...byTitle, ...byText] : onSkillPage && !showAll ? tabRows.slice(0, SKILL_CAP) : tabRows),
    [q, byTitle, byText, onSkillPage, showAll, tabRows],
  );
  /** The list with each course as one row (D79), placed where its first lesson sorts: in To read while
   *  any lesson is left, in Done once all are done; its lessons follow it when open. A filter lists lessons. */
  const groups = useMemo((): Line[][] => {
    return courseGroups(inSkill, tabRows, status, filters, openCourses).map((group) => {
      const head = group[0]!;
      if (head.kind !== "course" || !head.open) return group;
      // The Mac expands a course inline; the phone opens its lessons on their own screen.
      const lessons = head.lessons;
      return [head, ...lessons.filter((l) => passes(l, filters)).map((item): Line => ({ kind: "item", item, lesson: true }))];
    });
  }, [tabRows, inSkill, status, openCourses, filters]);
  const lines = useMemo(
    (): Line[] => (q ? rows.map((item) => ({ kind: "item", item })) : (onSkillPage && !showAll ? groups.slice(0, SKILL_CAP) : groups).flat()),
    [q, rows, groups, onSkillPage, showAll],
  );
  // When the selected row leaves the list in place (archived, moved to Done), the row after it takes the
  // selection, else the one before (Finder, Mail, Linear), never the first row: a second A then archives
  // the row he sees selected.
  const listView = `${place}|${skill}|${status}|${q}|${JSON.stringify(filters)}`;
  const drawn = useRef<{ view: string; lines: Line[] }>({ view: listView, lines: [] });
  const found = lines.find((l) => lineKey(l) === cursor);
  const neighbour = !found && cursor && drawn.current.view === listView ? lineAfter(drawn.current.lines, lines, cursor) : undefined;
  const currentLine = found ?? neighbour ?? lines[0];
  useEffect(() => {
    drawn.current = { view: listView, lines };
    // For good, so a list read that still has the gone row doesn't hand the selection back to it.
    if (neighbour) setCursor(lineKey(neighbour));
  }, [listView, lines, neighbour]);
  // Text matches arrive after the title matches: a new view, so they appear without rising as an Undo would.
  const rowsDrawn = useGlide(listRef, lines, `${listView}|${openId}|${q ? byText.length : ""}`);
  const itemIds = useMemo(() => lines.flatMap((l) => (l.kind === "item" ? [l.item.id] : [])), [lines]);
  /** The picked sources still in view, in list order. */
  const many = useMemo(() => {
    const on = new Set(picked);
    return lines.flatMap((l) => (l.kind === "item" && on.has(l.item.id) ? [l.item] : []));
  }, [lines, picked]);
  const keyedItem = keyed && currentLine?.kind === "item" ? currentLine.item.id : null;
  /** ⇧-click or ⇧↑↓: picks every source from the anchor (or the selected row) to `to`. */
  const pickRange = (to: string) => {
    const from = anchor.current ?? keyedItem ?? to;
    const [a, b] = [itemIds.indexOf(from), itemIds.indexOf(to)];
    anchor.current = a < 0 ? to : from;
    setPicked(a < 0 ? [to] : itemIds.slice(Math.min(a, b), Math.max(a, b) + 1));
    setCursor(to);
  };
  /** ⌘-click: adds a source to the picked ones, or takes it out. */
  const pickToggle = (id: string) => {
    const base = picked.length ? picked : keyedItem ? [keyedItem] : [];
    setPicked(base.includes(id) ? base.filter((x) => x !== id) : [...base, id]);
    anchor.current = id;
    setCursor(id);
  };
  const unpick = () => {
    setPicked([]);
    anchor.current = null;
  };
  /** Ends a drag box (D194) where it is, with no more picks: a view that changes takes the list it was over. */
  const boxDrag = useRef<(() => void) | null>(null);
  // A pick belongs to the list it was made in, and so does a box still being dragged.
  useEffect(() => {
    boxDrag.current?.();
    unpick();
  }, [status, skill, q, openId, place, filters]);
  /** A drag from blank space beside the rows boxes the ones it crosses (D194, Finder; the note's D188):
   *  a pick like ⇧-click's, from the row it began by to the one it reached; ⇧ adds, ⌘ toggles. */
  const boxPick = (): RowPick => {
    const was = { picked, anchor: anchor.current, cursor };
    return {
      ids: itemIds,
      held: picked.length ? picked : keyedItem ? [keyedItem] : [],
      pick: (ids, from, to) => {
        setPicked(ids);
        anchor.current = from;
        if (to) setCursor(to);
      },
      cancel: () => {
        setPicked(was.picked);
        anchor.current = was.anchor;
        setCursor(was.cursor);
      },
      click: () => {
        unpick();
        setKeyed(false);
      },
    };
  };
  /** The selected source; a course row stands for the lesson it opens. */
  const current = currentLine && (currentLine.kind === "item" ? currentLine.item : lessonFirst(currentLine));
  const currentCourse = currentLine?.kind === "course" ? currentLine : null;
  const onFeed = !openId && !onSkillPage && place === "feed";
  const firstFollow = useFirstFollow(followFeed, notify, onFeed || feedSplit);
  const overlay = palette || adding || help || !!settings || editing !== null || deleting !== null || (reviewing !== null && !reviewing.paused) || asking !== null;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;

  /** A source dragged from Home or a skill's overview onto a sidebar skill. */
  const skillDrop: SkillDrop = {
    onDragSkill: setHomeDrop,
    onDropOnSkill: (i, id) => {
      const k = skills.find((x) => x.id === id);
      if (k && !i.skills.includes(k.id)) void fileSource(i, k);
    },
  };
  /** Open original / Reveal in Finder for a source. The reader handles its own keys (it knows when recall is closed-book). */
  const original = useCallback(
    (item: Item, how: "open" | "reveal") => void (how === "open" ? openOriginal(item) : revealInFinder(item)).catch((e) => notify(errorText(e), "error")),
    [notify],
  );
  useEffect(() => {
    if (openId || overlay || onHome || !current) return;
    const onKey = (e: KeyboardEvent) => {
      // A skill's other pages have no list: a key there is for the cover it was pressed on.
      if (document.querySelector(".skill-page.desk:not([data-view='read'])")) return;
      // In a field (the filter, the skill note, a new question) these act on the text, not a row.
      if ((is(e, "original") || is(e, "archive")) && inTextField(e)) return;
      if (is(e, "copy") && !window.getSelection()?.toString() && (many.length > 1 || keyed)) {
        // ⌘C on the picked rows, or the selected one, copies them as linked titles; a course as its page.
        e.preventDefault();
        copySources(many.length > 1 ? many : [currentCourse ? { ...current, title: currentCourse.title, url: currentCourse.url } : current]);
      } else if (is(e, "path")) {
        e.preventDefault();
        copyPaths(many.length > 1 ? many : [current]);
      } else if (is(e, "archive") && many.length > 1) {
        e.preventDefault();
        archiveMany();
      } else if (is(e, "archive") && keyed) {
        e.preventDefault();
        if (currentCourse) void archiveCourse(currentCourse);
        else void archiveSource(current);
      } else if (is(e, "original") || is(e, "reveal")) {
        e.preventDefault();
        // A course's original is its page (the course link), not one lesson's.
        if (currentCourse && is(e, "original") && currentCourse.url) original({ ...current, url: currentCourse.url }, "open");
        else original(current, is(e, "original") ? "open" : "reveal");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, overlay, onHome, current, currentCourse, original, keyed, many]);

  // Keep keyboard focus on the list whenever it is the whole view (a skill page also has its note),
  // but not out of an open popover (a row's skill picker refiles it and stays open) or a row's rename
  // field (Rename from ⌘K opens it as the palette closes), or Search when Esc hands the keys back,
  // or any field he is typing in: the list's own search lost its words when the list re-read (F2226).
  useEffect(() => {
    if (!openId && !overlay && !onSkillPage && !document.activeElement?.closest(".popover, .row-rename, input, textarea, [contenteditable='true']")) listRef.current?.focus({ preventScroll: true });
  }, [openId, overlay, onSkillPage, items]);
  const skillPageShown = useRef<string | null>(null);
  useEffect(() => {
    // Opening a skill page puts focus on its sources list, once; edits in its note keep their focus.
    if (onSkillPage && skillPageShown.current !== skill && !overlay) listRef.current?.focus({ preventScroll: true });
    skillPageShown.current = onSkillPage ? skill : null;
  }, [onSkillPage, skill, overlay]);

  // Show is a one-time request, not a change to where Back opens a skill. Wait for the
  // added row, letting go of only the filters that exclude it and opening its course if needed.
  useEffect(() => {
    if (!revealAdded) return;
    if (openId || place !== "sources" || cursor !== revealAdded) return setRevealAdded(null);
    const item = inSkill.find((i) => i.id === revealAdded);
    // Moved to another skill since, or archived, it is not in this list to be shown.
    if (!item && items?.some((i) => i.id === revealAdded)) return setRevealAdded(null);
    if (!item || overlay) return;
    if (!passes(item, filters)) return setFilters(filters.filter((f) => passes(item, [f])));
    if (!found) {
      if (q) {
        if (hits.q === q) setQuery("");
      } else if (item.course && !openCourses.includes(item.course.id)) toggleCourse(item.course.id, true);
      else if (item.course && status === "done" && !groups.some(([l]) => l?.kind === "course" && l.id === item.course?.id)) setStatus("toread");
      else if (onSkillPage && !showAll) setShowAll(true);
      else setRevealAdded(null);
      return;
    }
    listRef.current?.focus({ preventScroll: true });
    document.getElementById(`row-${revealAdded}`)?.scrollIntoView({ block: "nearest" });
    setRevealAdded(null);
  }, [revealAdded, cursor, openId, place, items, inSkill, overlay, filters, found, q, hits.q, openCourses, status, groups, onSkillPage, showAll]);

  // The row he moved to stays in view, and a new search or filter starts at its first row. Never just because the library
  // was read again: each read makes its rows anew, and one that came while he scrolled took him back up (F2402).
  // Pinned, unpinned or moved among the pins, his row goes elsewhere in the list: it stays in view there too.
  const movedTo = cursor && currentLine && `${lineKey(currentLine)} ${current?.pinned_at}`;
  useEffect(() => {
    if (currentLine) document.getElementById(`row-${lineKey(currentLine)}`)?.scrollIntoView({ block: "nearest" });
  }, [movedTo, q, filters]);

  // Each list keeps where it was scrolled (Finder, Linear): back from a source, by Esc or ⌘[, or after
  // a relaunch, he is where he left it. A skill's page keeps its own (skill/SkillDesk.tsx).
  const scrollAt = onSkillPage || onHome ? "" : status;
  const listShown = !openId && !onHome && items !== null;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!listShown || !scrollAt || !list) return;
    // The row he has selected stays in view (Finder, Raindrop), though opening it moved it up (D110).
    return keepListScroll(list, scrollAt, keyed && found ? document.getElementById(`row-${lineKey(found)}`) : null);
  }, [listShown, scrollAt]);

  const onListKey = (e: ReactKeyboardEvent) => {
    if (!lines.length || !currentLine) return;
    const now = Date.now();
    const begun = now - typed.current.at < TYPE_GAP && typed.current.text !== "";
    // Any key but a letter of a title ends the title being typed (an arrow, Esc, a shortcut).
    if (!typesTitle(e, begun)) typed.current.text = "";
    const at = lines.indexOf(currentLine);
    if (e.key === "Escape" && picked.length) {
      e.preventDefault();
      e.stopPropagation();
      unpick();
    } else if (e.code === "KeyA" && e.metaKey && !e.shiftKey && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      setPicked(itemIds);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.shiftKey && currentLine.kind === "item") {
      // Finder: ⇧↑↓ grow or shrink the pick from where it started.
      e.preventDefault();
      if (!picked.length || !anchor.current) anchor.current = currentLine.item.id;
      const i = itemIds.indexOf(currentLine.item.id);
      setKeyed(true);
      pickRange(itemIds[Math.max(0, Math.min(itemIds.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]!);
    } else if (!inTextField(e.nativeEvent) && toEnd(e)) {
      e.preventDefault();
      unpick();
      setKeyed(true);
      setCursor(lineKey(lines.at(toEnd(e) < 0 ? 0 : -1)!));
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      unpick();
      if (!keyed) {
        setKeyed(true);
        setCursor(lineKey(currentLine));
        return;
      }
      const next = lines[Math.max(0, Math.min(lines.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) setCursor(lineKey(next));
    } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && keyed && !e.metaKey && !e.altKey) {
      // Finder's outline: → opens a course's lessons, ← closes them, and from a lesson goes to its course.
      if (currentLine.kind === "course") {
        e.preventDefault();
        toggleCourse(currentLine.id, e.key === "ArrowRight");
      } else if (currentLine.lesson && e.key === "ArrowLeft") {
        e.preventDefault();
        setCursor(`course:${currentLine.item.course!.id}`);
      }
    } else if (e.key === "Enter" && e.ctrlKey && keyed) {
      // The Mac's own key for a shortcut menu (⌃↵): the row's ⋯, which is no Tab stop of its own (F381).
      e.preventDefault();
      const more = document.getElementById(`row-${lineKey(currentLine)}`)?.querySelector<HTMLElement>(".more");
      more?.focus({ preventScroll: true });
      more?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
      // No menu came (the row is not drawn in full yet): the keys stay with the list.
      const list = e.currentTarget as HTMLElement;
      requestAnimationFrame(() => more?.getAttribute("aria-expanded") !== "true" && document.activeElement === more && list.focus({ preventScroll: true }));
    } else if (e.key === "Enter" && keyed) {
      e.preventDefault();
      if (currentLine.kind === "course") openSource(lessonFirst(currentLine).id);
      else openRow(currentLine.item.id);
    } else if (is(e.nativeEvent, "rename") && keyed) {
      e.preventDefault();
      setRenamingRow(lineKey(currentLine));
    } else if (is(e.nativeEvent, "link") && (many.length > 1 ? many : keyed && currentLine.kind === "item" ? [currentLine.item] : []).some((i) => i.url)) {
      e.preventDefault();
      void copyLinks(many.length > 1 ? many : [(currentLine as Extract<Line, { kind: "item" }>).item], notify);
    } else if (is(e.nativeEvent, "pin") && many.length > 1 && !many.some((i) => i.archived_at)) {
      e.preventDefault();
      pinMany();
    } else if (is(e.nativeEvent, "pin") && keyed && many.length < 2 && currentLine.kind === "item" && !currentLine.item.archived_at) {
      e.preventDefault();
      void pinSource(currentLine.item);
    } else if (!inTextField(e.nativeEvent) && typesTitle(e, begun)) {
      // Finder's type-select (F8): the first letters of a title select its row. Stopped here, so a plain
      // letter bound elsewhere (N opens a skill's note) never also acts while he types a title.
      e.preventDefault();
      e.stopPropagation();
      const text = (begun ? typed.current.text : "") + e.key;
      typed.current = { text, at: now };
      const i = typeJump(lines.map((l) => (l.kind === "item" ? l.item.title : l.title)), text, keyed ? at : -1);
      if (i < 0) return;
      unpick();
      setKeyed(true);
      setCursor(lineKey(lines[i]!));
    }
  };
  /** What he has typed of a title, and when the last letter came (Finder's type-select). */
  const typed = useRef({ text: "", at: 0 });

  /** A source row's title edited in place (Finder's Rename): optimistic, put back if the write fails. */
  const [renamingRow, setRenamingRow] = useState<string | null>(null);
  /** A rename field closed: the list takes the keys again. */
  const doneRenaming = (byKey: boolean) => {
    setRenamingRow(null);
    if (byKey) listRef.current?.focus({ preventScroll: true });
  };
  // What the lists do is written once for the Mac and the iPhone (list-actions.ts); here, how he asks for it.
  const lists: Lists = {
    ore,
    skills,
    items: (f) => setItems((all) => all && f(all)),
    archived: setArchived,
    setSkills,
    change: listChange,
    // A failed write reads again too (`() => true`), as `settled` did: what the sidebar put back is checked. One read, by the store.
    skillChange: (c) => change(notify, { out: (w) => store.writing(["skills"], w, () => true), ...c }),
    reloadSkills,
    cursor: { now: cursor, set: setCursor },
  };
  const sourceList = sourceActions(lists);
  const skillList = skillActions(lists);
  /** A source row's title edited in place. False when the write failed (and a toast said why), so the field keeps what he typed. */
  const retitle = sourceList.retitle;

  const skillOf = (id: string): Skill => skills.find((k) => k.id === id) ?? { id, name: id, priority: "P2" };

  /** Archives a source (hidden from lists and search, files and cards kept), with Undo: out of the reader too. */
  const archiveSource = (item: Item) => {
    if (openId === item.id) setOpenId(null);
    return sourceList.archive(item);
  };
  /** Brings an archived source back to its tab, with Undo. */
  const restoreSource = sourceList.restore;

  const { arrange, deleteCollection, move: moveSkill, setImportance, archive: archiveSkill } = skillList;
  const collections = skillList.collections();

  /** A skill's actions: the sidebar's right-click and ⋯. */
  const skillMenu = (s: Skill): MenuAction[] => [
    { id: "open", label: "Open", run: () => openSkill(s.id) },
    // That skill alone, with no "What to review" (D59; the iPhone's menu has it, D228): from a skill, ⌘R asked
    // about every skill and he had to untick the rest (real-use round 7).
    ...(s.archived ? [] : [{ id: "review", label: "Review this skill", run: () => startReview([s.id]) }]),
    { id: "exercises", label: "Edit exercises…", run: () => setExercisesOf({ skill: s.id }) },
    // One dialog holds the name, icon, color and collection, so one item opens it, name ready to type.
    { id: "edit", label: "Edit skill…", divider: true, run: () => editSkill(s.id, true) },
    ...(collections.some((c) => c !== s.collection) || s.collection
      ? [{
          id: "move",
          label: "Move to",
          run: () => {},
          sub: [
            ...collections.filter((c) => c !== s.collection).map((c) => ({ id: `to:${c}`, label: c, icon: <Folder />, run: () => moveSkill(s, c) })),
            ...(s.collection ? [{ id: "to:", label: "No collection", icon: <X />, run: () => moveSkill(s, "") }] : []),
          ],
        }]
      : []),
    { id: "importance", label: "Importance", run: () => {}, sub: importanceActions(s, setImportance) },
    { id: "copy-note", label: "Copy skill note", run: () => void copyNote({ skill: s.id }, notify) },
    s.archived ? { id: "unarchive", label: "Bring back", divider: true, run: () => archiveSkill(s, false) } : { id: "archive", label: "Archive skill", divider: true, run: () => archiveSkill(s, true) },
    { id: "delete", label: "Delete skill…", danger: true, run: () => setDeleting(s.id) },
  ];

  type CourseLine = Extract<Line, { kind: "course" }>;
  const courseSkills = (c: CourseLine) => [...new Set(c.lessons.flatMap((l) => l.skills))];
  /** Files every lesson of a course under a skill, or takes them all off it. Lesson by lesson, as for a
   *  selection: each keeps its other skills, and Undo gives each back exactly what it had. */
  const fileCourse = (c: CourseLine, k: Skill, on = !c.lessons.every((l) => l.skills.includes(k.id))) => void sourceList.fileItems(wholeCourse(c), inQuotes(c.title), k, on);
  /** Every listed lesson of the course, whatever the page shows: a skill's page rows hold only that skill's. */
  const wholeCourse = (c: CourseLine) => (items ?? []).filter((i) => i.course?.id === c.id);
  const renameCourse = (c: CourseLine, title: string) => sourceList.renameCourse(c, [...wholeCourse(c), ...archived.filter((i) => i.course?.id === c.id)], title);
  const archiveCourse = (c: CourseLine) => {
    const lessons = wholeCourse(c);
    if (openId && lessons.some((l) => l.id === openId)) setOpenId(null);
    void sourceList.archiveCourse(c, lessons);
  };
  /** Lessons the course has gained since, and those that didn't come in the first time (F2563). */
  const updateCourse = (url: string) => void addSources([{ kind: "link", url, update: true }], []);
  const courseActions = (c: CourseLine): MenuAction[] => [
    { id: "open", label: c.next && c.next.status !== "inbox" ? "Continue" : "Open", hint: "↵", run: () => openSource(lessonFirst(c).id) },
    { id: "lessons", label: c.open ? "Hide lessons" : "Show lessons", hint: c.open ? "←" : "→", run: () => toggleCourse(c.id) },
    { id: "rename", label: "Rename…", hint: label(keys.rename), divider: true, run: () => setRenamingRow(`course:${c.id}`) },
    sourceList.courseMove(c, wholeCourse(c)),
    ...(c.url ? [{ id: "original", label: "Open course page", hint: label(keys.original), run: () => original({ ...lessonFirst(c), url: c.url }, "open") }, { id: "new-lessons", label: "Get missing and new lessons", run: () => updateCourse(c.url!) }] : []),
    ...(skills.length
      ? [{
          id: "skills",
          label: "Skills",
          run: () => {},
          sub: skills.map((k) => ({ id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: c.lessons.every((l) => l.skills.includes(k.id)), run: () => fileCourse(c, k) })),
        }]
      : []),
    { id: "importance", label: "Importance", run: () => {}, sub: manyImportanceActions(wholeCourse(c), skills, (p) => void sourceList.importanceMany(wholeCourse(c), p, inQuotes(c.title))) },
    showMenu,
    { id: "archive", label: "Archive course", hint: label(keys.archive), danger: true, divider: true, run: () => void archiveCourse(c) },
  ];

  /** The pick ends when what was picked is acted on (a course's lessons and a dragged set are not the pick). */
  const acting = (sel: Item[]) => {
    if (sel === many) unpick();
    return sel;
  };
  const copySources = (list: Item[]) =>
    void copyCited(citeSources(list)).then(() => notify(list.length > 1 ? `Copied ${count(list.length, "source")} as Markdown` : "Copied as Markdown"), (e) => notify(errorText(e), "error"));
  /** One path per line, as Finder's Copy as Pathname does for several files. */
  const copyPaths = (list: Item[]) =>
    void navigator.clipboard.writeText(list.map(pathOf).join("\n")).then(() => notify(list.length > 1 ? `Copied ${list.length} paths` : "Path copied"), (e) => notify(errorText(e), "error"));
  /** A change the library refused gives the pick back: nothing changed, so the same press can try again, where it
   *  used to leave him picking twenty rows a second time (real-use round 10). Not over a pick made since. */
  const onPick = (sel: Item[], run: (sel: Item[]) => Promise<boolean>) => {
    const mine = sel === many;
    void run(acting(sel)).then((ok) => !ok && mine && setPicked((now) => (now.length ? now : sel.map((i) => i.id))));
  };
  const archiveMany = (sel = many) => onPick(sel, (s) => sourceList.archiveMany(s));
  const restoreMany = (sel = many) => onPick(sel, (s) => sourceList.restoreMany(s));
  const moveMany = (to: Item["status"], sel = many) => onPick(sel, (s) => sourceList.moveMany(s, to));
  const fileMany = (k: Skill, on: boolean, sel = many) => onPick(sel, (s) => sourceList.fileMany(s, k, on));
  // These two leave the rows where they are, so the pick stays for the next one.
  const pinMany = (sel = many) => void sourceList.pinMany(sel);
  const importanceMany = (p: Priority | "", sel = many) => void sourceList.importanceMany(sel, p);
  /** The picked sources' actions: the same as one row's that make sense for many, named for the count. */
  const manyActions = (sel = many): MenuAction[] => {
    const what = count(sel.length, "source");
    if (sel.every((i) => i.archived_at)) return [{ id: "restore", label: `Restore ${what}`, run: () => restoreMany(sel) }];
    return [
      sel.every((i) => i.status === "done")
        ? { id: "toread", label: `Move ${what} to To read`, run: () => moveMany("reading", sel) }
        : { id: "done", label: `Move ${what} to Done`, run: () => moveMany("done", sel) },
      ...(skills.length
        ? [{
            id: "skills",
            label: "Skills",
            run: () => {},
            sub: skills.map((k) => {
              const all = sel.every((i) => i.skills.includes(k.id));
              return { id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: all, run: () => fileMany(k, !all, sel) };
            }),
          }]
        : []),
      { id: "pin", label: sel.every((i) => i.pinned_at) ? `Unpin ${what}` : `Pin ${what} to top`, hint: label(keys.pin), run: () => pinMany(sel) },
      { id: "importance", label: "Importance", run: () => {}, sub: manyImportanceActions(sel, skills, (p) => importanceMany(p, sel)) },
      { id: "copy", label: `Copy ${what} as Markdown`, hint: label(keys.copy), divider: true, run: () => copySources(sel) },
      ...(sel.some((i) => i.url) ? [{ id: "link", label: "Copy links", hint: label(keys.link), run: () => void copyLinks(sel, notify) }] : []),
      { id: "path", label: "Copy paths", hint: label(keys.path), run: () => copyPaths(sel) },
      showMenu,
      { id: "archive", label: `Archive ${what}`, hint: label(keys.archive), danger: true, divider: true, run: () => archiveMany(sel) },
    ];
  };


  const moveSource = sourceList.moveTo;
  const pinSource = sourceList.pin;
  const setSourceImportance = sourceList.setImportance;
  /** A pinned source moved among the pinned of this list (drag, or Move up/down), to `to` among them. */
  const movePinned = (item: Item, to: number) => sourceList.movePinned(item, tabRows.filter((i) => i.pinned_at), to);


  const refile = sourceList.refile;
  const fileSource = sourceList.fileUnder;
  const skillNow = useRef(skill);
  skillNow.current = skill;
  const madeSkill = (s: Skill) =>
    skillMade(s, notify, () => (reloadSkills(), void refresh()), (id) => skillNow.current === id && goHome());
  /** A skill typed into a source's skill picker: made at once, so the picker can tick it. */
  const createSkill = async (name: string) => {
    try {
      const made = await ore<Skill>("skills", "add", opt("name", name), opt("collection", ""));
      setSkills((all) => [...all, made]);
      reloadSkills();
      madeSkill(made);
      return made;
    } catch (e) {
      notify(errorText(e), "error");
    }
  };

  /** Move up / down among the pinned of this list, the keyboard's way to the drag. */
  const pinMoves = (r: Item): MenuAction[] => sourceList.pinMoves(r, tabRows.filter((i) => i.pinned_at));
  const rowActions = (r: Item): MenuAction[] => [
    { id: "open", label: "Open", hint: "↵", run: () => openRow(r.id) },
    { id: "review-source", label: "Review this source", run: () => startReview(null, r.id) },
    { id: "exercises", label: "Edit exercises…", run: () => setExercisesOf({ item: r.id }) },
    { id: "rename", divider: true, label: "Rename…", hint: label(keys.rename), run: () => setRenamingRow(r.id) },
    ...(r.archived_at ? [] : [{ id: "pin", label: r.pinned_at ? "Unpin" : "Pin to top", hint: label(keys.pin), run: () => void pinSource(r) }]),
    ...pinMoves(r),
    ...(r.archived_at
      ? [{ id: "restore", label: "Restore", run: () => void restoreSource(r) }]
      : [
          r.status === "done"
            ? { id: "toread", label: "Move to To read", run: () => void moveSource(r, "reading") }
            : { id: "done", label: "Move to Done", run: () => void moveSource(r, "done") },
        ]),
    ...(skills.length
      ? [{
          id: "skills",
          label: "Skills",
          run: () => {},
          sub: skills.map((k) => ({ id: k.id, label: k.name, icon: <SkillIcon icon={k.icon} color={k.color} dot className="palette-icon" />, checked: r.skills.includes(k.id), run: () => fileSource(r, k) })),
        }]
      : []),
    { id: "importance", label: "Importance", run: () => {}, sub: sourceImportanceActions(r, skills, (p) => void setSourceImportance(r, p)) },
    ...(r.url || r.source_file ? [{ id: "original", divider: true, label: "Open original", hint: label(keys.original), run: () => original(r, "open") }] : []),
    { id: "reveal", label: "Reveal in Finder", hint: label(keys.reveal), divider: !(r.url || r.source_file), run: () => original(r, "reveal") },
    { id: "copy", label: "Copy as Markdown", hint: label(keys.copy), run: () => copySources([r]) },
    ...(r.url ? [{ id: "link", label: "Copy link", hint: label(keys.link), run: () => void copyLinks([r], notify) }] : []),
    { id: "path", label: "Copy path", hint: label(keys.path), run: () => copyPaths([r]) },
    showMenu,
    ...(r.archived_at ? [] : [{ id: "archive", label: "Archive", hint: label(keys.archive), danger: true, divider: true, run: () => void archiveSource(r) }]),
  ];

  /** A source's submenu in ⌘K: one row that opens its list, and once he types, each of its choices as a row of its own
   *  (each skill to file under or take it from, each importance level it isn't at). */
  const subActions = (a: MenuAction): Action[] => [
    { id: a.id, label: `${a.label}…`, sub: a.sub, run: () => {} },
    ...(a.id === "importance"
      ? a.sub!.filter((b) => !b.checked).map((b) => ({ id: `${a.id}:${b.id}`, label: `Importance: ${b.label}`, keywords: ["priority", "focus", "normal", "light"], typed: true, run: b.run }))
      : a.sub!.map((b) => ({ id: `${a.id}:${b.id}`, label: b.checked ? `Remove from ${b.label}` : `File under ${b.label}`, keywords: ["skill", "move"], typed: true, run: b.run }))),
  ];

  /** What ⌘K offers on a source row of its own (Tab on the row): its ⋯ menu's actions, each skill a row of
   *  its own. Not Rename, which edits a list row in place, nor the list's own Show menu and pin moves. */
  const paletteSourceActions = (id: string): Action[] => {
    const r = (items ?? []).find((i) => i.id === id);
    if (!r) return [];
    return rowActions(r)
      .filter((a) => !["rename", "pin-up", "pin-down"].includes(a.id) && a !== showMenu)
      .flatMap((a): Action[] => (a.sub ? subActions(a) : [{ id: a.id, label: a.label, hint: a.hint, run: a.run }]));
  };

  /** ⌘K follows what is open (a source, a skill page), never what is selected in a list (D178): a row's
   *  actions are on its ⋯ and its right-click. */
  /** Where the keys go when a layer closes and what opened it is gone (the palette's field, a Home that changed). */
  const screenFocus = () => [".home .home-go", null, ".reader-scroll", ".home .home-open", "main :is(button, a[href], [tabindex='0'])"].map((q) => (q ? document.querySelector<HTMLElement>(q) : listRef.current)).find(usable) ?? null;
  const actions: Action[] = [
    // An open source: the same actions as its ⋯ menu; "Rename…" edits the title in place.
    ...(openId
      ? readerActions.current.flatMap((a): Action[] =>
          a.sub
            ? subActions(a)
            : [{ id: a.id, label: a.id === "rename" ? "Rename source…" : a.id === "archive" ? `${a.label} source` : a.label, hint: a.hint, run: a.id === "rename" ? () => setRenameSource((n) => n + 1) : a.run }],
        )
      : []),
    // The day's main job comes first among the app-wide actions, as Raycast puts the likely one on top.
    { id: "review", label: "Start review", hint: label(keys.review), run: askReview },
    ...(openId ? [{ id: "back", label: skill ? `Back to ${skillOf(skill).name}` : "Back to sources", hint: "Esc", run: () => setOpenId(null) }] : []),
    // Wherever it isn't already open, the Feed and a source too (real-use round 20: from the Feed the words asked the tutor).
    ...(skill || openId || place !== "sources" || onlyNoSkill(filters) ? [{ id: "all", label: "All sources", run: openAll }] : []),
    ...(!openId && !onSkillPage ? [{ id: "filter", label: "Search sources", hint: label(keys.filter), keywords: ["search", "find"], run: () => {
      setPlace("sources");
      requestAnimationFrame(() => filterRef.current?.focus());
    } }] : []),
    { id: "tutor", label: tutorOpen ? "Close the tutor" : "Tutor chat…", hint: label(keys.tutor), keywords: ["ask", "library", "question", "chat", "answer", "ai", "quiz"], run: () => (tutorOpen ? closeTutor() : openTutor()) },
    ...(PHONE ? [] : [
      { id: "ambience", label: "Ambience…", hint: label(keys.ambience), keywords: ["sound", "music", "focus", "noise", "radio"], run: () => requestAnimationFrame(() => requestAnimationFrame(() => setRadioOpen(true))) },
      ...CHANNELS.filter((c) => ambienceState().playing !== c.id).map((c) => ({ id: `ambience-${c.id}`, label: `Play ${c.name}`, keywords: ["sound", "music", "radio"], typed: true, run: () => void playAmbience(c.id) })),
      ...(ambienceState().playing ? [{ id: "ambience-stop", label: "Stop ambience", keywords: ["sound", "music", "silence", "mute"], run: stopAmbience }] : []),
    ]),
    ...(tutor.turns.length ? [{ id: "tutor-new", label: "New tutor chat", keywords: ["ask", "chat", "clear"], run: () => { tutor.fresh(); openTutor(); } }] : []),
    ...(onHome ? [] : [{ id: "home", label: "Go to Home", hint: label(keys.home), run: goHome }]),
    // The menus' words find their action here too (F1207): the Feed's view menu, and View ▸ Toggle Note while reading.
    ...(onFeed || feedSplit ? [{ id: "feed-check", label: "Check for new posts", keywords: ["refresh", "reload", "update", "rss", "feeds"], run: () => feedCheck.current?.() }] : []),
    ...(openId && !finishing ? [{ id: "notes", label: "Toggle note", hint: label(keys.notes), keywords: ["note", "notes", "side panel", "show note", "hide note"], run: toggleNotes }] : []),
    ...(onFeed ? [] : [{ id: "go-feed", label: "Go to Feed", hint: label(keys["go-feed"]), keywords: ["rss", "newsletter", "blog", "follow"], run: goFeed }]),
    { id: "add", label: "Add source", hint: label(keys.add), run: () => setAdding(true) },
    { id: "follow", label: "Follow a feed…", keywords: ["rss", "newsletter", "blog", "subscribe", "channel"], typed: true, run: () => (setFollowing(true), setAdding(true)) },
    { id: "file", label: "Open file", hint: label(keys.file), run: () => void pickFiles() },
    { id: "add-tab", label: "Add page from browser tab", keywords: ["safari", "chrome", "signed in", "medium", "x"], run: () => void addSources([{ kind: "tab" }], addTo ? [addTo] : []) },
    ...TABS.map((s) => ({ id: s.key, label: `Go to ${s.label}`, hint: label(keys[s.key]), run: () => go(s.id) })),
    ...(archived.length ? [{ id: "go-archived", label: "Go to Archived", run: () => go("archived") }] : []),
    ...(skill
      ? [
          ...(skillOf(skill).archived ? [] : [{ id: "review-skill", label: `Review ${skillOf(skill).name}`, keywords: ["review this skill", "quiz", "practice", "exercises"], run: () => startReview([skill]) }]),
          { id: "edit-skill", label: `Edit skill ${skillOf(skill).name}…`, keywords: ["rename", "icon", "color", "collection"], run: () => editSkill(skill, true) },
          // The skill menu's own words find it here too (real-use round 20).
          { id: "skill-exercises", label: `Edit exercises of ${skillOf(skill).name}…`, keywords: ["edit exercises", "reword", "retire"], run: () => setExercisesOf({ skill }) },
          // "Move to" from the sidebar's ⋯, one entry per collection.
          ...(skillMenu(skillOf(skill)).find((a) => a.id === "move")?.sub ?? []).map((b) => ({
            id: `skill-move:${b.id}`,
            label: b.id === "to:" ? `Move ${skillOf(skill).name} out of ${skillOf(skill).collection}` : `Move ${skillOf(skill).name} to ${b.label}`,
            keywords: b.id === "to:" ? ["collection", "group", "no collection"] : ["collection", "group"],
            run: b.run,
          })),
          ...LEVELS.filter((l) => skillOf(skill).archived || l.p !== (skillOf(skill).priority ?? "P2")).map((l) => ({ id: `skill-level:${l.p}`, label: `Importance of ${skillOf(skill).name}: ${l.label}`, keywords: ["priority", "focus", "normal", "light", "level"], run: () => setImportance(skillOf(skill), l.p) })),
          skillOf(skill).archived
            ? { id: "skill-unarchive", label: `Bring back ${skillOf(skill).name}`, keywords: ["archive", "restore", "unarchive"], run: () => archiveSkill(skillOf(skill), false) }
            : { id: "skill-archive", label: `Archive skill ${skillOf(skill).name}`, keywords: ["hide", "shelve", "pause"], run: () => archiveSkill(skillOf(skill), true) },
          { id: "delete-skill", label: `Delete skill ${skillOf(skill).name}…`, run: () => setDeleting(skill) },
        ]
      : []),
    // Any skill, from anywhere: its name after the word is enough.
    ...skills.filter((s) => !s.archived && s.id !== skill).map((s) => ({ id: `review-skill:${s.id}`, label: `Review ${s.name}`, keywords: ["quiz", "practice", "exercises"], typed: true, run: () => startReview([s.id]) })),
    // Display settings last: ⌘K ↵ on an empty query does the likely thing, never flips a setting (2026-11-08).
    ...THEMES.filter((t) => t.id !== theme).map((t) => ({ id: `theme:${t.id}`, label: `Appearance: ${t.label}`, keywords: ["theme", "light", "dark", "mode"], run: () => setTheme(t.id) })),
    ...CHIP_LOOKS.filter((l) => l.id !== chipLook()).map((l) => ({ id: `chips:${l.id}`, label: `Skill tags: ${l.label}`, keywords: ["chips", "pills", "compact"], run: () => setChipLook(l.id) })),
    ...(openId && !finishing ? WIDTHS.filter((w) => w.id !== width).map((w) => ({ id: `width:${w.id}`, label: `Reading width: ${w.label}`, keywords: ["column", "measure"], run: () => setWidth(w.id) })) : []),
    ...(openId && !finishing
      ? [
          { id: "bigger", label: "Bigger text", hint: label(keys.bigger), keywords: ["font", "size", "zoom"], run: bigger },
          { id: "smaller", label: "Smaller text", hint: label(keys.smaller), keywords: ["font", "size", "zoom"], run: smaller },
          ...(size !== DEFAULT_SIZE ? [{ id: "size-default", label: "Default text size", keywords: ["font", "zoom", "reset"], run: () => setSize(DEFAULT_SIZE) }] : []),
          ...PAGES.filter((t) => t.id !== page).map((t) => ({ id: `page:${t.id}`, label: `Reading page: ${t.label}`, keywords: ["theme", "light", "dark", "white"], run: () => setPage(t.id) })),
          ...FONTS.filter((t) => t.id !== font).map((t) => ({ id: `font:${t.id}`, label: `Reading font: ${t.label}`, keywords: ["font", "serif", "sans", "typeface"], run: () => setFont(t.id) })),
          ...SPACINGS.filter((t) => t.id !== spacing).map((t) => ({ id: `spacing:${t.id}`, label: `Line spacing: ${t.label}`, keywords: ["leading", "line height", "spacing"], run: () => setSpacing(t.id) })),
        ]
      : []),
    // The list's details, as the row menus' Show submenu (D108).
    ...(!openId && !onHome && !onFeed
      ? DETAILS.map((d) => ({ id: `detail:${d.id}`, label: `${details.includes(d.id) ? "Hide" : "Show"} ${d.label.toLowerCase()} on rows`, keywords: ["column", "details", "metadata", "row"], run: () => toggleDetail(d.id) }))
      : []),
    { id: "sidebar", label: collapsed ? "Show sidebar" : "Hide sidebar", hint: label(keys.sidebar), run: toggleSidebar },
    { id: "settings", label: "Settings", hint: label(keys.settings), keywords: ["preferences", "goal", "width", "ai"], run: () => setSettings({}) },
    { id: "shortcuts", label: "Keyboard shortcuts", hint: label(keys.shortcuts), run: () => setHelp(true) },
  ];

  /** The other skills a row is under, under its title (D114): its skill pills, as everywhere else. */
  const skillsOf = (ids: string[]) => <SkillChips ids={ids} skills={skills} />;
  const rowDetails = <RowDetails details={details} toggle={toggleDetail} />;
  // What a row's handlers and menus call, read when they run: a row re-renders only when what it
  // shows changes (below), so ↑↓ through a long list repaints two rows, not all of them.
  const live = useRef({ openSource, openRow, pickRange, pickToggle, retitle, doneRenaming, refile, createSkill, manyActions, rowActions, many, picked, boxPick });
  live.current = { openSource, openRow, pickRange, pickToggle, retitle, doneRenaming, refile, createSkill, manyActions, rowActions, many, picked, boxPick };
  useEffect(() => {
    if (!listShown) return;
    const down = (e: MouseEvent) => {
      const list = listRef.current;
      if (list && !overlayRef.current && blankStart(e, list)) boxDrag.current = dragRows(e, list, live.current.boxPick());
    };
    window.addEventListener("mousedown", down);
    return () => {
      window.removeEventListener("mousedown", down);
      boxDrag.current?.();
    };
  }, [listShown]);
  /** A row's optional details last, at fixed widths, so they line up down the list whatever the chips.
   *  A course takes its first added date. */
  const detailCols = (r: { url?: string }, captured: string[]) => {
    const site = details.includes("site") ? siteOf(r.url) : undefined;
    const first = captured.reduce((a, b) => (b < a ? b : a), captured[0] ?? "");
    return (
      <>
        {details.includes("site") && <span className="col site">{site}</span>}
        {details.includes("added") && <span className="col added">{first && added(first)}</span>}
      </>
    );
  };
  /** Who made it, under the title before its skills (D114), when Author is shown. */
  const authorOf = (r: { author?: string; url?: string }) => {
    const by = details.includes("author") ? byline(r, details.includes("site")) : null;
    if (!by) return null;
    return by.site ? (
      <Hint text="No author named: the site it came from">
        <span className="by from-site">{by.text}</span>
      </Hint>
    ) : (
      <span className="by">{by.text}</span>
    );
  };
  const row = (r: Item, lesson = false) => {
    const snip = q && !titled.has(r) ? hits.snip.get(r.id) || undefined : undefined;
    const on = keyed && currentLine?.kind === "item" && currentLine.item === r;
    const sel = picked.includes(r.id);
    const dragged = rowDrag?.many ? rowDrag.many.some((i) => i.id === r.id) : rowDrag?.item.id === r.id && !rowDrag.course;
    const pickN = sel ? many.length : 0;
    // Off screen, a row's menus and hints wait until it scrolls in (Lite.tsx): a long list opens at once.
    return (
      <OnScreen key={r.id} id={`row-${r.id}`} full={on || renamingRow === r.id}>
        {q && hits.q === q && hits.snip.get(r.id) === "" && !titled.has(r) && <WantsLine id={r.id} want={wantSnippet} />}
        <Same
          deps={[r, lesson, snip, q, on, sel, pickN, dragged, renamingRow === r.id, skills, skill, onSkillPage, details, mayAnswer.get(r.id)]}
          render={() => rowView(r, lesson, snip, on, sel, pickN, dragged)}
        />
      </OnScreen>
    );
  };
  const rowView = (r: Item, lesson: boolean, snip: string | undefined, on: boolean, sel: boolean, pickN: number, dragged: boolean) => {
    const others = r.skills.filter((s) => !onSkillPage || s !== skill);
    const read = Number(load(`ore.pos.${r.id}`)) || 0;
    const left = r.status === "done" || r.archived_at ? null : timeLeft(r, read, read <= 0);
    // A row in a pick of several acts for the whole pick.
    const acts = () => (live.current.picked.includes(r.id) && live.current.many.length > 1 ? live.current.manyActions() : live.current.rowActions(r));
    return (
      <WithMenu actions={acts}>
      <DragRow
        id={r.id}
        dragged={dragged}
        role="row"
        aria-selected={on || sel}
        className={`row${lesson ? " lesson" : ""}${on ? " on" : ""}${sel ? " sel" : ""}${lesson && r.status === "done" ? " finished" : ""}${r.pinned_at ? " pinned" : ""}${snip ? " hit" : ""}`}
        onClick={(e) => (e.shiftKey ? live.current.pickRange(r.id) : e.metaKey ? live.current.pickToggle(r.id) : live.current.openRow(r.id))}
      >
        {/* A lesson (D79): its number in the course, and a check once done, where a source has its picture. */}
        {lesson && <span className="part">{r.course!.part}</span>}
        {lesson && (r.status === "done" ? (
          <Hint text="Done">
            <Check className="done-mark" size={11} weight="bold" aria-label="Done" />
          </Hint>
        ) : (
          <span className="done-mark" aria-hidden="true" />
        ))}
        {!lesson && (() => {
          // How far he got, as YouTube shows it: a line on the picture's bottom edge (D326).
          const at = r.status === "done" ? 0 : read;
          return (
            <span className="thumb-at">
              <Thumb item={r} iconSize={16} />
              {at >= 0.02 && <ThumbLine share={at} />}
            </span>
          );
        })()}
        {/* Two lines (D114): the title, then who made it and what kind it is, or, matched in its text,
            highlights or note, the line that says why. Its skills (the page's own left out) have a column of
            their own, so they line up down the list; a lesson's are its course's, so it shows none. Renaming swaps the title alone, so the row keeps
            its height and the list stays still. */}
        <span className="row-main">
          <span className="row-line">
            {renamingRow === r.id
              ? <TitleField value={r.title} onSave={(t) => live.current.retitle(r.id, r.title, t.trim())} onClose={(byKey) => live.current.doneRenaming(byKey)} />
              : <span className="title">{r.title}</span>}
            {/* Why this row is above newer ones: he pinned it (a mark, not a tint, which read as a stale selection). */}
            {r.pinned_at && <Pin className="pin-mark" size={12} aria-label="Pinned" />}
          </span>
          {r.unavailable ? (
            <span className="snip">Unavailable</span>
          ) : snip ? (
            <span className="snip">{snippet(snip, q)}</span>
          ) : !lesson && <span className="row-line row-meta">{authorOf(r)}<span className="kind-line">{[kindLabel(kindOf(r)), left].filter(Boolean).join(" · ")}</span></span>}
        </span>
        {!PHONE && onSkillPage && mayAnswer.has(r.id) && (
          <span className="row-q said" role="img" aria-label={`May answer: ${mayAnswer.get(r.id)!.join("; ")}`}>
            <AskIcon size={16} aria-hidden="true" /><span aria-hidden="true">{mayAnswer.get(r.id)![0]}</span>
          </span>
        )}
        {PHONE && onSkillPage && mayAnswer.has(r.id) && (
          <Hint text={<span className="hint-q">{mayAnswer.get(r.id)!.map((t, i) => <span key={i}>{t}</span>)}</span>} side="top">
            <span className="row-q" role="img" aria-label={`May answer: ${mayAnswer.get(r.id)!.join("; ")}`}>
              <AskIcon size={16} aria-hidden="true" />
            </span>
          </Hint>
        )}
        {!lesson && !snip && !r.unavailable && (
          <span className="row-skills">
            <SkillPicker inRow skills={skills} value={r.skills} title={r.title} onChange={(next, before, k) => void live.current.refile(r, next, before, k)} onCreate={(name) => live.current.createSkill(name)}>
              {others.length > 0 && skillsOf(others)}
            </SkillPicker>
          </span>
        )}
        {detailCols(r, [r.captured_at])}
        <MoreButton label={pickN > 1 ? `Actions for ${count(pickN, "source")}` : `Actions for ${r.title}`} actions={acts} hoverOnly inRow />
      </DragRow>
      </WithMenu>
    );
  };
  /** A course's row (D79): one click opens the lesson to read next; the caret lists its lessons under it. */
  const courseRow = (c: CourseLine) => {
    const key = `course:${c.id}`;
    const on = keyed && currentLine === c;
    const others = courseSkills(c).filter((s) => !onSkillPage || s !== skill);
    const started = c.lessons.some((l) => l.status !== "inbox");
    const cover = courseThumb(c.lessons);
    return (
      <WithMenu key={key} actions={courseActions(c)}>
      <DragRow
        id={key}
        dragged={rowDrag?.course?.id === c.id}
        role="row"
        aria-selected={on}
        aria-expanded={c.open}
        className={`row course${on ? " on" : ""}`}
        onClick={() => openSource(lessonFirst(c).id)}
      >
        <Hint text={c.open ? "Hide lessons" : "Show lessons"}>
          <button
            className="course-caret"
            aria-label={c.open ? `Hide lessons of ${c.title}` : `Show lessons of ${c.title}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleCourse(c.id);
            }}
            data-no-drag
          >
            <CaretRight size={11} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
        {/* The course's own picture, else its first lesson's that has one, like any source; else a cap. */}
        {cover ? (
          <Thumb item={cover} iconSize={16} />
        ) : (
          <span className="thumb none" aria-hidden="true">
            <GraduationCap size={16} />
          </span>
        )}
        <span className="row-main">
          <span className="row-line">
            {renamingRow === key
              ? <TitleField value={c.title} label="Course title" onSave={(t) => renameCourse(c, t)} onClose={doneRenaming} />
              : <span className="title">{c.title}</span>}
          </span>
          <span className="row-line">
            {authorOf({ author: courseAuthor(c.lessons), url: c.url ?? c.lessons[0]?.url })}
            <span className="kind-line">Course</span>
            {/* Closed, it says which lesson a click opens; open, the lessons below say it. */}
            {!c.open && c.next && started && <span className="course-next">{c.next.course!.part} · {c.next.title}</span>}
          </span>
        </span>
        <span className="row-skills">
          <SkillPicker inRow skills={skills} value={courseSkills(c)} title={c.title} onChange={(next, _, k) => fileCourse(c, k, next.includes(k.id))} onCreate={createSkill}>
            {others.length > 0 && skillsOf(others)}
          </SkillPicker>
        </span>
        {detailCols({ url: c.url ?? c.lessons[0]?.url }, c.lessons.map((l) => l.captured_at))}
        <MoreButton label={`Actions for ${c.title}`} actions={courseActions(c)} hoverOnly inRow />
      </DragRow>
      </WithMenu>
    );
  };
  const waitingForList = !listError && !rows.length && (!sourcesReady || (!!q && hits.q !== q));
  const listLate = useLate(waitingForList, 300);
  const line = (l: Line) => (l.kind === "course" ? courseRow(l) : row(l.item, l.lesson));
  const list = (
    // Right-click between or below the rows offers the list's create action (Finder's New Folder).
    <WithMenu actions={[{ id: "add", label: "Add source", hint: label(keys.add), run: () => setAdding(true) }]}>
    <div
      className="list"
      ref={listRef}
      tabIndex={0}
      // The focused, scrolling group; its rows are in a grid of their own below, so its empty states,
      // errors and Show all stand outside the grid, whose children are rows only.
      role="group"
      aria-label={TABS.find((s) => s.id === status)?.label ?? "Archived"}
      aria-activedescendant={keyed && currentLine ? `row-${lineKey(currentLine)}` : undefined}
      onFocus={(e) => {
        // Finder/Mail: Tab into the list reveals the remembered row (or the first). A row's
        // own button taking focus, or focus restored after a pointer action, keeps its target.
        if (e.target !== e.currentTarget || lastKey() !== "Tab" || !currentLine) return;
        setKeyed(true);
        setCursor(lineKey(currentLine));
        document.getElementById(`row-${lineKey(currentLine)}`)?.scrollIntoView({ block: "nearest" });
      }}
      onKeyDown={onListKey}
      onPointerMove={() => keyed && setKeyed(false)}
    >
      {waitingForList && listLate && <div className="empty-state"><Working label={sourcesReady ? "Searching sources…" : "Loading sources…"} /></div>}
      {listError && (
        <div className="empty-state err" role="alert">
          <p>{listError}</p>
          {/* After he fixes it in Terminal, the list comes back without a relaunch. */}
          <button className="pill-btn" onClick={() => { setSourcesReady(false); setListError(null); reload(); }}>
            Try again
          </button>
        </div>
      )}
      {!listError && sourcesReady && !q && rows.length === 0 && (filters.length ? (
        <div className="empty-state">
          Nothing in {TABS.find((s) => s.id === status)?.label ?? "Archived"} matches these filters. <button className="link" onClick={() => setFilters([])}>Clear them</button>
        </div>
      ) : status === "toread" && items?.length === 0 ? <EmptyStart onAdd={() => setAdding(true)}>{empty(status, keys)}</EmptyStart> : <div className="empty-state">{empty(status, keys)}</div>)}
      {q && hits.q === q && hits.error && <div className="empty-state err" role="alert">Couldn’t search the text: {hits.error} Titles still filter.</div>}
      {!listError && sourcesReady && q && hits.q === q && !hits.error && rows.length === 0 && (
        <div className="empty-state">
          Nothing in {TABS.find((s) => s.id === status)?.label ?? "Archived"} matches “{q}”.{" "}
          {elsewhere.map((t) => <Fragment key={t.id}><button className="link" onClick={() => go(t.id)}>{t.n} in {t.label}</button>{" "}</Fragment>)}
          <button className="link" onClick={() => setQuery("")}>Clear the search</button>
        </div>
      )}
      {/* A grid, not a listbox: a row holds its own controls (chips, ⋯), which an option may not (ARIA's layout grid). */}
      {rows.length > 0 && <div role="grid" aria-multiselectable="true" aria-label="Sources">
      <DndContext
        sensors={rowSensors}
        // dnd-kit's live region goes to <body>: a grid's children are rows only.
        accessibility={{ container: document.body }}
        onDragStart={(e) => {
          const l = lines.find((x) => lineKey(x) === e.active.id);
          const p = e.activatorEvent as PointerEvent;
          // Dragging a picked source carries the whole pick (Finder).
          const carry = l?.kind === "item" && many.length > 1 && picked.includes(l.item.id) ? many : undefined;
          if (l) setRowDrag({ item: l.kind === "course" ? lessonFirst(l) : l.item, course: l.kind === "course" ? l : undefined, many: carry, skill: null, at: { x: p.clientX, y: p.clientY } });
        }}
        onDragMove={() => {
          setRowDrag((d) => d && { ...d, skill: skillUnder(), gap: pinGapUnder(d), at: pointer! });
        }}
        onDragEnd={() => {
          const skill = skillUnder();
          // Read where he lets go: dnd-kit tells of a move only once it is drawn, and a quick drop is before that.
          const gap = rowDrag && pinGapUnder(rowDrag);
          if (gap) {
            // The gap counts the pinned rows with the dragged one still in place.
            const pinned = tabRows.filter((i) => i.pinned_at);
            const from = pinned.findIndex((i) => i.id === rowDrag.item.id);
            void movePinned(rowDrag.item, gap.index > from ? gap.index - 1 : gap.index);
            return setRowDrag(null);
          }
          const k = skill && skills.find((x) => x.id === skill);
          // A course dropped on a skill files every lesson there.
          if (rowDrag?.many && k) {
            if (!rowDrag.many.every((i) => i.skills.includes(k.id))) fileMany(k, true);
          } else if (rowDrag?.course && k && !rowDrag.course.lessons.every((l) => l.skills.includes(k.id))) void fileCourse(rowDrag.course, k);
          else if (rowDrag && !rowDrag.course && k && !rowDrag.item.skills.includes(k.id)) void fileSource(rowDrag.item, k);
          setRowDrag(null);
        }}
        onDragCancel={() => setRowDrag(null)}
      >
        {q && byTitle.length > 0 && byText.length > 0 && <div className="list-group">Title</div>}
        {/* One list, searched or not: a search keeps the rows it finds instead of drawing them again. */}
        <LongList key={scrollAt} place={scrollAt} upTo={keyed && currentLine ? lines.indexOf(currentLine) : 0} onDrawn={rowsDrawn}>{q ? byTitle.map((r) => row(r)) : lines.map(line)}</LongList>
        {byText.length > 0 && <div className="list-group">In the text, highlights or notes</div>}
        {byText.map((r) => row(r))}
        {rowDrag?.gap && <div className="row-drop" style={{ left: rowDrag.gap.left, top: rowDrag.gap.y - 1, width: rowDrag.gap.width }} />}
        {rowDrag && (
          // Follows the pointer, beside it, so the skill under it stays visible.
          <div className="row-ghost" style={{ left: rowDrag.at.x + 14, top: rowDrag.at.y + 10 }}>
            {rowDrag.many ? count(rowDrag.many.length, "source") : (rowDrag.course?.title ?? rowDrag.item.title)}
          </div>
        )}
      </DndContext>
      </div>}
      {onSkillPage && !q && groups.length > SKILL_CAP && (
        <button className="show-all" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${groups.length}`}
        </button>
      )}
    </div>
    </WithMenu>
  );
  /** From a search field: ↓ moves into the rows it found, ↵ opens the first (Linear, Raindrop). */
  const searchKeys = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && rows.length) {
      e.preventDefault();
      setKeyed(true);
      setCursor(rows[0]!.id);
      listRef.current?.focus({ preventScroll: true });
    } else if (e.key === "Enter" && rows[0]) openRow(rows[0].id);
  };
  // A press in the field off its tags focuses the search; a press in a tag's list (a portal, whose events bubble here) does not.
  const toSearch = () => filterRef.current?.focus();
  const sources = (
    <>
      <div className="list-bar source-bar">
        <ViewMenu status={status} archived={archivedInSkill.length > 0} go={go} />
        <div className={`filter${filters.length ? " filtered" : ""}`} onMouseDown={(e) => e.currentTarget.contains(e.target as Node) && !(e.target as Element).closest("button, input") && (e.preventDefault(), toSearch())}>
          <MagnifyingGlass size={13} aria-hidden="true" />
          <FilterTags items={tabAll} skills={skills} filters={filters} onChange={setFilters} back={toSearch} />
          <Hint text="Filter by title, then text, highlights and notes" keys="filter">
            <input
              ref={filterRef}
              value={query}
              placeholder={filters.length ? "" : "Search"}
              spellCheck={false}
              aria-label="Search sources"
              onChange={(e) => searchSources(e.target.value, e.nativeEvent as InputEvent)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  if (query) setQuery("");
                  else listRef.current?.focus({ preventScroll: true });
                } else if (e.key === "Backspace" && !e.repeat && !query && filters.length) {
                  e.preventDefault();
                  setFilters(filters.slice(0, -1));
                } else searchKeys(e);
              }}
            />
          </Hint>
          {!query && !filters.length && <kbd>{label(keys.filter)}</kbd>}
          <FilterButton items={tabAll} skills={skills} filters={filters} onChange={setFilters} back={toSearch} />
        </div>
        {rowDetails}
      </div>
      {list}
    </>
  );

  const tutorButton = !tutorOpen && !overlay && <TutorBubble onOpen={() => morph(openTutor)} said={unheard.said} failed={unheard.failed} thinking={unheard.thinking} onHush={unheard.hush} />;
  return (
    <div className={`app${collapsed ? " collapsed" : ""}${tutorDocked ? " tutoring" : ""}${sideWidth.dragging ? " sizing" : ""}${sideWidth.folding ? " folding" : ""}`}>
      <div className="titlebar" data-tauri-drag-region />
      <Hint text={collapsed ? "Show sidebar" : "Hide sidebar"} keys="sidebar">
      <button
        className="side-toggle"
        aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
        aria-expanded={!collapsed}
        onClick={() => morph(toggleSidebar)}
        onMouseEnter={collapsed ? peekIn : undefined}
        onMouseLeave={collapsed ? peekOut : undefined}
      >
        <SidebarSimple size={16} aria-hidden="true" />
      </button>
      </Hint>
      <div className="nav-arrows">
        <Hint text="Back" keys="nav-back">
          <button aria-label="Back" disabled={!history.canBack} onClick={history.back}>
            <ArrowLeft size={15} aria-hidden="true" />
          </button>
        </Hint>
        <Hint text="Forward" keys="nav-forward">
          <button aria-label="Forward" disabled={!history.canForward} onClick={history.forward}>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </Hint>
      </div>
      {collapsed && <div className="side-edge" aria-hidden="true" onMouseEnter={peekIn} onMouseLeave={() => !peek && clearTimeout(peekTimer.current)} />}
      {!collapsed && (
        <Hint text="Drag to resize or hide · double-click to reset" side="right">
          <div className={`divider side-divider${sideWidth.dragging ? " dragging" : ""}`} role="separator" aria-orientation="vertical" aria-label="Resize the sidebar" {...sideWidth.divider} />
        </Hint>
      )}
      <Sidebar
        skills={skills}
        skill={sideSkill}
        within={!!openItem}
        home={onHome}
        onHome={goHome}
        // A post read from the Feed sits under Feed, as a source sits under its skill.
        feed={place === "feed" && !onSkillPage && (!openId || previews.current.has(openId))}
        onFeed={goFeed}
        loose={loose}
        noSkill={openItem ? !openItem.preview && !openItem.skills.length : place === "sources" && onlyNoSkill(filters)}
        onNoSkill={openNoSkill}
        hidden={collapsed && !peek}
        peek={collapsed && peek}
        onPointer={(over) => (over ? clearTimeout(peekTimer.current) : peekOut())}
        drop={dropping ? (dropping.skill ?? "") : (rowDrag?.skill ?? homeDrop ?? undefined)}
        onOpen={(id) => (id ? openSkill(id) : openAll())}
        menu={skillMenu}
        newSkill={newSkill}
        collection={collectionAsk ?? undefined}
        onCreated={(s, open = true) => {
          reloadSkills();
          madeSkill(s);
          if (open) openSkill(s.id);
        }}
        onError={(why) => notify(why, "error")}
        // A drag is a step too, quietly (Finder): ⌘Z puts the skill or collection back where it was.
        onArrange={(layout, step) => arrange(step ?? "Moved in the sidebar", layout, step ? "info" : "quiet")}
        onDeleteCollection={deleteCollection}
        onReview={(ids) => startReview(ids)}
        places={{
          home: [{ id: "review", label: "Start review", run: () => startReview(null) }],
          feed: [{ id: "follow", label: "Follow a blog or newsletter…", run: () => (goFeed(), setFollowing(true), setAdding(true)) }],
          all: [{ id: "add", label: "Add a source…", hint: label(keys.add), run: () => setAdding(true) }],
        }}
      />

      <main className="main">
        {/* Add stays in sight on Home and All sources (Raindrop's + Add); a skill page has its own in Sources. */}
        {!openId && !onSkillPage && (
          <div className="main-tools">
            <Hint text="Add a link, file or text" keys="add">
              <button className="note-toggle" onClick={() => setAdding(true)}>
                + Add
              </button>
            </Hint>
          </div>
        )}
        {/* The tutor's mole floats at the bottom right (D494). Its live line stays when the mole hides (an overlay),
            so VoiceOver hears a reply that lands then (D159). */}
        {tutorButton}
        {/* The ambience radio, the mole's twin at the bottom left (D254). */}
        {!PHONE && <Radio open={radioOpen} onOpenChange={setRadioOpen} />}
        {!PHONE && <FullText />}
        <span className="sr-only" role="status">{unheard.said ? `The tutor answered: ${unheard.said}` : ""}</span>
        {/* A skill page is the same page wherever it was opened from: a place change under it (its folder tab,
            ⌘1, from Home) must not remount it and drop the tab that has focus (F55). */}
        {/* The Feed keeps its place in the tree whether a post is open beside it or not, so its view, scroll and
            the posts read meanwhile stay (D289). */}
        <Box on={onFeed || feedSplit} className={feedSplit ? "feed-split" : "contents"}>
        {(onFeed || feedSplit) && (
          <div className={feedSplit ? `feed-col${feedAway ? " away" : ""}` : "contents"}>
            <Boundary onBack={goHome}>
              <Feed skills={skills} tick={feedTick} blocked={overlay} onOpen={openPost} follow={firstFollow} onFollow={() => (setFollowing(true), setAdding(true))} onCreateSkill={createSkill} notify={notify} reading={feedSplit ? feedPost.url : null} stepOut={feedStep} checkOut={feedCheck} at={feedAt} />
            </Boundary>
          </div>
        )}
        <Box on={feedSplit} className="feed-read">
        <Boundary key={`${openId}-${skill}-${skill ? "" : place}`} onBack={goHome}>
        {openId ? (
          <Reader
            key={openId}
            id={openId}
            known={items?.find((i) => i.id === openId)}
            onStep={feedSplit ? (by) => {
              // The list holds the keys while the next post loads; the post takes them when it shows.
              document.querySelector<HTMLElement>(".feed-col .feed-list")?.focus({ preventScroll: true });
              feedStep.current?.(by);
            } : undefined}
            skills={skills}
            finishing={finishing}
            setFinishing={setFinishing}
            renameSource={renameSource}
            actionsRef={readerActions}
            practiceRef={readerPractice}
            onArchive={(item) => void (item.archived_at ? restoreSource(item) : archiveSource(item))}
            lessons={lessons}
            onOpenLesson={(id) => openSource(id)}
            onUpdateCourse={updateCourse}
            onSound={setSound}
            onPassages={setPassages}
            onListening={setListening}
            priority={openItem?.priority}
            onImportance={(item, p) => void setSourceImportance(item, p)}
            onReview={(item) => startReview(null, item.id)}
            onExercises={(item) => setExercisesOf({ item: item.id })}
            notesOpen={sideShown}
            sideTab={sideTab}
            onShowSide={showSide}
            onPicked={choose}
            floatingTutor={tutorOpen && !tutorDocked}
            onCloseSide={() => morph(() => setSideOpen(false))}
            onToggleSide={() => morph(toggleSide)}
            jumpTo={jumpTo}
            linkedSource={(href) => sourceFor(items ?? [], href)}
            onAddLink={(url) => void addSources([{ kind: "link", url }], [])}
            onLearnAdd={(urls, to, question, now, from) => void learnAdd(urls, to, question, now, from)}
            back={
              reviewing?.paused === openId
                ? { title: "Review", go: () => setOpenId(null) }
                : sideQuest && sideQuest.to === openId
                ? {
                    title: sideQuest.from.title,
                    go: () => {
                      setSideQuest(null);
                      openSource(sideQuest.from.id, sideQuest.question);
                    },
                  }
                : undefined
            }
            blocked={overlay}
            targets={targets}
            onOpenLink={openLink}
            onBack={() => {
              if (place === "home" && !skill) comingBackHome();
              if (openId) lift(openId, true);
              setOpenId(null);
            }}
            // The Reader's changes are to the source it shows: its row alone is read again. Both whole lists, read
            // after every open (it stamps `opened_at`), were a second of a short source's 1.5 s at 1,900 sources (F932).
            onChanged={() => void refresh(openId ? [openId] : undefined)}
            onSkillsChanged={reloadSkills}
            onDone={() => {
              // Only the source he finished closes: one he opened during the moment's second stays, and so does a
              // Finish he started on it (Codex UX sweeps 16, 17).
              const item = openItem;
              if (!item || openItemRef.current?.id === item.id) {
                setOpenId(null);
                setFinishing(false);
              }
              void refresh();
            }}
            notify={notify}
            progress={progress}
          />
        ) : onSkillPage && skill ? (
          <SkillPage
            key={skill}
            skill={skillOf(skill)}
            onReview={(item) => startReview(null, item)}
            sources={{ status, reveal: revealAdded, archived: archivedInSkill.length > 0, go, details: rowDetails }}
            sourceMenu={rowActions}
            onRename={(i, t) => retitle(i.id, i.title, t.trim())}
            drop={skillDrop}
            shelf={items ? shelf : undefined}
            unread={!!listError}
            onReviewSkill={(short, first, straight) => startReview([skill], undefined, short, first, straight)}
            search={{ value: query, set: searchSources, keys: searchKeys }}
            targets={targets}
            blocked={overlay}
            onOpen={openLink}
            onQuestion={(q) => openSource(q.item, q.id)}
            onMatches={setMayAnswer}
            onOpenSource={(id) => openSource(id)}
            onOpenAt={openSource}
            onAdded={reload}
            onAddSource={() => setAdding(true)}
            onSkillChanged={reloadSkills}
            menu={skillMenu(skillOf(skill)).filter((a) => a.id !== "open")}
            importance={importanceActions(skillOf(skill), setImportance)}
            onBringBack={() => archiveSkill(skillOf(skill), false)}
            notify={notify}
            findInNote={skillFind}
            onFound={() => setSkillFind(undefined)}
            sub={sub}
            onSub={setSub}
          >
            {list}
          </SkillPage>
        ) : onHome ? (
          <Home
            notify={notify}
            onAdd={() => setAdding(true)}
            items={items ?? []}
            empty={sourcesReady && !listError && items?.length === 0}
            skills={skills}
            skillsLoading={skillsLoading}
            // Read, though one file in it may be damaged: that one's error never holds back the rest of today.
            itemsReady={sourcesReady}
            itemsFailed={!!listError}
            reload={homeTick}
            blocked={overlay}
            onReview={(pick, short, first, straight) => startReview(pick, undefined, short, first, straight)}
            onOpenSource={openSource}
            onOpenSkill={openSkill}
            // Home renames its own rows (onRename) and takes the lists' row keys on its focused row
            // (D232, D234), so its menu shows them as the lists' do. Not Show, which picks what the lists' rows say.
            sourceMenu={(r) => rowActions(r).filter((a) => a !== showMenu)}
            onCopy={(i) => copySources([i])}
            {...skillDrop}
            onRename={(i, t) => retitle(i.id, i.title, t.trim())}
            onRetry={reload}
          />
        ) : onFeed ? null : (
          sources
        )}
        </Boundary>
        </Box>
        </Box>
        <DropOverlay drop={dropping && ({ kinds: dropping.kinds, skill: dropping.skill ? skillOf(dropping.skill) : null } satisfies Dropping)} />
      </main>
      {tutorOpen && <Tutor chat={tutor} docked={tutorDock} onFit={() => setTutorDock((d) => (save("ore.tutor.fit", d ? "float" : "dock"), !d))} sources={(items ?? []).map((i) => ({ id: i.id, title: i.title }))} skills={skills.map((k) => ({ id: k.id, name: k.name, icon: k.icon, color: k.color }))} reading={openItem ? { id: openItem.id, title: openItem.title, skills: openItem.skills ?? [] } : null} selection={openItem ? chosen : null} lastSelection={() => (openItem && lastChosen.current && Date.now() - lastChosen.current.at < 600 ? lastChosen.current.words : null)} skillPage={pageSkill} onQuiz={(pick) => startReview(pick.length ? pick : null)} onWrite={(ex, source) => {
        // The note takes the room while he writes; the tutor comes back with what he sent (D128.6).
        // The exercise belongs to the source it was asked about: that one opens first if he has moved on.
        const done = (text: string | null) => {
          if (text) tutor.ask({ message: text, item: source.id, title: source.title });
          openTutor();
        };
        if (openId === source.id) {
          if (!readerPractice.current) return;
          setTutorOpen(false);
          return readerPractice.current(ex, done);
        }
        readerPractice.pending = { item: source.id, exercise: ex, done };
        setTutorOpen(false);
        openSource(source.id);
      }} onOpen={(id, at) => {
        // A quote from a skill's note opens that note with the words found, as ⌘K's match does (F1009).
        const note = skillJump(at);
        // Into the source's own note: the floating tutor sits over the side panel that note is in, so it is put away
        // as the docked one is when the panel shows (D128); ⌘J brings the chat back (F1064, Tyler 2026-11-30).
        if (!note && at?.startsWith("note:") && !tutorDock) closeTutor();
        if (!note) return openSource(id, at);
        openSkill(note.skill);
        setSkillFind(note.words);
      }} onClose={closeTutor} />}

      {reviewing && (
        <Boundary key={reviewing.run} onBack={() => endReview()}>
        <Review
          asks={asks}
          pick={reviewing.pick}
          source={reviewing.source}
          short={reviewing.short}
          first={reviewing.first}
          straight={reviewing.straight}
          skills={skills}
          paused={!!reviewing.paused}
          under={palette || help}
          leave={leaveReview}
          onOpenSource={(item, at) => {
            setReviewing((r) => r && { ...r, paused: item });
            openSource(item, at);
          }}
          onDig={(id) => {
            endReview();
            askDig(id);
            openSkill(id);
          }}
          onClose={endReview}
          // Started from a sheet (What to review) that is gone now, or with nothing focused: Home's Start review,
          // else the list, the reader's text, Home's first row or tile, the page's first control (the first that
          // can take focus; picked again if Home's refresh takes it away).
          giveBack={screenFocus}
          onLogged={() => setHomeTick((n) => n + 1)}
          notify={notify}
        />
        </Boundary>
      )}

      {asking && (
        <ReviewPick
          today={asking}
          skills={pickerSkills(asking, skills, skillsLoading)}
          onClose={() => setAsking(null)}
          onStart={(pick) => {
            setAsking(null);
            startReview(pick);
          }}
        />
      )}

      {palette && (
        <Palette
          giveBack={screenFocus}
          leave={reviewing && !reviewing.paused ? leaveForPalette : undefined}
          actions={actions}
          recent={recent.flatMap((id) => (id === openId ? [] : (items ?? []).filter((i) => i.id === id)))}
          openSource={openId ? [...(items ?? []), ...archived].find((i) => i.id === openId) ?? { id: openId } : undefined}
          items={items ?? []}
          loading={!sourcesReady && !listError}
          sourceError={listError}
          retrySources={refresh}
          skills={skills}
          skill={skill}
          onSkill={openSkill}
          onSkillNote={(id, words) => {
            openSkill(id);
            setSkillFind(words);
          }}
          onOpen={openSource}
          onAsk={(q) => openTutor(q)}
          onFeed={(url) => (goFeed(), setFeedAt({ url }))}
          onChat={(id) => (openTutor(), void tutor.open(id))}
          onLink={{
            follow: (url) => (progress("Finding its feed…"), void followFeed(url, []).then((why) => why && notify(why, "error"))),
            add: (url) => void addSources([{ kind: "link", url }], addTo ? [addTo] : []),
          }}
          sourceActions={paletteSourceActions}
          onNewSkill={() => {
            if (collapsed) toggleSidebar();
            setNewSkill((n) => n + 1);
          }}
          onCollection={(name, rename) => {
            if (collapsed) toggleSidebar();
            setCollectionAsk((c) => ({ name, rename, n: (c?.n ?? 0) + 1 }));
          }}
          onCreated={(s, here) => {
            reloadSkills();
            madeSkill(s);
            if (here) openSkill(s.id);
          }}
          onClose={() => setPalette(false)}
        />
      )}
      {adding && (
        <AddBox
          skill={addTo ? skillOf(addTo) : null}
          skills={skills}
          have={[...(items ?? []), ...archived]}
          onOpen={openSource}
          onCreate={createSkill}
          onAdd={(list, to, toastError) => addSources(list, to, toastError)}
          onFollow={followFeed}
          following={following}
          onPickFiles={chooseFiles}
          onClose={() => setAdding(false)}
          giveBack={() => [document.querySelector<HTMLElement>(".feed-list")].find(usable) ?? screenFocus()}
          notify={notify}
        />
      )}
      {help && <Shortcuts onClose={() => setHelp(false)} notify={notify} />}
      {exercisesOf && <Exercises of={exercisesOf} sourceOf={(id) => items?.find((i) => i.id === id)?.title} notify={notify} onOpenSource={openSource} onClose={() => setExercisesOf(null)} />}
      {settings && <Settings section={settings.section} onClose={closeSettings} notify={notify} giveBack={screenFocus} />}
      {editing && skills.some((s) => s.id === editing) && (
        <SkillEditor
          skill={skillOf(editing)}
          rename={renaming}
          collections={collections}
          onSaved={reloadSkills}
          onClose={() => setEditing(null)}
          onDelete={() => {
            setDeleting(editing);
            setEditing(null);
          }}
          notify={notify}
        />
      )}
      {/* Not before the sources are read: with none counted it has nothing to ask and deletes at once, leaving a
          skill's only sources in no skill, unasked (F963). */}
      {deleting && items && skills.some((s) => s.id === deleting) && (
        <DeleteSkill
          skill={skillOf(deleting)}
          sources={{
            all: (items ?? []).filter((i) => i.skills.includes(deleting)).length,
            only: (items ?? []).filter((i) => i.skills.length === 1 && i.skills[0] === deleting).length,
            archived: archived.filter((i) => i.skills.includes(deleting)).length,
          }}
          onDone={(deleted) => {
            setDeleting(null);
            // Off the sidebar at once; the skills read again once its write lands (onChanged).
            if (deleted) setSkills((all) => all.filter((s) => s.id !== deleting));
          }}
          onChanged={() => {
            reloadSkills();
            void refresh();
          }}
          onFailed={() => {
            const back = skillOf(deleting);
            const at = skills.findIndex((s) => s.id === deleting);
            setSkills((all) => (all.some((s) => s.id === back.id) ? all : [...all.slice(0, at), back, ...all.slice(at)]));
          }}
          notify={notify}
        />
      )}
      {!PHONE && !openId && !overlay && many.length > 1 && <PickBar n={many.length} actions={manyActions()} onClear={unpick} />}
      {/* Hidden under a drop, but kept mounted: the toasts are a live region, read only if it was there first. */}
      <div style={{ display: "contents", visibility: dropping ? "hidden" : undefined }}>{toast}</div>
    </div>
  );
}

type Place = "home" | "sources" | "feed";
/** `query` and `filters`: the list's search and filter tags as he left that view, kept up to date while he is on it. */
type View = { openId: string | null; skill: string | null; sub: Sub; status: Tab; place: Place; query: string; filters: Filter[] };
/** A wrapper only where it lays something out: elsewhere the screen stays a child of <main>, which focus-near.ts reads. */
const Box = ({ on, className, children }: { on: boolean; className: string; children: ReactNode }) => (on ? <div className={className}>{children}</div> : <>{children}</>);
const sameView = (a: View, b: View) => a.openId === b.openId && a.skill === b.skill && a.sub === b.sub && a.status === b.status && a.place === b.place;

/** Back and forward through the views he opened (a source, a skill page, a sources tab), like a
 *  browser. `restore` shows a view, or returns false for one that no longer exists, which is skipped. */
function useHistory(view: View, restore: (v: View, by: -1 | 1) => boolean) {
  const h = useRef<{ stack: View[]; at: number }>({ stack: [], at: -1 });
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;

  useEffect(() => {
    const { stack, at } = h.current;
    if (stack[at] && sameView(stack[at], view)) return;
    const next = [...stack.slice(0, at + 1), view].slice(-100);
    h.current = { stack: next, at: next.length - 1 };
    rerender();
  }, [view.openId, view.skill, view.sub, view.status, view.place]); // eslint-disable-line react-hooks/exhaustive-deps
  // Typing a search or picking a filter is not a step of its own: it updates the view he is on (a browser's replaceState).
  useEffect(() => {
    const { stack, at } = h.current;
    if (stack[at] && sameView(stack[at], view)) stack[at] = { ...stack[at], query: view.query, filters: view.filters };
  }, [view.query, view.filters]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = useCallback((by: -1 | 1) => {
    const { stack } = h.current;
    let from = h.current.at;
    for (let at = from + by; at >= 0 && at < stack.length; ) {
      h.current.at = at; // set first, so the view change it causes is not recorded as a new step
      if (restoreRef.current(stack[at]!, by)) break;
      // Gone since (a source deleted, a feed preview dropped): it leaves the history, so an arrow with
      // nowhere left to go goes dim instead of doing nothing.
      stack.splice(at, 1);
      if (by < 0) (from--, at--);
      h.current.at = from;
    }
    rerender();
  }, []);

  /** The tab of the view he is on, put right without a step of its own: Back then leaves the view. */
  const settle = useCallback((status: Tab) => {
    const { stack, at } = h.current;
    if (stack[at]) stack[at] = { ...stack[at], status };
  }, []);

  const back = useCallback(() => step(-1), [step]);
  const forward = useCallback(() => step(1), [step]);
  const { stack, at } = h.current;
  return useMemo(() => ({ back, forward, settle, canBack: at > 0, canForward: at < stack.length - 1 }), [back, forward, settle, at, stack.length]);
}

type PinGap = { index: number; y: number; left: number; width: number };
/** The gap among the list's pinned rows nearest the pointer, while it is over them (half a row past
 *  the first and last counts too); null elsewhere, so a drag to the sidebar shows no line. */
function pinGap(at: { x: number; y: number }, list: HTMLElement | null): PinGap | null {
  const rows = [...(list?.querySelectorAll<HTMLElement>(".row.pinned") ?? [])].map((el) => el.getBoundingClientRect());
  if (!rows.length) return null;
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  if (at.x < first.left || at.x > first.right || at.y < first.top - first.height / 2 || at.y > last.bottom + last.height / 2) return null;
  let index = rows.findIndex((r) => at.y < r.top + r.height / 2);
  if (index < 0) index = rows.length;
  const y = index === 0 ? first.top : index === rows.length ? last.bottom : (rows[index - 1]!.bottom + rows[index]!.top) / 2;
  return { index, y, left: first.left, width: first.width };
}

/** A source row that drags onto a sidebar skill to file it there (Raindrop: drag a bookmark onto a
 *  collection). A click still opens it: the drag starts only after the pointer moves 6px. */
/** Renders `render()` again only when one of `deps` changes (by identity). What it renders must
 *  read anything else it needs when it runs (App's `live` ref), never from the render it was made in. */
const Same = memo(
  ({ render }: { deps: unknown[]; render: () => ReactNode }) => <>{render()}</>,
  (a, b) => a.deps.length === b.deps.length && a.deps.every((d, i) => Object.is(d, b.deps[i])),
);

function DragRow({ id, dragged, children, ref, ...props }: { id: string; dragged: boolean; children: ReactNode; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, "id">) {
  const { setNodeRef, listeners, attributes } = useDraggable({ id });
  // The row is a grid row (`role="row"`), not dnd-kit's button: its pressed state and tab stop go too.
  const { role: _role, tabIndex: _tab, "aria-pressed": _pressed, ...a11y } = attributes;
  // The context menu's trigger passes its ref too; both need the node.
  const setRef = (el: HTMLDivElement | null) => {
    setNodeRef(el);
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };
  return (
    <div
      ref={setRef}
      id={`row-${id}`}
      {...a11y}
      {...props}
      // The context menu's trigger brings its own pointer-down handler; run both.
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        listeners?.onPointerDown?.(e);
      }}
      onKeyDown={(e) => {
        props.onKeyDown?.(e);
        listeners?.onKeyDown?.(e);
      }}
      className={`${props.className ?? ""}${dragged ? " dragged" : ""}`}
    >
      {/* One cell, laid out as the row (display: contents): a grid row needs a cell, the look needs none. */}
      <span role="gridcell" className="cell">{children}</span>
    </div>
  );
}
