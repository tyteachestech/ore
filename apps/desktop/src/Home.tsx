import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from "react";
import { useOpening, useOpenThings } from "./HomeNow";
import { asking, endOf, leftAt, lengthOf, loadPath, notToday, savePath, todaysPath } from "./home-path";
import { TryLine, whenSaid } from "./Forge";
import { KeyPointOff, Pin, Target } from "./icons";
import { PathStep, StepBody, stepProps, StepSub } from "./PathStep";
import { questionText } from "./Questions";
import { QuestionMark, TryMark } from "./skill/Marks";
import { soFar } from "./skill/questions-near";
import { openOnQuestion } from "./skill/open-question";
import { Mole } from "./Mole";
import { Hint } from "./Hint";
import { inTextField, is, label, useKeymap } from "./keys";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { SkillIcon } from "./IconPicker";
import { SkillSaid } from "./Skills";
import { lastRead, lessonsOf, nextLesson, opt, ore, PHONE, rereadLocal, type Item, type Skill, type Today } from "./ore";
import { flushSync } from "react-dom";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { goalOptions, minutes, minutesText } from "./Ring";
import { change, valueChange } from "./change";
import { asksWhat, knowsDue, lastToday, pickerSkills, pickLeft, rememberToday, ReviewPick } from "./ReviewPick";
import { archivedOnly } from "./Skills";
import { KindMark, Thumb } from "./Thumb";
import { siteOf } from "./details";
import { Roll } from "./Roll";
import { count, errorText, load, save, useKeptScroll, useDay, useLibraryChanges, type Notify } from "./util";
import { focusQuietly } from "./focus-near";
import { SkillDrops, useSkillDrag } from "./SkillDrops";
import { drawNow, letGo } from "./drag";
import { TitleField } from "./TitleField";
import { keepFocusNear } from "./focus-near";
import { ExerciseText } from "./ExerciseText";
import "./home.css";
import type { Sub } from "./Forge";
import { store } from "./store";
import { useLate, Working } from "./Working";

/** Home (D58): today's goal and what is due, the sources he is reading, and each skill's
 *  strength. Apple Fitness for the ring; Start review asks what to review (D80). */
/** What he is reading, for today's path to take one from: what he read last first, on either device: by when it was last opened (the files, D110, and
 *  this device's `ore.opened`) or he last moved on in it (`ore.moved`, places.ts). A lesson he opened stands for
 *  its course (D79): the lesson to read next, once, even when the one he opened is done.
 *  What he added in the last week and hasn't opened joins it by when it was added (Tyler, 2026-11-13:
 *  "favor recently added in home", one list, newest on top), each above the first row older than it; the
 *  older unread stays in To read. A course just added joins as its first lesson, until he opens one of them. */
const NEW_MS = 7 * 86_400_000;
const unopened = (i: Item) => i.status === "inbox" && !i.opened_at;
const isNew = (i: Item, items: Item[], now: number) => {
  if (!unopened(i) || i.archived_at || now - Date.parse(i.captured_at) >= NEW_MS) return false;
  if (!i.course) return true;
  const lessons = lessonsOf(items, i.course.id);
  return lessons[0]!.id === i.id && lessons.every(unopened);
};
export function continueReading(items: Item[], now = Date.now()): Item[] {
  const newest = (a: Item, b: Item) => lastRead(b).localeCompare(lastRead(a));
  // A lesson he has finished still stands for its course, whose next one it brings.
  const byTouch = items.filter((i) => i.status === "reading" || (i.course && i.opened_at)).sort(newest);
  // A course's next lesson stands where he last read in the course.
  const read = new Map<Item, string>();
  for (const i of byTouch) {
    const up = i.course ? nextLesson(lessonsOf(items, i.course.id)) : i;
    if (up && !read.has(up)) read.set(up, lastRead(i));
  }
  const list = [...read.keys()];
  const fresh = items.filter((x) => isNew(x, items, now) && !list.includes(x)).sort(newest);
  let from = 0;
  for (const i of fresh) {
    const at = list.findIndex((x, n) => n >= from && (read.get(x) ?? lastRead(x)) < lastRead(i));
    from = at < 0 ? list.length : at;
    list.splice(from++, 0, i);
  }
  return list;
}

/** What Home offers to jump back in to, beside the path: what he pinned, in his order, then what he last opened or just
 *  added. `skip` is today's reading, which stands in the path. Pins leave two rows, so a new source always shows. */
export function jumpBack(items: Item[], recent: Item[], skills: Skill[], skip: string | undefined, most: number): Item[] {
  const rest = (list: Item[]) => list.filter((i) => i.id !== skip && !i.archived_at && !archivedOnly(i.skills, skills));
  const pinned = rest(items.filter((i) => i.pinned_at)).sort((a, b) => a.pinned_at!.localeCompare(b.pinned_at!));
  const others = rest(recent).filter((i) => !i.pinned_at);
  return [...pinned.slice(0, most - Math.min(2, others.length)), ...others].slice(0, most);
}

/** How far he is in a source, 0 to 1. */
const readTo = (id: string) => Number(load(`ore.pos.${id}`) ?? 0) || 0;
const movedAt = (id: string) => load(`ore.moved.${id}`) ?? "";

/** How long is left of a source, from where he is in it: "6 min left", "1 h 12 min left"; one not opened yet says
 *  its whole length, "22 min". At its end and not finished yet, that Finish waits. Nothing for a source with no text to count. */
export function timeLeft(item: Pick<Item, "words" | "ends" | "type" | "video">, at: number, fresh = false): string | null {
  if (!item.words) return null;
  if (at >= endOf(item)) return "Ready to finish";
  const min = Math.max(1, Math.round(lengthOf(item) * ((item.ends ?? 1) - Math.max(0, at))));
  const span = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return fresh ? span : `${span} left`;
}

/** Under a title in the iPhone's lists: how long is left of it (its whole length before he opens it) and who made it; a
 *  source he has finished says only who made it. */
export function rowLine(item: Pick<Item, "words" | "ends" | "type" | "video" | "status" | "author">, at: number): string {
  const left = item.status === "done" ? null : timeLeft(item, at, at <= 0);
  return [left, item.author?.trim()].filter(Boolean).join(" · ");
}

/** The room today's question and the line under it took, in px, for the next launch to hold while it is read. */
const ROOM = "ore.today-room";
/** Whether the last launch had sources beside today's path ("" for none): the next one stands it there at once. */
const BESIDE = "ore.today-beside";

/** Back restores the step that led away from Home (Finder). */
let focusOnBack: string | null = null;
let backHome = false;
/** Back (⌘[, the back arrow) is landing on Home. */
export const comingBackHome = () => void (backHome = true);

/** An empty library's first screen (D449): the mole large, the one line that says what comes in, and
 *  the button that adds it, so the first screen has something to press. The line is the caller's. */
export function EmptyStart({ onAdd, children }: { onAdd?: () => void; children: ReactNode }) {
  return (
    <div className="empty-start">
      <Mole size={PHONE ? 96 : 112} bare playful />
      <p className="empty-state">{children}</p>
      {onAdd && (
        <button className="pill-btn home-go" onClick={onAdd}>
          Add your first source
        </button>
      )}
    </div>
  );
}

export function Home({ onAdd, items, empty, skills, skillsLoading = false, itemsReady = true, itemsFailed = false, reload, blocked = false, onReview, onOpenSource: openSource, onOpenSkill: openSkill, sourceMenu, onRename, onCopy, onRetry, onDragSkill, onDropOnSkill, notify }: {
  notify: Notify;
  items: Item[];
  /** The library has no sources yet (loaded, not loading): Home says how to add the first. */
  empty?: boolean;
  /** Opens Add: the empty library's button (D449). */
  onAdd?: () => void;
  skills: Skill[];
  skillsLoading?: boolean;
  /** `items` is this launch's whole list, not none yet or last time's. */
  itemsReady?: boolean;
  /** They couldn't be read: nothing is on its way to stand beside today's path. */
  itemsFailed?: boolean;
  /** Changes whenever Home should reload today's numbers (after a review). */
  reload: number;
  /** Review or a sheet is open over Home: its keys are theirs, even while focus is still on the page. */
  blocked?: boolean;
  /** `short`: two minutes after days away (D365). `first`: the exercise it opens with, the one
   *  Home asked; `straight`: he pressed that question itself, so nothing is asked before it. */
  onReview: (pick: string[] | null, short?: boolean, first?: string, straight?: boolean) => void;
  onOpenSource: (id: string) => void;
  onOpenSkill: (id: string, sub?: Sub) => void;
  /** A source's actions: the same right-click menu as in the source list.
   *  Left out (the phone), a row has no menu at all: a long-press must not open an empty one. */
  sourceMenu?: (item: Item) => MenuAction[];
  /** Saves a source's title, typed in place on its row from Rename…. */
  onRename?: (item: Item, title: string) => Promise<boolean>;
  /** ⌘C on the focused source: copies it as Markdown with its link, as the source lists do. */
  onCopy?: (item: Item) => void;
  /** A row dragged from Home: the sidebar skill under the pointer, to light it, and the drop that files it (F10). */
  onDragSkill?: (skill: string | null) => void;
  onDropOnSkill?: (item: Item, skill: string) => void;
  /** Try again also reloads what failed with today's numbers: the sources and the skills. */
  onRetry?: () => void;
}) {
  const keys = useKeymap();
  const onOpenSource = (id: string) => ((focusOnBack = `.home-source[data-id="${CSS.escape(id)}"]`), openSource(id));
  /** Off to a step's own page: Back lands on the step. */
  const leaveTo = (id: string, go: () => void) => ((focusOnBack = `.home-thing[data-id="${CSS.escape(id)}"]`), go());
  const [renaming, setRenaming] = useState<string | null>(null);
  /** Rename… where the source list has it, typed on the row itself. */
  const withRename = (acts: MenuAction[], i: Item): MenuAction[] =>
    acts.flatMap((a) => (a.id !== "rename" ? [a] : onRename ? [{ ...a, run: () => setRenaming(i.id) }] : []));
  // Back on Home, the numbers it last read until fresh ones land: Today and the rows under it draw as one, at once.
  const [today, setToday] = useState<Today | null>(lastToday);
  const [error, setError] = useState<string | null>(null);
  // Home stays mounted under Review: when it hands back, take the Today it read at its end screen before the first
  // paint, so the goal line is already there instead of pushing the list down a moment later (F125).
  useLayoutEffect(() => { const t = lastToday(); if (t) setToday(t); }, [reload]);

  // Its reads land against every write to Today (a goal set in Settings or by `ore goal`, an exercise retired),
  // from any screen; once one settles it reads again (store.ts).
  const todayReads = useRef(store.reader()).current;
  /** Try again was pressed and its read is still out: the button says so, where the old error would sit
   *  unchanged for as long as the library takes (real-use round 5). */
  const [trying, setTrying] = useState(false);
  const refresh = useCallback((retry = false) => {
    const read = todayReads.begin(["today"]);
    const load = () => ore<Today>("today");
    (retry ? rereadLocal().then(load) : load()).finally(letGo).then(
      (t) => {
        if (!read.lands()) return;
        rememberToday(t);
        drawNow(() => (setToday(t), setError(null), setTrying(false)));
      },
      (e) => {
        if (!read.newest()) return;
        setError(errorText(e));
        setTrying(false);
      },
    );
  }, []);
  const changes = useLibraryChanges();
  // A new day after midnight: the minutes start again and what is due grows, without a reload.
  const day = useDay();
  useEffect(() => {
    refresh();
    // A late reply from a Home that closed must not replace the next Home's cached Today.
    return () => { todayReads.begin([]); };
  }, [refresh, reload, changes, day]);
  useEffect(() => store.follow("today", () => refresh()), [refresh]);

  const [picking, setPicking] = useState(false);
  // Fresh numbers can say nothing is due after all: Today says so, not an empty picker.
  useEffect(() => { if (today?.due === 0) setPicking(false); }, [today]);
  /** Never start every skill unasked if any due skill still lacks its name. */
  const choices = pickerSkills(today, skills, skillsLoading);
  const canStart = !!today && today.due > 0 && knowsDue(today, choices);
  /** The skills he picked earlier today still stand. */
  const still = JSON.stringify(pickLeft(today, choices));
  const chosen = useMemo<string[] | null>(() => JSON.parse(still), [still]);
  const first = useOpening(canStart ? today : null, chosen, blocked, reload);
  // From today's numbers while the skills are read, or its name would come late and push the buttons down.
  const firstSkill = [...skills, ...choices].find((s) => s.id === first?.skill);
  // The review is the first step until the goal is met or nothing is left; on a day off it waits without leading.
  const reviewed = !!today && (today.met || !today.due || !today.counts);
  const waits = !reviewed && canStart && first === undefined;
  // On the phone useOpening defers the read itself by 350 ms.
  const loadingQuestion = useLate(waits && !blocked && !picking, PHONE ? 650 : 300);
  const said = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(() => Number(load(ROOM)) || 0);
  /** How tall the words over the buttons he sees are now; 0 while he sees none. */
  const over = useRef(0);
  const [moved, setMoved] = useState(0); // when
  // Words that take other room than is held move the buttons and the steps under them: the buttons go for a moment and
  // nothing answers a press, so a finger on its way to one opens nothing else.
  useLayoutEffect(() => {
    const took = (canStart && said.current?.getBoundingClientRect().height) || 0;
    if (first && took) (setRoom(took), save(ROOM, String(took)));
    const was = over.current;
    over.current = waits && !room ? 0 : took;
    if (was && over.current && Math.abs(was - over.current) >= 0.1) setMoved(performance.now());
  }, [first?.question, first === null, firstSkill?.name, waits, canStart, reviewed]);
  useEffect(() => {
    if (!moved) return;
    const t = setTimeout(() => setMoved(0), 300);
    return () => clearTimeout(t);
  }, [moved]);
  const start = useCallback((straight = false) => onReview(chosen, false, first?.id, straight), [onReview, chosen, first]);

  // ↵ does the step he is on (D58) unless focus is on something that takes Enter itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held ↵ starts once: its repeats never reach a Review or picker opening under it.
      if (e.key !== "Enter" || e.repeat || blocked || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if ((e.target as HTMLElement).closest?.("button, a, input, textarea, [contenteditable='true'], [role='dialog']")) return;
      const go = root.current?.querySelector<HTMLElement>(".home-go");
      if (!go) return;
      e.preventDefault();
      go.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);

  // Arrows move down and up the path, then the sources under it; beside it, ← and → cross over to the nearest row.
  // Nothing is selected until an arrow is pressed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest?.("input, textarea, [contenteditable='true'], [role='dialog'], [role='menu']")) return;
      // A row is focused by its name: the one control in it Tab reaches (#193).
      const all = [...document.querySelectorAll<HTMLElement>(".home :is(.home-source, .home-thing)")];
      if (!all.length) return;
      const tile = t.closest<HTMLElement>(".home-source, .home-thing");
      // From a step's button too, the one Home puts focus on when a step below the review leads.
      const at = tile && t.matches(".home-open, .home-go") ? tile : null;
      if (!at && t !== document.body) return;
      e.preventDefault();
      const box = (el: Element) => el.getBoundingClientRect();
      let next: HTMLElement | undefined = all[0];
      if (at) {
        const side = (el: Element) => el.closest("section");
        const across = all.filter((el) => side(el) !== side(at) && (box(el).left >= box(at).right || box(el).right <= box(at).left));
        const way = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        const off = (el: Element) => Math.abs(box(el).top - box(at).top);
        if (across.length && way) next = across.filter((el) => (box(el).left - box(at).left) * way > 0).sort((a, b) => off(a) - off(b))[0];
        else {
          const list = across.length ? all.filter((el) => side(el) === side(at)) : all;
          next = list[list.indexOf(at) + (e.key === "ArrowDown" || way > 0 ? 1 : -1)];
        }
      }
      next?.querySelector<HTMLElement>(".home-open")?.focus();
      if (at) next?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const root = useRef<HTMLDivElement>(null);
  const now = Date.now();
  const open = useOpenThings(reload);
  const kept = loadPath(day);
  const recent = continueReading(items, now);
  // Last time's skills will do: a read of them that fails never leaves him with nothing to read.
  const ready = !!open && itemsReady && (!skillsLoading || skills.length > 0);
  // One of them can't be read, or takes this long: the focus goes to what there is.
  const pathLate = useLate(!ready, 3000);
  const { path, kept: keep } = todaysPath({
    items, skills, kept, readTo, movedAt, leftAt, now, questions: open?.questions ?? [], tries: open?.tries ?? [], ready,
    // An archived skill's sources wait off Home too (D173).
    reading: recent.filter((i) => !archivedOnly(i.skills, skills)),
  });
  const read = path.read?.item;
  const jump = today || error ? jumpBack(items.filter((i) => i.pinned_at || !kept.not?.includes(i.id)), recent.filter((i) => !kept.not?.includes(i.id)), skills, read?.id, PHONE ? 4 : 6) : [];
  const chose = JSON.stringify(keep);
  // Only a whole choice is kept: one made before his sources or questions were read would lose this morning's.
  useEffect(() => { if (ready) savePath(JSON.parse(chose)); }, [chose, ready]);
  const [, setSkips] = useState(0);
  /** Off today's path and out of Jump back in until tomorrow; the path takes the next one. */
  const skip = (id: string): MenuAction => ({
    id: "not-today", label: "Not today", divider: true,
    run: () => {
      const was = loadPath(day);
      const put = (to: typeof was) => async () => (savePath(to), setSkips((n) => n + 1));
      const without = notToday(was, id);
      void put(without)();
      notify("Set aside until tomorrow", "quiet", put(was), put(without));
    },
  });
  const copyWords = (text: string) => void navigator.clipboard.writeText(text).then(() => notify("Copied"), (e) => notify(errorText(e), "error"));
  const actionsFor = (i: Item) => {
    if (!sourceMenu) return [];
    const acts = withRename(sourceMenu(i), i);
    const at = acts.findIndex((a) => a.danger);
    return i.pinned_at && i.id !== read?.id ? acts : acts.toSpliced(at < 0 ? acts.length : at, 0, skip(i.id));
  };
  const setGoal = (minutes: number) => today && void change(notify, valueChange({
    message: `${minutes} minutes a day`, kind: "quiet", key: "settings", field: "goal goal_minutes", before: today.goal_minutes, after: minutes,
    show: (m) => setToday((t) => t && { ...t, goal_minutes: m, goal_ms: t.goal_ms ? m * 60_000 : t.goal_ms }),
    write: (m) => store.writing(["today"], ore("goal", opt("minutes", String(m)))),
  }));

  // The source lists' keys on a source here (D232, D234): Rename, Pin, Archive, Open original, Reveal and Copy path act on
  // it while it has focus, as its menu does.
  const live = useRef({ items, actionsFor });
  live.current = { items, actionsFor };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.defaultPrevented || inTextField(e)) return;
      const rowEl = (e.target as HTMLElement).closest?.<HTMLElement>(".home .home-source");
      const key = rowEl && (["rename", "pin", "archive", "original", "reveal", "path"] as const).find((k) => is(e, k));
      const item = key && live.current.items.find((i) => i.id === rowEl!.dataset.id);
      const act = item && live.current.actionsFor(item).find((a) => a.id === key);
      if (!act) return;
      e.preventDefault();
      // Focus goes to the source that takes its place, as after the same pick from its menu.
      keepFocusNear(rowEl!);
      act.run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);

  // ⌘C on the focused source copies it, as on a list's selected row; never selected text or a field's.
  useEffect(() => {
    if (!onCopy) return;
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.defaultPrevented || !is(e, "copy") || inTextField(e) || getSelection()?.toString()) return;
      // Only a row he can see is focused (its keyboard ring), never one focus was put on quietly after a click.
      const on = document.activeElement as HTMLElement | null;
      const id = on?.matches(":focus-visible") ? on.closest<HTMLElement>(".home .home-source")?.dataset.id : undefined;
      const item = id ? items.find((i) => i.id === id) : undefined;
      if (!item) return;
      e.preventDefault();
      onCopy(item);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, onCopy, blocked]);

  // Back on Home he is where he was: scrolled there, and on the row or tile he opened, once it is drawn.
  useKeptScroll(root, "home");
  // Read once as Home opens (kept through StrictMode's second run): where Back should put focus, if it was Back.
  const backTo = useRef<string | null>(null);
  const placingFocus = useRef(true);
  const placed = useRef<HTMLElement | null>(null);
  // Once he presses a key or clicks, he has put focus where he wants it: Home stops placing it (a box he opened from
  // Home and closed hands focus back on its own, after Home's own render, CI on #606).
  useEffect(() => {
    const mine = () => { placingFocus.current = false; backTo.current = null; };
    addEventListener("keydown", mine, true);
    addEventListener("pointerdown", mine, true);
    return () => (removeEventListener("keydown", mine, true), removeEventListener("pointerdown", mine, true));
  }, []);
  useLayoutEffect(() => {
    const to = backHome ? focusOnBack : null;
    (backHome = false), (focusOnBack = null);
    if (to) backTo.current = to;
  }, []);
  useLayoutEffect(() => {
    // The control Home put focus on went (Start review, once Today learns nothing is due): place it again.
    const gone = !placingFocus.current && !!placed.current && !placed.current.isConnected && document.activeElement === document.body;
    if (gone) placingFocus.current = true;
    if (PHONE || !placingFocus.current || blocked) return;
    if (document.activeElement && document.activeElement !== document.body) {
      placingFocus.current = false;
      return;
    }
    if (!today && !error) return;
    const row = backTo.current && root.current?.querySelector<HTMLElement>(`${backTo.current} .home-open`);
    // Wait for the skills before deciding where to land when Today already knows review is due.
    if (!row && today?.due && !canStart && skillsLoading && !error) return;
    // Until his questions and plans are read, his own next step may not show, and focus would land on a source beside it.
    if (!row && !ready && !pathLate && !error && !root.current?.querySelector(".home-go")) return;
    // The step he is on, else the first one he can move through with the arrows (F401).
    const el = row || root.current?.querySelector<HTMLElement>(".home-go") || root.current?.querySelector<HTMLElement>(".home-open") || root.current?.querySelector<HTMLElement>("button:not([disabled]), a[href]");
    if (el) {
      placingFocus.current = false;
      placed.current = el;
      focusQuietly(el);
    }
  });

  // The phone already shows a status until the lists arrive. Today's numbers can take longer.
  const waitingForToday = !today && !error;
  const opening = useLate(waitingForToday, 300);
  const elapsed = today ? minutesText(today.active_ms, today.counts ? today.goal_ms : 0) : "";
  const message = today && !(empty && today.due === 0) ? subline(today, empty, !!read) : "";
  // Before his first exercise there is nothing to recall, and a tick there would say he had done something. With nothing
  // to read either, its line still says what to do.
  const any = !!today && (!!today.exercises || !!today.active_ms || !!today.due);
  const recall = !!today && !empty && (any || (ready && !path.read && !!items.length));
  const steps = [
    ...(recall ? [{ kind: "review" as const, done: reviewed }] : []),
    ...(path.read && (today || error) ? [{ kind: "read" as const, done: path.read.done }] : []),
    ...(path.ask && (today || error) ? [{ kind: "ask" as const, done: path.ask.done }] : []),
    ...(path.plan && (today || error) ? [{ kind: "plan" as const, done: path.plan.done }] : []),
  ];
  // While the day's numbers can't be read, Try again is the one thing to press.
  const on = today ? steps.find((s) => !s.done)?.kind : undefined;
  // Until the sources are read the path already stands where it will: moved over as they came, Start review went from
  // under the press on it.
  const beside = !PHONE && steps.length > 0 && (jump.length > 0 || (!itemsReady && !itemsFailed && load(BESIDE) !== ""));
  useEffect(() => { if (itemsReady && today) save(BESIDE, jump.length ? "1" : ""); }, [itemsReady, !!today, !jump.length]);
  /** How full the way on from a step is: whole once it is done, and the review's by its minutes. */
  const state = (kind: (typeof steps)[number]["kind"]) => {
    const done = !!steps.find((s) => s.kind === kind)?.done;
    const way = done && (kind !== "review" || (today?.counts && any)) ? 1 : kind === "review" && today?.goal_ms ? Math.min(1, today.active_ms / today.goal_ms) : 0;
    return { kind, on: kind === on, done, last: steps.at(-1)?.kind === kind, way };
  };
  const doneWord = (done?: boolean) => done && <span className="sr-only">Done: </span>;
  const minutesDone = today && (
    <h1 className="home-time" aria-label={`${elapsed === "<1" ? "Less than 1" : elapsed} of ${today.goal_minutes} minutes today`}>
      <MoreButton className="home-goal" label="Change minutes a day" hint="Minutes a day" icon={<><Roll id="goal" value={elapsed} /> of {today.goal_minutes} min</>}
        actions={goalOptions(today.goal_minutes).map((m) => ({ id: `goal ${m}`, label: `${m} min`, checked: m === today.goal_minutes, run: () => m !== today.goal_minutes && setGoal(m) }))} />
    </h1>
  );
  const at = read ? readTo(read.id) : 0;
  const left = read && !path.read!.done ? timeLeft(read, at, unopened(read)) : null;
  const leftText = left && <span className="home-time">{left}</span>;
  const goAsk = () => path.ask && leaveTo(path.ask.q.id, () => (openOnQuestion(path.ask!.skill.id, path.ask!.q.id), openSkill(path.ask!.skill.id)));
  const goPlan = () => path.plan && leaveTo(path.plan.t.id, () => openSkill(path.plan!.skill.id, `try:${path.plan!.t.id}`));
  /** A press anywhere on a step opens it; its own controls keep theirs. */
  const pressed = (go: () => void) => (e: ReactMouseEvent) => !(e.target as Element).closest("button, a, input") && go();
  /** A source's name, or the field its Rename… puts there. */
  const nameOf = (i: Item, className: string, before?: ReactNode) =>
    renaming === i.id ? (
      <TitleField value={i.title} onSave={(t) => onRename!(i, t)} onClose={() => {
        // Focus goes back to the row the field stood in, not to the page (Finder, the lists).
        flushSync(() => setRenaming(null));
        root.current?.querySelector<HTMLElement>(`.home-source[data-id="${CSS.escape(i.id)}"] .home-open`)?.focus({ preventScroll: true });
      }} />
    ) : (
      <button className={`${className} home-open`} onClick={() => onOpenSource(i.id)}><span>{before}{i.title}</span></button>
    );
  /** What every source here answers to: its menu, a drag onto a sidebar skill, and a press anywhere on it. */
  const source = (i: Item, className: string, inside: ReactNode, more?: object) => (
    <WithMenu key={i.id} actions={() => actionsFor(i)} hold>
      <HomeRow key={i.id} id={i.id} drags={!!onDropOnSkill && !renaming} className={`${className} home-source`} {...more} onClick={pressed(() => onOpenSource(i.id))}>
        {inside}
        {sourceMenu && <MoreButton label="Source actions" actions={() => actionsFor(i)} hoverOnly />}
      </HomeRow>
    </WithMenu>
  );
  const madeBy = (i: Item) => i.course?.title ?? (i.author?.trim() || siteOf(i.url));
  return (
    <div className="home" ref={root}>
      {waitingForToday && opening && !(PHONE && skillsLoading) && <Working label={PHONE ? "Opening Today…" : "Opening Home…"} />}
      {error && (
        <div className="home-error" role="alert">
          <p className="err">{error}</p>
          {/* The first screen: once he fixes what it names (the `ore` command, Bun), it comes back without a relaunch. */}
          <button className="pill-btn" disabled={trying} aria-busy={trying} aria-label={trying ? "Trying again…" : undefined} onClick={() => (setTrying(true), refresh(true), onRetry?.())}>
            {trying ? <Working label="Trying again…" /> : "Try again"}
          </button>
        </div>
      )}
      {/* An empty library: the one thing to do next, as the empty source list says it. */}
      {empty && today && (
        <EmptyStart onAdd={onAdd}>
          {PHONE ? "Nothing to read yet. Add a link, any text, a file or a photo with +." : <>Nothing to read yet. Paste a link, a file or any text with <b>{label(keys.add)}</b>, or drop files here.</>}
        </EmptyStart>
      )}
      {/* One short way through the day: recall, read, settle a question, then use it. The step he is on is large and has
          the one button; a step he has done closes to a line, and the way on from it fills. */}
      <SkillDrops items={items} onDragSkill={onDragSkill} onDropOnSkill={onDropOnSkill}>
      {/* The path comes first for the keys and VoiceOver, and where there is one column; on a wide window it stands on the
          right, with the sources to go back to in the main column (Tyler, 2026-12-30). */}
      <div className="home-room">
      <div className="home-cols" data-beside={beside || undefined} data-moved={!!moved || undefined}>
      {steps.length > 0 && (
      <section className="home-path" aria-label="Today">
        {recall && today && (
          <PathStep step={state("review")} mark={firstSkill ? <SkillIcon icon={firstSkill.icon} color={firstSkill.color} dot /> : <KeyPointOff size={16} />}
            ticked={reviewed && today.counts && any} time={!PHONE && minutesDone} data-color={first && !reviewed ? firstSkill?.color : undefined}>
              <div className="home-said" ref={reviewed ? undefined : said} style={waits && room ? { minHeight: room } : undefined}>
              {reviewed ? (
                <p className="home-title"><span>{any ? message : READ_NEW}</span></p>
              ) : first ? (
                <button className="home-title home-ask" onClick={() => start(true)} aria-label={`Answer: ${first.question}`}><span><ExerciseText text={asking(first.question)} inline /></span></button>
              ) : (
                <p className={`home-title${waits ? " waits" : ""}`}>{waits ? loadingQuestion && <Working label="Loading question…" /> : "Review"}</p>
              )}
              <StepSub what={!reviewed && firstSkill && <SkillSaid skill={firstSkill} />} time={PHONE && minutesDone} />
              </div>
              {canStart && (
                <div className="home-acts" data-away={(waits && !room) || undefined}>
                  {/* The due count stays in the hint (D65.4). Past the goal, or on a day off, it is there and leads nowhere. */}
                  <Hint text={today.returning ? "Start review" : `Start review · ${today.due} due, about ${Math.max(1, minutes(today.estimate_ms))} min in all`} keys="review">
                    <button className={reviewed ? "settings-btn home-quiet" : "pill-btn home-go"} onClick={() => start()}>Start review</button>
                  </Hint>
                  {!reviewed && (
                    <Hint text="A short review: it ends by itself after about two minutes">
                      <button className="settings-btn home-quiet" onClick={() => onReview(chosen, true, first?.id)}>2 minutes</button>
                    </Hint>
                  )}
                  {asksWhat(today, choices) && (
                    // Beside the sources its name took a line of its own: there it is its icon.
                    <Hint text="Choose skills to review">
                      <button className="home-quiet bare home-choose" aria-label="Choose skills" onClick={() => setPicking(true)}><Target size={18} aria-hidden="true" /><span>Choose skills</span></button>
                    </Hint>
                  )}
                </div>
              )}
          </PathStep>
        )}

        {read && (today || error) && source(read, "home-step home-read", (
          <StepBody mark={<KindMark item={read} />} ticked={path.read!.done} time={!PHONE && !beside && leftText}>
            {nameOf(read, "home-title", doneWord(path.read!.done))}
            {!path.read!.done && <StepSub what={madeBy(read)} time={(PHONE || beside) && leftText} />}
            {on === "read" && <div className="home-acts"><button className="pill-btn home-go" onClick={() => onOpenSource(read.id)}>{unopened(read) ? "Read" : at >= endOf(read) ? "Finish" : "Keep reading"}</button></div>}
          </StepBody>
        ), stepProps(state("read")))}

        {path.ask && (today || error) && (
          <WithMenu hold actions={[
            { id: "open", label: "Open question", run: goAsk },
            { id: "source", label: "Open its source", run: () => onOpenSource(path.ask!.q.item) },
            { id: "copy", label: "Copy question", run: () => copyWords(questionText(path.ask!.q)) },
            ...(path.ask.done ? [] : [skip(path.ask.q.id)]),
          ]}>
          <PathStep className="home-thing" data-id={path.ask.q.id} step={state("ask")} mark={<QuestionMark q={path.ask.q} size={20} />} onClick={pressed(goAsk)}>
              <button className="home-title home-open" onClick={goAsk}><span>{doneWord(path.ask.done)}{questionText(path.ask.q)}</span></button>
              {!path.ask.done && <StepSub what={path.ask.fed ? "The reading above may answer it" : soFar(path.ask.q) || <SkillSaid skill={path.ask.skill} />} />}
              {on === "ask" && <div className="home-acts"><button className="pill-btn home-go" onClick={goAsk}>Answer</button></div>}
          </PathStep>
          </WithMenu>
        )}

        {path.plan && (today || error) && (
          <WithMenu hold actions={[
            { id: "open", label: "Open plan", run: goPlan },
            { id: "source", label: "Open its source", run: () => onOpenSource(path.plan!.t.item) },
            ...(path.plan.done ? [] : [skip(path.plan.t.id)]),
          ]}>
          <PathStep className="home-thing" data-id={path.plan.t.id} step={state("plan")} mark={<TryMark t={path.plan.t} size={20} />} data-color={path.plan.skill.color} onClick={pressed(goPlan)}>
              <button className="home-title home-open" onClick={goPlan}><span>{doneWord(path.plan.done)}<TryLine t={path.plan.t} /></span></button>
              {!path.plan.done && <StepSub what={whenSaid(path.plan.t.when) || <SkillSaid skill={path.plan.skill} />} />}
              {on === "plan" && <div className="home-acts"><button className="pill-btn home-go" onClick={goPlan}>Open plan</button></div>}
          </PathStep>
          </WithMenu>
        )}
      </section>
      )}
      {jump.length > 0 && (
        <section className="home-jump" aria-labelledby="home-jump">
          <h2 id="home-jump">Jump back in</h2>
          {jump.map((i) => source(i, "jump-row", (
            <>
              <Thumb item={i} iconSize={16} />
              <div className="jump-text">
                {nameOf(i, "jump-title")}
                <p className="jump-sub">
                  {unopened(i) && <b>New</b>}
                  {[i.status !== "done" && timeLeft(i, readTo(i.id), unopened(i)), madeBy(i)].filter(Boolean).map((t) => <span key={String(t)}>{t}</span>)}
                </p>
              </div>
              {i.pinned_at && <Pin className="jump-pin" size={12} aria-label="Pinned" />}
            </>
          )))}
        </section>
      )}
      </div>
      </div>
      </SkillDrops>
      {/* After the whole path and its question, so neither moves it from under the pointer as it comes in. */}
      {today && open && itemsReady && !(today.due > 0 && (canStart ? first === undefined : skillsLoading)) && <Unreadable list={today.unreadable} />}
      {picking && today && (
        <ReviewPick
          today={today}
          skills={choices}
          onClose={() => setPicking(false)}
          onStart={(pick) => {
            setPicking(false);
            onReview(pick);
          }}
        />
      )}
    </div>
  );
}

const READ_NEW = "All caught up. Read something new.";

/** What a day with nothing to review, or enough of it, says. `empty`: nothing to read, so the empty library's line below
 *  says what to do, not "Read something new". */
function subline(t: Today, empty?: boolean, hasRead?: boolean): string {
  if (!t.counts) return t.due ? "Today is off. Exercises are ready if you feel like it." : "Today is off.";
  // Caught up short of the goal still counts (D60); say why, or a full ring beside "<1 of 10" reads as a bug.
  if (t.met && t.active_ms < t.goal_ms) return t.new_waiting ? `All caught up, so today counts. ${waiting(t)}` : "All caught up, so today counts.";
  if (t.met) return t.caught_up ? (t.new_waiting ? `Goal met. ${waiting(t)}` : "Goal met and all caught up.") : "Goal met. The rest is extra.";
  if (t.due) return "";
  return t.new_waiting ? `All caught up. ${waiting(t)}` : empty ? "" : hasRead ? "All caught up." : READ_NEW;
}

/** New cards the daily limits held back (D65), so "caught up" never reads as "there's nothing left". */
export function waiting(t: Pick<Today, "new_waiting" | "new_per_day">): string {
  const n = t.new_waiting;
  const cards = count(n, "new exercise");
  if (!t.new_per_day) return `${cards} wait. New exercises are off in Settings.`;
  // Past a day's worth, the day's limit is what holds them: new ones take every fifth place whatever is due (D144),
  // so it never says they wait on room in the goal (D65.2's rule, which D144 replaced).
  return n <= t.new_per_day ? `${cards} start${n === 1 ? "s" : ""} tomorrow.` : `${cards} wait. ${t.new_per_day === 1 ? "One starts" : `Up to ${t.new_per_day} start`} each day.`;
}

/** A source whose doc.md can't be read drops out of every list (files-10), so Home names it in one quiet
 *  line; the hint says why (what `ore doctor` says) and a click shows the file in Finder to mend it. */
function Unreadable({ list }: { list: Today["unreadable"] }) {
  if (PHONE || !list.length) return null;
  const text = `${count(list.length, "source")} couldn’t be read`;
  const why = (
    <span className="hint-lines">
      <span>Show it in Finder</span>
      {list.slice(0, 3).map((u) => (
        <span key={u.dir} className="home-unreadable-why">{u.dir.split("/").pop()!.replace(/-[0-9A-Z]{26}$/, "")}: {u.error}</span>
      ))}
    </span>
  );
  return (
    <Hint text={why}>
      <button className="home-unreadable" onClick={() => void revealItemInDir(`${list[0]!.dir}/doc.md`)}>
        {text}
      </button>
    </Hint>
  );
}

/** A source here, which drags onto a sidebar skill (F10); a click still opens it, as the drag starts
 *  only after the pointer moves 6px. The menu's trigger passes its ref and pointer-down too; both run. */
function HomeRow({ id, drags, children, ref, ...props }: { id: string; drags: boolean; children: ReactNode; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, "id">) {
  const { setRef, press } = useSkillDrag(id, drags, ref);
  return (
    <div
      ref={setRef}
      data-id={id}
      {...props}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        press(e);
      }}
      // A right-click on the row's bare space (beside its title, between its lines) is on the row, as in Finder:
      // focus goes to its title first, so the menu hands focus back to the row and not to nothing (F433).
      onContextMenuCapture={(e) => {
        if (!(e.target as Element).closest("button, a, input")) e.currentTarget.querySelector<HTMLElement>(".home-open")?.focus({ preventScroll: true });
      }}
    >
      {children}
    </div>
  );
}
