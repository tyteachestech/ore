import { GearSix } from "./icons";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type HTMLAttributes, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from "react";
import { gemHint, GemRing, NearGoal } from "./Gem";
import { Mole } from "./Mole";
import { Hint } from "./Hint";
import { inTextField, is, label, useKeymap } from "./keys";
import { MoreButton, WithMenu, type MenuAction } from "./Menu";
import { hasIcon, SkillIcon } from "./IconPicker";
import { lessonsOf, levelProgress, nextLesson, opt, ore, PHONE, rereadLocal, touched, type DueEntry, type Item, type Skill, type Today, type Try } from "./ore";
import * as HoverCard from "@radix-ui/react-hover-card";
import { flushSync } from "react-dom";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { DotBar, GoalRing, ThumbLine, minutes, minutesText, Ring } from "./Ring";
import { dueSkills, knowsDue, lastToday, pickerSkills, rememberToday, ReviewPick } from "./ReviewPick";
import { archivedOnly, SkillChips, skillGroups, SkillPicker } from "./Skills";
import { Thumb, thumbSrc } from "./Thumb";
import { siteOf } from "./details";
import { kindOf } from "./filters";
import { localDay } from "../../../packages/core/src/ids";
import { Roll } from "./Roll";
import { count, errorText, load, typedLast, useKeptScroll, useDay, useLibraryChanges, type Notify } from "./util";
import { focusQuietly } from "./focus-near";
import { DndContext, useDraggable, useSensor, useSensors, type DragMoveEvent } from "@dnd-kit/core";
import { RowSensor } from "./drag";
import { TitleField } from "./TitleField";
import { pickRun, typeSelect } from "./typeahead";
import { keepFocusNear } from "./focus-near";
import { ExerciseText } from "./ExerciseText";
import { PickBar } from "./PickBar";
import "./home.css";
import { change } from "./change";
import { tryLabel, type Sub } from "./Forge";
import { store } from "./store";
import { useLate, Working } from "./Working";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Item as UiItem } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { Settings } from "lucide-react";

/** The shadcn trial dresses the Mac's Home only: the iPhone draws this same component with its own sheet, untouched. */
const mac = (c: string) => (PHONE ? "" : c);
/** The Mac's rows stand on shadcn's Item (its Slot hands the row the menu trigger's props); the iPhone's stay bare. */
const macItem = (row: ReactNode, className: string) => (PHONE ? row : <UiItem asChild size="sm" className={className}>{row}</UiItem>);
/** A section's label (shadcn's muted small heading). */
const HEAD = "mt-0 mb-2 px-2 font-sans text-sm font-medium leading-normal text-muted-foreground";
/** A Continue reading row, on shadcn's Item: hover tint, the pick lit, a ring round the one holding focus. */
const ROW = "relative m-0 h-auto min-h-0 flex-nowrap gap-4 px-2 py-2 shadow-none hover:bg-accent/50 [&.sel]:bg-accent has-[.home-open:focus-visible]:border-ring has-[.home-open:focus-visible]:ring-[3px] has-[.home-open:focus-visible]:ring-ring/50 [&_.more]:right-2 [&_.more]:rounded-md [&_.more]:text-muted-foreground [&_.more:hover]:bg-accent [&_.more:hover]:text-foreground";
/** A source's picture on a Home row: one rounded 16:9 box, with a hairline so a white page keeps its edge. */
const PIC = "h-14 w-24 [.home-reading:not(:has(img.thumb))_&]:size-10 overflow-hidden rounded-md bg-muted ring-1 ring-border [&_.thumb]:h-full [&_.thumb]:w-full [&_.thumb]:rounded-none [&_.thumb]:outline-none [&_.thumb.none]:text-muted-foreground";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Home (D58): today's goal and what is due, the sources he is reading, and each skill's
 *  strength. Apple Fitness for the ring; Start review asks what to review (D80). */
/** Continue reading: what he opened last first. This Mac's own list of what it opened (`recent`, the
 *  newest first) leads, then every source in reading by when the files say it was last opened (D110),
 *  so a fresh install or the other Mac doesn't fall back to title order. A lesson he opened stands for
 *  its course (D79): the lesson to read next, once, even when the one he opened is done.
 *  What he added in the last week and hasn't opened joins it by when it was added (Tyler, 2026-11-13:
 *  "favor recently added in home", one list, newest on top), each above the first row older than it; the
 *  older unread stays in To read, so Home never fills with the backlog. On iPhone the same two lists
 *  stay separate, with the unfinished sources first. */
const NEW_MS = 7 * 86_400_000;
const isNew = (i: Item, now: number) => i.status === "inbox" && !i.opened_at && !i.course && !i.archived_at && now - Date.parse(i.captured_at) < NEW_MS;
export function continueReading(items: Item[], recent: string[], now = Date.now(), order: "recent" | "unfinished-first" = "recent"): Item[] {
  const newest = (a: Item, b: Item) => (touched(b) > touched(a) ? 1 : touched(b) < touched(a) ? -1 : 0);
  const byTouch = items.filter((i) => i.status === "reading").sort(newest);
  const list = reading(items, recent, byTouch);
  const fresh = items.filter((x) => isNew(x, now)).sort(newest);
  if (order === "unfinished-first") return [...list, ...fresh];
  let from = 0;
  for (const i of fresh) {
    const at = list.findIndex((x, n) => n >= from && touched(x) < touched(i));
    from = at < 0 ? list.length : at;
    list.splice(from++, 0, i);
  }
  return list;
}
function reading(items: Item[], recent: string[], byTouch: Item[]): Item[] {
  return [
    ...new Set(
      [...recent, ...byTouch.map((i) => i.id)].flatMap((id) => {
        const i = items.find((x) => x.id === id);
        const up = i?.course ? nextLesson(lessonsOf(items, i.course.id)) : i?.status === "reading" ? i : null;
        return up ? [up] : [];
      }),
    ),
  ];
}

/** How long is left of a source, from where he is in it: "6 min left", "1 h 12 min left"; one not opened yet says
 *  its whole length, "22 min". Read at 230 words a minute; a video or a talk is heard at about 150, the pace its
 *  transcript was spoken at. Nothing for a source with no text to count, or one he is at the end of. */
export function timeLeft(item: Pick<Item, "words" | "type" | "video">, at: number, fresh = false): string | null {
  // At its end and not finished yet: nothing is left to say.
  if (!item.words || at >= 0.98) return null;
  const min = Math.max(1, Math.round((item.words * (1 - Math.min(1, Math.max(0, at)))) / (item.type === "youtube" || item.video ? 150 : 230)));
  const span = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return fresh ? span : `${span} left`;
}

/** Under a title in the iPhone's lists: how long is left of it (its whole length before he opens it) and who made it; a
 *  source he has finished says only who made it. */
export function rowLine(item: Pick<Item, "words" | "type" | "video" | "status" | "author">, at: number): string {
  const left = item.status === "done" ? null : timeLeft(item, at, at <= 0);
  return [left, item.author?.trim()].filter(Boolean).join(" · ");
}

/** The picture again, for the blur a cover shown whole stands on. */
const backdrop = (i: Item) => (i.thumbnail ? ({ "--pic": `url("${thumbSrc(i.thumbnail).replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")` } as CSSProperties) : undefined);

/** Back restores the source row or keyboard-opened skill tile that led away from Home (Finder). */
let focusOnBack: string | null = null;
let backHome = false;
/** Back (⌘[, the back arrow) is landing on Home. */
export const comingBackHome = () => void (backHome = true);

/** What a press on Home is not on, for it to be a click on empty space. */
const BLANK_NOT = ".home-read, .home-skill, button, a, input, [role=menu], [role=dialog]";

/** An empty library's first screen (D449): the mole large, the one line that says what comes in, and
 *  the button that adds it, so the first screen has something to press. The line is the caller's. */
export function EmptyStart({ onAdd, children }: { onAdd?: () => void; children: ReactNode }) {
  if (!PHONE)
    return (
      <Empty className="empty-start mx-auto my-10 max-w-md border border-dashed">
        <EmptyHeader>
          <EmptyMedia>
            <Mole size={96} bare />
          </EmptyMedia>
          <EmptyDescription className="empty-state m-0 p-0 text-sm text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">{children}</EmptyDescription>
        </EmptyHeader>
        {onAdd && (
          <EmptyContent>
            <Button className="pill-btn home-go h-9 px-4 font-sans text-sm font-medium" onClick={onAdd}>
              Add your first source
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  return (
    <div className="empty-start">
      <Mole size={PHONE ? 96 : 112} bare />
      <p className="empty-state">{children}</p>
      {onAdd && (
        <button className="pill-btn home-go" onClick={onAdd}>
          Add your first source
        </button>
      )}
    </div>
  );
}

export function Home({ onAdd, items, empty, skills, skillsLoading = false, recent, reload, blocked = false, onReview, onOpenSource: openSource, onOpenSkill: openSkill, onRefile, onCreateSkill, onSettings, sourceMenu, onRename, onCopy, skillMenu, onRetry, notify, manyMenu, onDragSkill, onDropOnSkill}: {
  items: Item[];
  /** The library has no sources yet (loaded, not loading): Home says how to add the first. */
  empty?: boolean;
  /** Opens Add: the empty library's button (D449). */
  onAdd?: () => void;
  skills: Skill[];
  skillsLoading?: boolean;
  recent: string[];
  /** Changes whenever Home should reload today's numbers (after a review). */
  reload: number;
  /** Review or a sheet is open over Home: its keys are theirs, even while focus is still on the page. */
  blocked?: boolean;
  /** `short`: the mole's two minutes after days away (D365). */
  onReview: (pick: string[] | null, short?: boolean) => void;
  onOpenSource: (id: string) => void;
  onOpenSkill: (id: string, sub?: Sub) => void;
  /** Files a source under other skills from its chips (the same picker as the source lists). */
  onRefile?: (item: Item, next: string[], before: string[], changed: Skill) => void;
  onCreateSkill?: (name: string) => Promise<Skill | undefined>;
  /** The Mac has shortcuts to Review settings. The phone keeps Settings on Today. */
  onSettings?: () => void;
  /** A source's and a skill's actions: the same right-click menus as in the source list and sidebar.
   *  Left out (the phone), a row has no menu at all: a long-press must not open an empty one. */
  sourceMenu?: (item: Item) => MenuAction[];
  /** Saves a source's title, typed in place on its row from Rename…. */
  onRename?: (item: Item, title: string) => Promise<boolean>;
  /** ⌘C on a focused Continue reading row: copies it as Markdown with its link, as the source lists do. */
  onCopy?: (item: Item) => void;
  skillMenu?: (skill: Skill) => MenuAction[];
  /** The picked rows' actions (⌘- or ⇧-click), as a source list's for its pick (F9). */
  manyMenu?: (items: Item[]) => MenuAction[];
  /** A row dragged from Home: the sidebar skill under the pointer, to light it, and the drop that files it (F10). */
  onDragSkill?: (skill: string | null) => void;
  onDropOnSkill?: (items: Item[], skill: string) => void;
  /** Try again also reloads what failed with today's numbers: the sources and the skills. */
  onRetry?: () => void;
  notify: Notify;
}) {
  const keys = useKeymap();
  const onOpenSource = (id: string) => ((focusOnBack = `.home-read[data-id="${CSS.escape(id)}"]`), openSource(id));
  const onOpenSkill = (id: string) => ((focusOnBack = typedLast() ? `.home-skill[data-id="${CSS.escape(id)}"]` : null), openSkill(id));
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
    (retry ? rereadLocal().then(load) : load()).then(
      (t) => {
        if (!read.lands()) return;
        rememberToday(t);
        setToday(t);
        setError(null);
        setTrying(false);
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
  /** Never start every skill unasked if any due skill still lacks its name. */
  const choices = pickerSkills(today, skills, skillsLoading);
  const canStart = !!today && today.due > 0 && knowsDue(today, choices);
  /** Start review asks what to review (D80) when there is a choice; with one skill due, it just starts. */
  const ask = useCallback(() => (today && dueSkills(today, choices).length > 1 ? setPicking(true) : onReview(null)), [today, choices, onReview]);

  // ↵ starts review (D58, D80) unless focus is on something that takes Enter itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held ↵ starts once: its repeats never reach a Review or picker opening under it.
      if (e.key !== "Enter" || e.repeat || blocked || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if ((e.target as HTMLElement).closest?.("button, a, input, textarea, [contenteditable='true'], [role='dialog']")) return;
      if (!canStart) return;
      e.preventDefault();
      ask();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canStart, ask, blocked]);

  // Arrows move between skill tiles and Continue reading (Raycast's grid): ←→ in order, ↑↓ to the
  // nearest one in the row above or below. Nothing is selected until an arrow is pressed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest?.("input, textarea, [contenteditable='true'], [role='dialog'], [role='menu']")) return;
      // A tile is placed by its box, and focused by its name: the one control in it Tab reaches (#193).
      const all = [...document.querySelectorAll<HTMLElement>(".home .home-skill, .home .home-read")];
      if (!all.length) return;
      const tile = t.closest<HTMLElement>(".home-skill, .home-read");
      if (e.shiftKey && tile?.classList.contains("home-read") && (e.key === "ArrowDown" || e.key === "ArrowUp")) return; // ⇧↑↓ grow the pick (below)
      if (!e.shiftKey) setPicked([]); // a plain arrow moves on alone, as in the lists
      const at = tile && t.classList.contains("home-open") ? all.indexOf(tile) : -1;
      if (at < 0 && t !== document.body) return;
      e.preventDefault();
      const go = (el: HTMLElement | undefined) => el?.querySelector<HTMLElement>(".home-open")?.focus();
      if (at < 0) return go(all[0]);
      const box = (el: HTMLElement) => el.getBoundingClientRect();
      const here = box(all[at]!);
      let next: HTMLElement | undefined;
      if (e.key === "ArrowRight") next = all[at + 1];
      else if (e.key === "ArrowLeft") next = all[at - 1];
      else {
        const down = e.key === "ArrowDown";
        const rows = all.filter((el) => (down ? box(el).top > here.bottom - 1 : box(el).bottom < here.top + 1));
        const rowTop = down ? Math.min(...rows.map((el) => box(el).top)) : Math.max(...rows.map((el) => box(el).top));
        const cx = here.left + here.width / 2;
        next = rows
          .filter((el) => Math.abs(box(el).top - rowTop) < 2)
          .sort((a, b) => Math.abs(box(a).left + box(a).width / 2 - cx) - Math.abs(box(b).left + box(b).width / 2 - cx))[0];
      }
      go(next);
      next?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Skills with sources or cards; empty ones stay in the sidebar only. */
  const shown = skills.filter((s) => !s.archived && (items.some((i) => i.skills.includes(s.id)) || today?.skills.some((x) => x.skill === s.id && (x.due || x.solid))));

  // An archived skill's sources wait off Home too (D173).
  const now = Date.now();
  const reading = continueReading(items, recent, now, PHONE ? "unfinished-first" : "recent").filter((i) => !archivedOnly(i.skills, skills)).slice(0, 5);
  const firstNew = PHONE ? reading.findIndex((i) => isNew(i, now)) : -1;

  // Continue reading rows pick as a source list's do (F9, Finder): ⌘-click adds or drops one, ⇧-click
  // picks the run from the last one clicked, Esc clears; a plain click opens and clears.
  const [picked, setPicked] = useState<string[]>([]);
  const pressedBlank = useRef(false);
  const anchor = useRef<string | null>(null);
  const pick = reading.filter((i) => picked.includes(i.id));
  const clickRow = (e: ReactMouseEvent, i: Item) => {
    e.stopPropagation();
    if (e.metaKey || e.shiftKey) {
      e.preventDefault();
      if (e.metaKey) setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]));
      else {
        // From the last row clicked, or this one when that has left the list.
        const ids = reading.map((r) => r.id);
        const b = ids.indexOf(i.id);
        const a = anchor.current && ids.includes(anchor.current) ? ids.indexOf(anchor.current) : b;
        setPicked(ids.slice(Math.min(a, b), Math.max(a, b) + 1));
      }
      if (e.metaKey || !anchor.current || !reading.some((r) => r.id === anchor.current)) anchor.current = i.id;
      // WebKit leaves a clicked button unfocused; ⇧↑↓ grow the pick from the focused row (F45, Finder).
      (e.currentTarget as HTMLElement).closest(".home-read")?.querySelector<HTMLElement>(".home-open")?.focus({ preventScroll: true });
      return;
    }
    setPicked([]);
    anchor.current = null;
    onOpenSource(i.id);
  };
  useEffect(() => {
    if (!picked.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || inTextField(e)) return;
      setPicked([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked.length]);
  // The rows a menu acts on: the pick, when the row is in it.
  // An action on the pick clears it, as in the lists.
  const actionsFor = (i: Item) =>
    manyMenu && pick.length > 1 && picked.includes(i.id) ? manyMenu(pick).map((a) => ({ ...a, run: () => (setPicked([]), a.run()) })) : sourceMenu ? withRename(sourceMenu(i), i) : [];
  // A row drags onto a sidebar skill to file it there, the whole pick when it is in one (F10, as in the lists).
  const sensors = useSensors(useSensor(RowSensor, { activationConstraint: { distance: 6 } }));
  const [drag, setDrag] = useState<{ items: Item[]; at: { x: number; y: number } } | null>(null);
  // A skill lit by a drag goes dark if Home leaves mid-drag (dnd-kit then fires neither end nor cancel).
  useEffect(() => () => onDragSkill?.(null), [onDragSkill]);
  const under = (e: DragMoveEvent) => {
    const start = e.activatorEvent as PointerEvent;
    const at = { x: start.clientX + e.delta.x, y: start.clientY + e.delta.y };
    return { at, skill: document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>("[data-drop-skill]")?.dataset.dropSkill || null };
  };

  // The source lists' keys on Continue reading (D232, D234): ⇧↑↓ grow the pick from where it started,
  // the first letters of a title select its tile or row (Finder), and Rename, Pin, Archive, Open original,
  // Reveal and Copy path act on the focused row, or on the pick it is in, as its menu does.
  const typed = useRef(typeSelect());
  const live = useRef({ reading, picked, actionsFor });
  live.current = { reading, picked, actionsFor };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.defaultPrevented || inTextField(e)) return;
      const t = e.target as HTMLElement;
      if (t.closest?.("[role='dialog'], [role='menu']")) return;
      const { reading, picked, actionsFor } = live.current;
      const rowEl = t.classList?.contains("home-open") ? t.closest<HTMLElement>(".home .home-read") : null;
      const row = reading.find((i) => i.id === rowEl?.dataset.id);
      const tiles = [...(root.current?.querySelectorAll<HTMLElement>(".home-skill, .home-read") ?? [])];
      const onTile = (!!rowEl || !!t.closest?.(".home .home-skill") || t === document.body) && tiles.length > 0;
      const from = tiles.findIndex((el) => el.contains(t) && t !== document.body);
      const jump = onTile ? typed.current(e, tiles.map((el) => el.querySelector(".home-open")?.textContent ?? ""), from) : null;
      if (row && e.shiftKey && !e.metaKey && !e.altKey && !e.ctrlKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const ids = reading.map((i) => i.id);
        const at = ids.indexOf(row.id);
        const to = ids[Math.max(0, Math.min(ids.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]!;
        if (!picked.length || !anchor.current || !ids.includes(anchor.current)) anchor.current = row.id;
        setPicked(pickRun(ids, anchor.current, to));
        root.current?.querySelector<HTMLElement>(`.home-read[data-id="${CSS.escape(to)}"] .home-open`)?.focus();
        return;
      }
      const key = (["rename", "pin", "archive", "original", "reveal", "path"] as const).find((k) => is(e, k));
      if (key) {
        const on = row ?? (picked.length > 1 ? reading.find((i) => picked.includes(i.id)) : undefined);
        const act = on && actionsFor(on).find((a) => a.id === key);
        if (!act) return;
        e.preventDefault();
        // Focus stays with the row, or goes to the next one when it leaves, as after the same pick from its menu.
        if (rowEl) keepFocusNear(rowEl);
        act.run();
        return;
      }
      if (jump !== null) {
        e.preventDefault();
        if (jump < 0) return;
        setPicked([]);
        tiles[jump]!.querySelector<HTMLElement>(".home-open")?.focus();
        tiles[jump]!.scrollIntoView({ block: "nearest" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);

  // ⌘C on the focused Continue reading row copies it, as on a list's selected row; never selected text or a field's.
  useEffect(() => {
    if (!onCopy) return;
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.defaultPrevented || !is(e, "copy") || inTextField(e) || getSelection()?.toString()) return;
      // A pick copies whole, as its menu's Copy N says.
      const all = pick.length > 1 && manyMenu?.(pick).find((a) => a.id === "copy");
      if (all) {
        e.preventDefault();
        return all.run();
      }
      // Only a row he can see is focused (its keyboard ring), never one focus was put on quietly after a click.
      const on = document.activeElement as HTMLElement | null;
      const id = on?.matches(":focus-visible") ? on.closest<HTMLElement>(".home .home-read")?.dataset.id : undefined;
      const item = id ? items.find((i) => i.id === id) : undefined;
      if (!item) return;
      e.preventDefault();
      onCopy(item);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, onCopy, blocked, pick, manyMenu]);

  // Back on Home he is where he was: scrolled there, and on the row or tile he opened, once it is drawn.
  const root = useRef<HTMLDivElement>(null);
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
    // Start review, else the first control (the review plan). When the one he was on went under him (the session just
    // cleared what was due), the first row he can move through with the arrows instead (F401).
    const el = row || root.current?.querySelector<HTMLElement>(".home-go") || (gone ? root.current?.querySelector<HTMLElement>(".home-open") : null) || root.current?.querySelector<HTMLElement>("button:not([disabled]), a[href]");
    if (el) {
      placingFocus.current = false;
      placed.current = el;
      focusQuietly(el);
    }
  });

  // Back places focus before the asynchronous plan arrives. Return it only if he hasn't moved since.
  const restorePlan = (el: HTMLButtonElement | null) => {
    if (!el || PHONE || blocked || !backTo.current || !el.matches(backTo.current) || document.activeElement !== placed.current) return;
    backTo.current = null;
    placed.current = el;
    focusQuietly(el);
  };

  // The phone already shows a status until the lists arrive. Today's numbers can take longer.
  const waitingForToday = !today && !error;
  const opening = useLate(waitingForToday, 300);
  const offerShort = today?.away && canStart;
  const elapsed = today ? minutesText(today.active_ms, today.counts ? today.goal_ms : 0) : "";
  const message = today && subline(today, empty);
  return (
    // A click on empty space drops the pick (Finder); not the end of a drag that began on a row.
    <div
      className={cn("home", mac("px-10 pt-10 font-sans text-foreground"))}
      ref={root}
      onPointerDown={(e) => (pressedBlank.current = !(e.target as Element).closest(BLANK_NOT))}
      onClick={(e) => picked.length && pressedBlank.current && !(e.target as Element).closest(BLANK_NOT) && setPicked([])}
    >
      <section className={cn("home-today", mac("max-w-3xl rounded-xl border border-solid border-border bg-card p-6 text-card-foreground shadow-sm"))} aria-label="Today">
        {waitingForToday && opening && !(PHONE && skillsLoading) && <Working stage="read" label={PHONE ? "Opening Today…" : "Opening Home…"} />}
        {error && (
          <div role="alert">
            <p className={cn("err", mac("text-sm text-destructive"))}>{error}</p>
            {/* The first screen: once he fixes what it names (the `ore` command, Bun), it comes back without a relaunch. */}
            {PHONE ? (
              <button className="pill-btn" disabled={trying} aria-busy={trying} aria-label={trying ? "Trying again…" : undefined} onClick={() => (setTrying(true), refresh(true), onRetry?.())}>
                {trying ? <Working stage="read" label="Trying again…" /> : "Try again"}
              </button>
            ) : (
              <Button variant="outline" className="pill-btn font-sans" disabled={trying} aria-busy={trying} aria-label={trying ? "Trying again…" : undefined} onClick={() => (setTrying(true), refresh(true), onRetry?.())}>
                {trying ? <Working stage="read" label="Trying again…" /> : "Try again"}
              </Button>
            )}
          </div>
        )}
        {today && (
          <div className={cn("home-goal", mac("flex flex-wrap items-center justify-between gap-x-8 gap-y-5"))}>
            <div className={cn("home-goal-text", mac("flex flex-[1_1_320px] flex-wrap items-center gap-x-6 gap-y-3"))}>
              <div className={cn("home-progress", mac("flex items-center gap-4 font-sans"))} style={{ "--digits": elapsed.length } as CSSProperties}>
                {PHONE ? (
                  <Ring value={today.goal_ms ? today.active_ms / today.goal_ms : 0} met={today.met} size={72} label={null} />
                ) : (
                  <GoalRing value={today.goal_ms ? today.active_ms / today.goal_ms : 0} met={today.met} />
                )}
                <h1 className={mac("m-0 font-sans")} aria-label={`${elapsed === "<1" ? "Less than 1" : elapsed} of ${today.goal_minutes} minutes today`}>
                  <span aria-hidden="true" className={mac("flex items-baseline gap-2")}>
                    <span className={mac("text-4xl font-semibold tracking-tight tabular-nums [&_.roll]:w-auto")}><Roll id="goal" value={elapsed} /></span>{" "}
                    <span className={cn("goal-of", mac("font-sans text-sm font-normal text-muted-foreground"))}>of {today.goal_minutes} min today</span>
                  </span>
                </h1>
              </div>
              {/* The due count stays in the hint (D65.4). No dead button when there's nothing due. */}
              {canStart && (
                <Hint text={`Start review · ${today.due} due, about ${Math.max(1, minutes(today.estimate_ms))} min in all`} keys="review">
                  {PHONE ? (
                    <button className="pill-btn home-go" onClick={ask}>
                      Start review
                    </button>
                  ) : (
                    <Button size="lg" className="pill-btn home-go h-10 px-6 font-sans text-sm font-medium" onClick={ask}>
                      Start review
                    </Button>
                  )}
                </Hint>
              )}
              {offerShort && (
                <Hint text="A short review: it ends by itself after about two minutes">
                  {PHONE ? (
                    <button className="home-short" onClick={() => onReview(null, true)}>
                      2 minutes
                    </button>
                  ) : (
                    <Button variant="outline" size="lg" className="home-short h-10 font-sans text-sm" onClick={() => onReview(null, true)}>
                      2 minutes
                    </Button>
                  )}
                </Hint>
              )}
              {message === READ_NEW && !error && !skillsLoading && skills.length > 0 && !(PHONE && blocked)
                ? <HomeTry skills={skills} reload={reload} open={openSkill} notify={notify} restore={restorePlan} />
                : message && <p className={mac("m-0 basis-full text-sm text-muted-foreground")}>{message}</p>}
              {/* On returning after two or more days away (D365), until the first rating. */}
              {offerShort && (
                <p className={cn("home-away", mac("m-0 flex basis-full items-center gap-2 text-sm text-foreground"))}>
                  <Mole bare size={22} /> Two minutes is plenty today.
                </p>
              )}
            </div>
            <div className={cn("home-routine", mac("w-auto gap-x-3 gap-y-2"))}>
              {onSettings && (
                <Hint text={today.plan ? "Change your plan" : "Pick when you review each day"}>
                  <button className={cn(`home-plan${today.plan ? "" : " empty"}`, mac("font-sans text-sm text-muted-foreground transition-colors hover:text-foreground"))} onClick={onSettings}>
                    {today.plan ? `After ${today.plan}, I review.` : "Plan when you review"}
                  </button>
                </Hint>
              )}
              <Week week={today.week} goal={today.goal_ms} />
              {/* It opens Review settings, not where ⌘, opens, so it shows no shortcut. */}
              {onSettings && (
                <Hint text="Review settings">
                  {PHONE ? (
                    <button className="home-gear" aria-label="Review settings" onClick={onSettings}>
                      <GearSix size={16} aria-hidden="true" />
                    </button>
                  ) : (
                    <Button variant="ghost" size="icon-sm" className="home-gear text-muted-foreground" aria-label="Review settings" onClick={onSettings}>
                      <Settings aria-hidden="true" />
                    </Button>
                  )}
                </Hint>
              )}
            </div>
            <Unreadable list={today.unreadable} />
          </div>
        )}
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
      </section>

      {/* An empty library: the one thing to do next, as the empty source list says it. */}
      {empty && today && (
        <EmptyStart onAdd={onAdd}>
          {PHONE ? "Nothing to read yet. Add a link, any text, a file or a photo with +." : <>Nothing to read yet. Paste a link, a file or any text with <b>{label(keys.add)}</b>, or drop files here.</>}
        </EmptyStart>
      )}

      {/* Under Today, one column in the middle of the window (D445): what to read, then the skills. */}
      <div className={cn("home-cols", mac("mt-10 max-w-3xl"))}>
      {/* Once Today is drawn (or has failed), as the skill tiles: drawn before, the rows jumped down under his
          pointer as Today came in, and a click aimed at one landed beside it. */}
      {reading.length > 0 && (today || error) && (
        <section className={cn("home-cont", mac("rounded-none bg-transparent p-0 shadow-none"))} aria-label={PHONE ? "Reading" : "Continue reading"}>
          {firstNew !== 0 && <h2 className={cn("home-h", mac(HEAD))}>Continue reading</h2>}
          <DndContext
            sensors={sensors}
            accessibility={{ container: document.body }}
            onDragStart={(e) => {
              const i = reading.find((r) => r.id === e.active.id);
              const p = e.activatorEvent as PointerEvent;
              if (i) setDrag({ items: pick.length > 1 && picked.includes(i.id) ? pick : [i], at: { x: p.clientX, y: p.clientY } });
            }}
            onDragMove={(e) => {
              const u = under(e);
              setDrag((d) => d && { ...d, at: u.at });
              onDragSkill?.(u.skill);
            }}
            onDragEnd={(e) => {
              const { skill } = under(e);
              if (drag && skill) (onDropOnSkill?.(drag.items, skill), setPicked([]));
              setDrag(null);
              onDragSkill?.(null);
            }}
            onDragCancel={() => (setDrag(null), onDragSkill?.(null))}
          >
          <div className={cn("home-reading", mac("flex flex-col gap-1"))}>
            {reading.map((i, index) => {
              const at = Number(load(`ore.pos.${i.id}`) ?? 0) || 0;
              const fresh = isNew(i, now);
              const left = timeLeft(i, at, fresh);
              const thumb = <Thumb item={i} iconSize={16} format={PHONE ? kindOf(i) : undefined} />;
              return (
                <Fragment key={i.id}>
                {index === firstNew && <h2 className={cn("home-h", mac(HEAD))}>New to read</h2>}
                {/* The title is the row's one control (a button inside a button reads as one to a screen reader);
                    the skill chips and ⋯ sit beside it. A click anywhere else on the row still opens it. */}
                <WithMenu actions={sourceMenu ? () => actionsFor(i) : []} hold>
                {macItem(
                <HomeRow id={i.id} drags={!!onDropOnSkill && renaming !== i.id} className={`home-read${picked.includes(i.id) ? " sel" : ""}`} aria-selected={picked.length ? picked.includes(i.id) : undefined} onClick={(e) => !(e.target as Element).closest("button, a, input, .chips, .more") && clickRow(e, i)}>
                  {/* One wide box for every picture, so the pictures and the titles line up (D341); a cover
                      shown whole in it stands on a blurred copy of itself. How far he is, as a line on the
                      picture's foot (D327); the hint says it in words. */}
                  {fresh ? (
                    <span className={cn("thumb-at", mac(PIC))} style={backdrop(i)}>{thumb}</span>
                  ) : (
                    <Hint text={`${Math.round(at * 100)}% read`}>
                      <span className={cn("thumb-at", mac(PIC))} style={backdrop(i)}>{thumb}<ThumbLine share={at} /></span>
                    </Hint>
                  )}
                  <span className={cn("home-text", mac("flex min-w-0 flex-1 flex-col gap-1"))}>
                  {renaming === i.id ? (
                    // Focus goes back to the row once it closes, as after any pick from its menu (keepFocusNear).
                    <TitleField value={i.title} onSave={(t) => onRename!(i, t)} onClose={() => {
                      // Focus goes back to the row the field stood in, not to the page (Finder, the lists).
                      flushSync(() => setRenaming(null));
                      root.current?.querySelector<HTMLElement>(`.home-read[data-id="${CSS.escape(i.id)}"] .home-open`)?.focus({ preventScroll: true });
                    }} />
                  ) : (
                    <button className={cn("title home-open", mac("truncate p-0 text-left font-sans text-sm font-medium text-foreground"))} onClick={(e) => clickRow(e, i)}><span>{i.title}</span></button>
                  )}
                  {/* Under the title, what he picks a source by (Readwise Reader's row): how long is left of it,
                      where it is from and who made it, then its skills. What doesn't fit drops whole, from the end. */}
                  <span className={cn("home-meta", mac("flex min-w-0 items-center text-xs text-muted-foreground [&>.home-new+span]:before:content-none"))}>
                    {!PHONE && fresh && <Badge variant="secondary" className="home-new mr-1 px-1.5 py-0 text-[11px] before:hidden">New</Badge>}
                    {left && <span className="home-left">{left}</span>}
                    {i.course ? <span className="course-of">{i.course.title}</span> : siteOf(i.url) && <span className="home-site">{siteOf(i.url)}</span>}
                    {i.author?.trim() && <span className="home-by">{i.author.trim()}</span>}
                    {onRefile && onCreateSkill && (
                      <SkillPicker skills={skills} value={i.skills} title={i.title} onChange={(next, before, k) => onRefile(i, next, before, k)} onCreate={onCreateSkill}>
                        {i.skills.length > 0 && <SkillChips ids={i.skills} skills={skills} />}
                      </SkillPicker>
                    )}
                  </span>
                  </span>
                  {/* The ⋯ shows on hover, as on every other row (Linear). */}
                  {sourceMenu && <MoreButton label="Source actions" actions={() => actionsFor(i)} hoverOnly />}
                </HomeRow>, ROW)}
                </WithMenu>
                </Fragment>
              );
            })}
          </div>
          {drag && (
            // Follows the pointer, beside it, so the skill under it stays visible (as the lists' ghost does).
            <div className="row-ghost" style={{ left: drag.at.x + 14, top: drag.at.y + 10 }}>
              {drag.items.length > 1 ? `${drag.items.length} sources` : drag.items[0]!.title}
            </div>
          )}
          </DndContext>
        </section>
      )}

      {shown.length > 0 && today && (
        <section className={cn("home-skill-col", mac("mt-10 gap-x-6"))} aria-label="Skills">
          {skillGroups(shown).map((g) => (
            <div key={g.collection} className={mac("mb-6")}>
              <h2 className={cn("home-h", mac(HEAD))}>{g.name}</h2>
              <div className={cn("home-skills", mac("flex flex-col gap-2"))}>
                {g.skills.map((s) => (
                  <WithMenu key={s.id} actions={skillMenu ? () => skillMenu(s) : []} hold>
                    <SkillTile skill={s} strength={today.skills.find((x) => x.skill === s.id)} onOpen={() => onOpenSkill(s.id)} onStart={() => onReview([s.id])} more={skillMenu && <MoreButton label="Skill actions" actions={() => skillMenu(s)} hoverOnly />} />
                  </WithMenu>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      </div>
      {/* The pick's bar, as All sources has (D283): a pick seen only through its rows' menus wasn't one he could act on. */}
      {!PHONE && manyMenu && pick.length > 1 && (
        <PickBar n={pick.length} actions={manyMenu(pick).map((a) => ({ ...a, run: () => (setPicked([]), a.run()) }))} onClear={() => setPicked([])} />
      )}
    </div>
  );
}

/** One skill's strength (D62, D63): its level, which never drops, and the way to the next one. */
// The rest (ref and handlers) comes from the right-click menu's trigger.
// The name is the tile's one control, its ⋯ beside it (as the reading rows); a click anywhere else on the tile opens it too.
function SkillTile({ skill: s, strength: k, onOpen, onStart, more, ...trigger }: { skill: Skill; strength?: Today["skills"][number]; onOpen: () => void; onStart: () => void; more?: ReactNode } & ComponentProps<"div">) {
  const lv = k?.level ?? 0;
  const p = levelProgress({ solid: k?.solid ?? 0, level: lv, next_level_at: k?.next_level_at ?? 5 });
  // Its next due questions fan out under the tile while he hovers or focuses it (D154), read once per visit.
  const [fan, setFan] = useState<DueEntry[]>([]);
  const requested = useRef(false);
  const [showFan, setShowFan] = useState(false);
  const due = k?.due ?? 0;
  const inner = (
    <>
      <span className={cn("home-skill-top", mac("min-w-0 flex-1 gap-3"))}>
        <span className={cn(`mark${hasIcon(s.icon) && s.color ? " tile" : ""}`, mac("size-8 rounded-md bg-muted/60"))} data-color={s.color} aria-hidden="true">
          <SkillIcon icon={s.icon} color={s.color} dot />
        </span>
        <button className={cn("home-skill-name home-open", mac("p-0 font-sans text-sm font-medium text-foreground"))} onClick={onOpen}>{s.name}</button>
        {more}
      </span>
      <Hint text={k ? gemHint(k, p.line) : p.line}>
        <span className={cn("home-level", mac("rounded-md text-sm [&_.home-solid]:font-sans [&_.home-solid]:text-sm [&_.home-solid]:font-semibold [&_.home-solid]:tabular-nums [&_.home-lv]:font-sans [&_.home-lv]:text-xs [&_.home-lv]:font-medium [&_.home-lv]:text-muted-foreground"))} role="img" aria-label={k ? gemHint(k, p.line) : p.line} tabIndex={0}>
          {k ? (
            <>
              <GemRing k={k} size={26} />
              <span className="home-solid"><Roll id={`solid:${s.id}`} value={k.solid} /></span>
              <NearGoal k={k} size={14} due />
            </>
          ) : (
            <>
              <span className="home-lv">Lv {lv}</span>
              {PHONE ? <DotBar className="home-meter" share={0} n={10} /> : <Progress value={0} className="home-meter h-1.5 w-16" aria-hidden="true" />}
            </>
          )}
        </span>
      </Hint>
    </>
  );
  const tileProps = { ...trigger, "data-id": s.id, "data-color": s.color, onClick: (e: ReactMouseEvent) => !(e.target as Element).closest("button, a, input") && onOpen() };
  const tile = PHONE ? (
    <div {...tileProps} className="home-skill">{inner}</div>
  ) : (
    <UiItem {...tileProps} variant="outline" size="sm" className="home-skill m-0 h-auto cursor-default gap-3 bg-card px-3 py-2.5 shadow-none hover:bg-accent/50 has-[.home-open:focus-visible]:border-ring has-[.home-open:focus-visible]:ring-[3px] has-[.home-open:focus-visible]:ring-ring/50 [&_.more]:rounded-md [&_.more]:text-muted-foreground [&_.more:hover]:bg-accent">{inner}</UiItem>
  );
  if (!due || PHONE) return tile;
  function preview(open: boolean) {
    // F2149. The hover delay can end after a menu opens. A preview on top would take Escape.
    if (open && document.querySelector('[role="menu"][data-state="open"]')) return;
    setShowFan(open);
    // Focus and pointer entry can both finish their delays before the first read answers.
    if (!open || requested.current) return;
    requested.current = true;
    void ore<DueEntry[]>("due", opt("skill", s.id), opt("limit", "3")).then(setFan, () => setFan([]));
  }
  return (
    <HoverCard.Root open={showFan} onOpenChange={preview} openDelay={300} closeDelay={150}>
      <HoverCard.Trigger asChild>{tile}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content className={cn("skill-fan", "z-50 flex w-(--radix-hover-card-trigger-width) min-w-52 flex-col gap-1 rounded-md border bg-popover p-1 text-popover-foreground shadow-md [&_.skill-fan-q]:rounded-sm [&_.skill-fan-q]:px-2 [&_.skill-fan-q]:py-1.5 [&_.skill-fan-q]:text-left [&_.skill-fan-q]:text-sm [&_.skill-fan-q:hover]:bg-accent empty:hidden")} data-slot="hover-card-content" side="bottom" align="start" sideOffset={6} collisionPadding={8} aria-label={`Next due in ${s.name}`}>
          {fan.map((c, i) => (
            <button key={c.id} className="skill-fan-q" style={{ "--i": i } as CSSProperties} onClick={onStart}>
              <ExerciseText text={c.question} inline />
            </button>
          ))}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

const READ_NEW = "All caught up. Read something new.";

/** One route back to the most recently touched active plan. Unlike the Review check-in, this
 *  includes today. Read only in the generic status slot, including when the iPhone uncovers
 *  Today after the Reader or Forge closes, so late saves wake this newly mounted view. */
function HomeTry({ skills, reload, open, notify, restore }: {
  skills: Skill[];
  reload: number;
  open: (skill: string, sub: Sub) => void;
  notify: Notify;
  restore: Ref<HTMLButtonElement>;
}) {
  const changes = useLibraryChanges();
  const [tries, setTries] = useState<Try[]>([]);
  useEffect(() => {
    let live = true;
    ore<Try[]>("tries", "--now").then(
      (all) => live && setTries(Array.isArray(all) ? [...all].sort((a, b) => b.ts.localeCompare(a.ts)) : []),
      () => live && setTries([]),
    );
    return () => { live = false; };
  }, [changes, reload]);
  const plan = tries.find((t) => t.active && t.status === "open" && skills.some((s) => s.id === t.activeSkill && !s.archived));
  const skill = plan && skills.find((s) => s.id === plan.activeSkill);
  const key = plan ? `ore.home-hide.${plan.id}` : "";
  const hidden = useSyncExternalStore(watchHidden, () => !!key && load(key) === "1");
  if (!plan || !skill) return <p className="home-try">{READ_NEW}</p>;
  const openPlan = () => {
    focusOnBack = `.home-try[data-try="${CSS.escape(plan.id)}"] .home-try-open`;
    open(skill.id, `try:${plan.id}`);
  };
  const toggle = () => void change(notify, {
    key,
    kind: "quiet",
    message: hidden ? "Plan shown" : "Plan hidden",
    write: async (on) => {
      if (on !== hidden) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
      hiddenListeners.forEach((f) => f());
    },
  });
  return (
    <div className="home-try" data-try={plan.id}>
      {hidden ? <p>{READ_NEW}</p> : (
        <button ref={restore} className="home-try-open" onClick={openPlan}>
          <span>Trying now · {skill.name} · Forge</span>
          <span>{tryLabel(plan)}</span>
        </button>
      )}
      <button className="home-try-toggle" onClick={toggle}>{hidden ? "Show plan" : "Hide"}</button>
    </div>
  );
}

// An Undo may come from a previous visit to Home. Keep only the id on this device, never the text.
const hiddenListeners = new Set<() => void>();
function watchHidden(f: () => void) {
  hiddenListeners.add(f);
  return () => void hiddenListeners.delete(f);
}

/** `empty`: nothing to read, so the empty library's line below says what to do, not "Read something new". */
function subline(t: Today, empty?: boolean): string {
  if (!t.counts) return t.due ? "Today is off. Exercises are ready if you feel like it." : "Today is off.";
  // Caught up short of the goal still counts (D60); say why, or a full ring beside "<1 of 10" reads as a bug.
  if (t.met && t.active_ms < t.goal_ms) return t.new_waiting ? `All caught up, so today counts. ${waiting(t)}` : "All caught up, so today counts.";
  if (t.met) return t.caught_up ? (t.new_waiting ? `Goal met. ${waiting(t)}` : "Goal met and all caught up.") : "Goal met. The rest is extra.";
  if (t.due) return "";
  return t.new_waiting ? `All caught up. ${waiting(t)}` : empty ? "" : READ_NEW;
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
      <button className="home-plan home-unreadable" onClick={() => void revealItemInDir(`${list[0]!.dir}/doc.md`)}>
        {text}
      </button>
    </Hint>
  );
}

function Week({ week, goal }: { week: Today["week"]; goal: number }) {
  const now = localDay(new Date());
  const short = week.filter((d) => d.status === "short").length;
  return (
    <div className={cn("home-week", mac("flex gap-3 before:hidden"))} role="img" aria-label={`${week.filter((d) => d.status === "met").length} of ${count(week.filter((d) => d.status !== "off").length, "day")} met this week${short ? `, ${short} part done` : ""}`}>
      {week.map((d, i) => (
        <Hint key={d.date} text={`${new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })} · ${d.status === "off" ? "off" : d.status === "short" && d.active_ms === 0 ? "reviewed" : `${minutesText(d.active_ms, goal)} min`}`}>
          <span className={cn(`home-day ${d.status}${d.date === now ? " today" : ""}${d.date > now ? " later" : ""}`, mac("w-auto gap-1.5 font-sans text-[11px] font-medium text-muted-foreground [&.today]:text-foreground"))}>
            <i className={mac("size-2.5 rounded-full bg-muted shadow-none [.later>&]:opacity-40 [.met>&]:bg-chart-1 [.off>&]:bg-transparent [.off>&]:ring-1 [.off>&]:ring-border [.short>&]:bg-chart-1/50 [.short>&]:bg-none [.today>&]:ring-2 [.today>&]:ring-ring [.today>&]:ring-offset-2 [.today>&]:ring-offset-card")} />
            {DAYS[i]}
          </span>
        </Hint>
      ))}
    </div>
  );
}

/** A Continue reading row that drags onto a sidebar skill (F10); a click still opens it, as the drag starts
 *  only after the pointer moves 6px. The menu's trigger passes its ref and pointer-down too; both run. */
function HomeRow({ id, drags, children, ref, ...props }: { id: string; drags: boolean; children: ReactNode; ref?: Ref<HTMLDivElement> } & Omit<HTMLAttributes<HTMLDivElement>, "id">) {
  const { setNodeRef, listeners } = useDraggable({ id, disabled: !drags });
  const setRef = (el: HTMLDivElement | null) => {
    setNodeRef(el);
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };
  return (
    <div
      ref={setRef}
      data-id={id}
      {...props}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        listeners?.onPointerDown?.(e);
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
