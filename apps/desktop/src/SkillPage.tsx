import { Archive, ArrowLeft, BookOpen, CaretRight, Check, ListBullets, Pickaxe, Plus, Question as QuestionIcon, SidebarRight, Target, X } from "./icons";
import { createPortal } from "react-dom";
import { PhoneSheet } from "./phone/PhoneSheet";
import { ranked } from "./match";
import { kindLabel } from "./filters";
import { HeadSearch } from "./HeadSearch";
import { ImportanceIcon, levelOf } from "./importance";
import { PixelBook, PixelQuestion, PixelTry } from "./PixelIcon";
import { HeadTab, HeadTabs, type TabPanel, toOpenTab, useTabPanel } from "./HeadTabs";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { Grow } from "./Grow";
import type { LinkTarget, NoteEditorHandle } from "./editor/NoteEditor";
import * as Popover from "@radix-ui/react-popover";
import * as Tabs from "@radix-ui/react-tabs";
import { focusFilter, hasIcon, IconPicker, SkillIcon } from "./IconPicker";
import { is, isNotes, label, useKeymap, keepKeysIn } from "./keys";
import { clickBelow, LinkedFrom, NoteBody, useNotes } from "./Notes";
import { FindBar, onceFound } from "./Find";
import { escTaken, Hint } from "./Hint";
import { useLate, Working } from "./Working";
import { askFirst, MoreButton, WithMenu, type MenuAction } from "./Menu";
import { DotRing } from "./Ring";
import { Gem, GEM_WORD, gemCount, gemHint, GemRing, growingGems, levelRing, levelWords, NearGoal, type GemKind } from "./Gem";
import { change, valueChange } from "./change";
import { addedAgain, importHistory } from "./import-actions";
import { depthText, levelProgress, ore, opt, PHONE, type AddedSource, type Item, type PartRecall as Recalled, type Question, type Research, type Skill, type SkillStats } from "./ore";
import { AnswerBox, AskQuestion, announce, questionText, typedQuestion, useQuestionEdits, useQuestions } from "./Questions";
import { SkillChip, SkillName } from "./Skills";
import { Roll } from "./Roll";
import { keepFocusNear } from "./focus-near";
import { count, errorText, focusQuietly, kept, load, save, usable, useFocusBack, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";
import { Trap } from "./Trap";
import { Did, Forge, Tools, TryingNow, TryPage, tryLabel, useTries, type Sub } from "./Forge";
import { afterStep, MINUTES, pickPart, planTen, type Ten, type TenStep } from "./ten-minutes";
import { askable, markAsked, useAskable } from "./try-asked";
import { passageText } from "./text";
import { ExerciseText } from "./ExerciseText";
import { askDig, digLeft, DigPopup, useDigAsked } from "./Dig";
import { dropHeld, newRun, PartRecall, RecallRecap, useHeld, type RecallRun } from "./PartRecall";
import { noteParts, type NotePart } from "../../../packages/core/src/note-parts";
import { store } from "./store";

type Props = {
  skill: Skill;
  /** The list's title: which sources it shows (To read, Done, Archived). */
  view: ReactNode;
  /** The Mac's page tabs beside Note (D437): which list of sources shows, whether Archived has any, how to change it, and the rows' details menu. */
  sources?: { status: string; archived: boolean; go: (s: never, focusList?: boolean) => void; details: ReactNode };
  /** The sources' search (D203): what is typed narrows the list below; `keys` moves from the field into the rows. */
  search: { value: string; set: (v: string) => void; keys: (e: ReactKeyboardEvent<HTMLInputElement>) => void; inputRef?: RefObject<HTMLInputElement | null> };
  targets: LinkTarget[];
  blocked: boolean;
  onOpen: (t: Omit<LinkTarget, "title">) => void;
  /** Hints on source rows come from the questions currently on this page. */
  onMatches?: (matches: Map<string, string[]>) => void;
  /** Opens a question's source at its passage. */
  onQuestion: (q: Pick<Question, "item" | "id">) => void;
  /** Review this source: only its exercises. */
  onReview: (item: string) => void;
  /** Opens a source that answers, or may answer, a question (D75). */
  onOpenSource: (id: string) => void;
  /** Opens a source at a passage (`q:start:end` and its words, as a citation does). */
  onOpenAt?: (id: string, at: string) => void;
  /** After a source was added from a question's research, or a question was added. */
  onAdded: () => void;
  /** Opens the add-source panel, filing into this skill. */
  onAddSource: () => void;
  /** After editing the skill. A rename includes the saved name so the sidebar can show it immediately. */
  onSkillChanged: (renamed?: Skill) => void;
  /** Its importance levels to pick (D173), and Bring back once it is archived. */
  importance: MenuAction[];
  onBringBack: () => void;
  notify: Notify;
  /** A ⌘K match in the skill note: the note opens scrolled to these words, the find bar on them; `onFound` once it has. */
  findInNote?: string;
  onFound: () => void;
  /** The skill's sources, in the view the title names. */
  children: ReactNode;
  /** The Mac's side column (D440): the sources to read, in the list's order (its first few are Read next), and how many are finished and archived. */
  shelf?: { toread: Item[]; finished: number; archived: number; confirmed?: boolean; notice?: ReactNode };
  /** Review only this skill's exercises (the strength popover). */
  onReviewSkill?: () => void;
  /** Where the page is (D322): itself, its Forge, or one try's page. */
  sub: Sub;
  onSub: (s: Sub) => void;
  /** The iPhone (D438): the note is the page, under the title and his try; Sources,
   *  Questions and the note's parts open as sheets from a floating toolbar and the bar's Contents. `bar` is
   *  the slot in the screen's top bar where Contents goes; `covered`, another screen or sheet is over the page
   *  (a source opened from Sources, Add): its sheet goes while it is, and is back with Back. */
  phone?: { bar: HTMLElement | null; covered?: boolean };
};


/** A skill's page (D46). On the Mac the note is the page (D437): one tab row, Note beside the
 *  lists of sources, over a single scroll; his try, his questions (D47) and the note's outline sit in a quiet side
 *  column he can hide. The iPhone keeps its one column, the note behind its own row. */
export function SkillPage({ skill, view, sources, search, targets, blocked, onOpen, onQuestion, onMatches, onReview, onOpenSource, onOpenAt, onAdded, onAddSource, onSkillChanged, importance, onBringBack, notify, findInNote, onFound, children, shelf, onReviewSkill, phone, sub, onSub }: Props) {
  const tries = useTries(skill.id, notify, typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : undefined);
  const ref = useMemo(() => ({ skill: skill.id }), [skill.id]);
  const notes = useNotes(ref, notify);
  // The note column keeps where it was scrolled, like the reader (back from a source, or a relaunch).
  const noteCol = useRef<HTMLDivElement>(null);
  const noteScroll = `ore.skillnote.scroll.${skill.id}`;
  const loaded = notes.text !== null;
  // The Mac's page (D440): the note, or in its place the whole list of sources, opened from the side column's Read next.
  // A skill always opens on its note.
  const [tab, setTabState] = useState<"read" | "note">("note");
  const setTab = (t: "read" | "note") => {
    // Measured now, while the old tab is still there: a scroll the page has not heard of yet (a jump just made, a slow
    // machine) must still hold the column tall, or the short list lets the page fall to its top (F2177).
    fitRail();
    setTabState(t);
  };
  /** True while the saved place is being put back: those scrolls aren't his. */
  const restoring = useRef(false);
  useEffect(() => {
    // On the iPhone the page is the note, and the screen scrolls it (D438).
    const el = phone ? pageRef.current?.closest<HTMLElement>(".phone-page") : pageRef.current;
    const want = Number(load(noteScroll) ?? 0);
    // A ⌘K match decides where the note is instead.
    if (!loaded || !el || !(want > 0) || findInNote || (!phone && tab !== "note")) return;
    return holdScroll(el, want, restoring, phone ? "touchstart" : "wheel");
  }, [loaded, noteScroll]);
  const editor = useRef<NoteEditorHandle>(null);
  // The closed-book popup: the D41 warm-up, or the Dig at his goal (D325).
  const [recalling, setRecalling] = useState<"warm" | "goal" | null>(null);
  /** The part of the note he is writing from memory (D440), by its place among the parts. */
  const [partAt, setPartAt] = useHeld<number | null>(`${skill.id} part`, null);
  /** One run of recalls, part after part, and whether its recap shows. */
  const [run, setRun] = useHeld<RecallRun>(`${skill.id} run`, newRun);
  const [recap, setRecap] = useHeld(`${skill.id} recap`, false);
  /** Ten minutes on this skill, while it runs (D442), and whether its recall is at Read what you missed. */
  const [ten, setTen] = useHeld<Ten | null>(`${skill.id} ten`, null);
  const [reading, setReading] = useState(false);
  /** Bumped when the strip goes back to Recall: the recall starts again from its field, not where it was. */
  const [round, setRound] = useState(0);
  // The iPhone's sheets: one open at a time, at its medium height first.
  const [sheet, setSheet] = useState<"sources" | "questions" | "contents" | null>(null);
  const [large, setLarge] = useState(false);
  // WebKit doesn't focus a tapped button. Remember the actual one, even through a visit to a source
  // that hides the sheet, and return after the sheet and its focus trap have left the page (F2291).
  const sheetButton = useRef<HTMLButtonElement>(null);
  const openSheet = (s: NonNullable<typeof sheet>, button: HTMLButtonElement) => {
    sheetButton.current = button;
    setLarge(false);
    setSheet(s);
  };
  useLayoutEffect(() => {
    if (sheet) return;
    const button = sheetButton.current;
    sheetButton.current = null;
    if (usable(button) && document.activeElement === document.body) focusQuietly(button);
  }, [sheet]);
  /** The sheet on screen: none while a screen it led to is over the page; back with Back, as he left it. */
  const onTop = phone?.covered ? null : sheet;
  // A session that ended by offering this skill's dig opens it here.
  const digAsked = useDigAsked();
  useEffect(() => {
    if (!digAsked) return;
    askDig(null);
    if (digAsked === skill.id && skill.goal) setRecalling("goal");
  }, [digAsked, skill.id, skill.goal]);
  // The warm-up stays while he writes his first lines (it would vanish at the first keystroke, as if
  // typing had closed something); it goes once a recall is saved, or on the next visit.
  const [warmUp, setWarmUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (warmUp === null && notes.text !== null) setWarmUp(notes.text === "");
  }, [warmUp, notes.text]);
  const append = useCallback(
    async (t: string, heading: string) => {
      const ok = await notes.append(t, heading);
      if (ok) setWarmUp(false);
      return ok;
    },
    [notes],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || recalling || partAt !== null || recap || ten) return;
      if (isNotes(e)) {
        e.preventDefault();
        editor.current?.focus();
      } else if (is(e, "filter")) {
        // Find on the page, as in a source (D81): the note, the sources and the questions.
        e.preventDefault();
        setFind((f) => ({ ...f, open: true, focus: f.focus + 1, note: false }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const [searching, setSearching] = useState(false);
  const stats = useStats(skill.id);
  const pageRef = useRef<HTMLDivElement>(null);
  // A Forge or try he reopens the app on takes the keys. The same wrapper
  // stays mounted when another device removes the plan under the caret.
  const subRef = useRef<HTMLDivElement>(null);
  const onSubPage = !!sub && (sub === "forge" || !!tries.ts);
  useEffect(() => {
    if (onSubPage && document.activeElement === document.body) subRef.current?.focus({ preventScroll: true });
  }, [onSubPage, tries.open?.id]);
  /** `note`: opened by ⌘K on a match in the skill note, so it searches only there. */
  const [find, setFind] = useState({ open: false, query: "", focus: 0, note: false });
  useEffect(() => {
    if (!loaded || !findInNote) return;
    // The match is in the note, whichever tab this skill was left on.
    if (tab !== "note") return void setTab("note");
    const query = findInNote;
    return onceFound(() => noteCol.current?.querySelector<HTMLElement>(".skill-note"), query, () => {
      setFind((f) => ({ open: true, query, focus: f.focus + 1, note: true }));
      onFound();
    });
  }, [loaded, findInNote, tab]);
  const trying = (
    <TryingNow
      tries={tries}
      onSub={onSub}
      head={(action, actions, body) => (
        <Fold id="tries" title="Trying now" icon={PixelTry} tone="apply" action={action} actions={actions}>
          {body}
        </Fold>
      )}
    />
  );
  const questions = <Questions skill={skill} onMatches={onMatches} onQuestion={onQuestion} onOpenSource={onOpenSource} onAdded={onAdded} notify={notify} />;
  // Back on the note, it is where he left it.
  useLayoutEffect(() => {
    const el = phone ? null : pageRef.current;
    if (!el) return;
    const want = tab === "note" ? Number(load(noteScroll) ?? 0) : 0;
    // A list starts at its top, under the tab row if that was stuck.
    if (!(want > 0)) return void (el.scrollTop = Math.min(el.scrollTop, headH(el)));
    return holdScroll(el, want, restoring, "wheel");
  }, [tab]);
  const cur = tab === "note" ? "note" : (sources?.status ?? "toread");
  const sourcePanel = useTabPanel(cur);
  const pick = (v: string) => {
    // A search belongs to the list it was typed over.
    if (v !== cur) (search.set(""), setSearching(false));
    if (v === "note") return void setTab("note");
    fitRail(); // as in setTab (F2177)
    setTabState("read");
    // From the note, the list takes the keys: the note is leaving the page, and focus in it would fall to the window
    // (in WebKit a click gives the row he clicked no focus) (F2182).
    const fromNote = !!noteCol.current?.contains(document.activeElement) || document.activeElement === document.body;
    if (v !== sources?.status || fromNote) sources?.go(v as never, fromNote);
  };
  const tabList: [string, string, string, "notes" | "go-toread" | "go-done" | undefined][] = [
    ["toread", "To read", "Sources to read", "go-toread"],
    ["done", "Done", "Sources you finished", "go-done"],
    ...(sources?.archived || sources?.status === "archived" ? [["archived", "Archived", "Archived sources", undefined] as [string, string, string, undefined]] : []),
  ];
  const tabs = sources && tab === "read" && (
    <Tabs.Root value={cur} onValueChange={pick}>
      <Tabs.List className="side-tabs skill-tabs" aria-label={`${skill.name} views`} onFocus={toOpenTab}>
        {tabList.map(([id, name, hint, k]) => (
          <span key={id} style={{ display: "contents" }} onFocusCapture={(e) => id !== cur && e.target instanceof HTMLElement && e.target.matches("[role=tab]") && pick(id)}>
            <Hint text={hint} keys={k}>
              <Tabs.Trigger value={id} {...sourcePanel.tab(id)} tabIndex={id === cur ? 0 : -1}>{name}</Tabs.Trigger>
            </Hint>
          </span>
        ))}
      </Tabs.List>
    </Tabs.Root>
  );
  // The side column needs room beside a readable note: under that it floats, opened by its toggle.
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (phone || !el || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const now = el.clientWidth < 930;
      if (now && railRef.current?.contains(document.activeElement)) railBtn.current?.focus();
      setNarrow(now);
      fitRail();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [onSubPage]);
  /** The side column fills what the window shows under the header, and all of it once the header has scrolled away. */
  const fitRail = () => {
    const el = pageRef.current;
    if (phone || !el) return;
    const head = headH(el);
    el.style.setProperty("--rail-h", `${Math.round(el.clientHeight - Math.max(6, head - el.scrollTop))}px`);
    // Once the tab row is stuck it stays stuck, whatever tab or search makes the column shorter; back at the top, a short list has no empty scroll.
    // The lists end on a whole row when they can't all show: the next row's first line fades as the sign of more.
    const box = el.querySelector<HTMLElement>(".skill-rail .skill-rail-lists");
    if (box && box.scrollTop === 0) {
      box.style.maxHeight = "";
      delete box.dataset.cut;
      if (box.scrollHeight > box.clientHeight + 6) {
        box.dataset.cut = "1";
        const top = box.getBoundingClientRect().top;
        const limit = box.getBoundingClientRect().bottom - 34;
        const ends = [...box.querySelectorAll<HTMLElement>(".question, .try-now, p.quiet")].map((r) => r.getBoundingClientRect().bottom).filter((b) => b <= limit + 2);
        if (ends.length) box.style.maxHeight = `${Math.round(Math.max(...ends) - top + 34)}px`;
      }
    }
    // The outline too: whole rows, the next one fading.
    const list = el.querySelector<HTMLElement>(".skill-part-list");
    const row = list?.querySelector<HTMLElement>(".skill-part")?.offsetHeight ?? 0;
    if (list && row) {
      list.style.maxHeight = "";
      if (list.scrollHeight > list.clientHeight + 6) list.style.maxHeight = `${Math.floor((list.clientHeight - 22) / row) * row + 22}px`;
    }
    if (el.scrollTop >= head - 1) el.style.setProperty("--col-min", `${el.clientHeight - 32}px`);
    else if (el.scrollTop <= 0) el.style.setProperty("--col-min", "0px");
  };
  useLayoutEffect(fitRail);
  /** The block at the top of the note and how far under the tab row it sits: kept there when the column's width changes (the side column hides, the window resizes). */
  const anchor = useRef<{ el: HTMLElement; off: number } | null>(null);
  const markAnchor = (el: HTMLElement) => {
    const line = el.querySelector(".skill-bar")?.getBoundingClientRect().bottom ?? 0;
    const first = [...el.querySelectorAll<HTMLElement>(".note-page .ProseMirror > *")].find((b) => b.getBoundingClientRect().bottom > line);
    anchor.current = first && el.scrollTop > 0 ? { el: first, off: first.getBoundingClientRect().top - line } : null;
  };
  useLayoutEffect(() => {
    const col = noteCol.current, page = pageRef.current;
    if (phone || !col || !page || typeof ResizeObserver === "undefined") return;
    let w = col.clientWidth;
    const ro = new ResizeObserver(() => {
      if (col.clientWidth === w) return;
      w = col.clientWidth;
      const a = anchor.current;
      const line = page.querySelector(".skill-bar")?.getBoundingClientRect().bottom ?? 0;
      if (a?.el.isConnected) page.scrollTop += a.el.getBoundingClientRect().top - line - a.off;
      fitRail();
    });
    ro.observe(col);
    return () => ro.disconnect();
  }, [tab, loaded]);
  /** What opened the floating panel from the keyboard: closing it goes back there. */
  const opener = useRef<HTMLElement | null>(null);
  const wantRail = useRef(false);
  const [railPref, setRailPref] = useState(() => load("ore.skill-rail-shown") !== "0");
  const [railPeek, setRailPeek] = useState(false);
  const railShown = narrow ? railPeek : railPref;
  const toggleRail = (byKey = false) => {
    const open = narrow ? railPeek : railPref;
    if (open && railRef.current?.contains(document.activeElement)) (opener.current?.isConnected ? opener.current : railBtn.current)?.focus({ preventScroll: true });
    if (!open) opener.current = byKey && document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    if (narrow) setRailPeek((v) => !v);
    else (save("ore.skill-rail-shown", railPref ? "0" : "1"), setRailPref(!railPref));
  };
  useEffect(() => setRailPeek(false), [narrow]);
  const railRef = useRef<HTMLDivElement>(null);
  const railBtn = useRef<HTMLButtonElement>(null);
  const floating = narrow && railPeek;
  useEffect(() => {
    if (!floating) return;
    railRef.current?.querySelector<HTMLElement>("button, [tabindex='0']")?.focus({ preventScroll: true });
    const close = () => (setRailPeek(false), (opener.current?.isConnected ? opener.current : railBtn.current)?.focus({ preventScroll: true }));
    // One Esc closes it, also with a hint showing (a hint is not a layer he sees).
    const key = (e: KeyboardEvent) => e.key === "Escape" && !escTaken(e) && (e.preventDefault(), close());
    const inside = (t: EventTarget | null) => t instanceof Node && (railRef.current?.contains(t) || railBtn.current?.contains(t) || (t instanceof Element && !!t.closest("[data-radix-popper-content-wrapper], .hint, .popover")));
    const down = (e: MouseEvent) => !inside(e.target) && setRailPeek(false);
    const focus = (e: FocusEvent) => !inside(e.target) && setRailPeek(false);
    window.addEventListener("focusin", focus);
    window.addEventListener("keydown", key);
    window.addEventListener("mousedown", down);
    return () => (window.removeEventListener("keydown", key), window.removeEventListener("mousedown", down), window.removeEventListener("focusin", focus));
  }, [floating]);
  useEffect(() => {
    if (phone) return;
    const regions = () => [pageRef.current?.querySelector<HTMLElement>(".skill-bar :is([aria-selected='true'], .skill-back, .skill-contents)"), pageRef.current?.querySelector<HTMLElement>(".skill-main [contenteditable='true'], .skill-main .list"), railRef.current?.querySelector<HTMLElement>("button:not([tabindex='-1'])")];
    const onKey = (e: KeyboardEvent) => {
      if (blocked || recalling || partAt !== null || recap || ten || onSubPage) return;
      if (is(e, "go-toread")) pick("toread");
      else if (is(e, "go-done")) pick("done");
      else if (is(e, "side-panel")) (e.preventDefault(), e.stopPropagation(), toggleRail(true));
      else if (e.key === "F6") {
        e.preventDefault();
        const rs = regions();
        const el = document.activeElement as HTMLElement | null;
        const at = el?.closest(".skill-rail") ? 2 : el?.closest(".skill-bar") ? 0 : el?.closest(".skill-main") ? 1 : -1;
        // Narrow, the side panel is a region too: F6 past the main column opens it.
        if (!railShown && ((at === 1 && !e.shiftKey) || (at === 0 && e.shiftKey))) return void ((wantRail.current = !narrow), toggleRail(true));
        // The bar has nothing to hold the keys on a note of one part (no Contents): skip a region that isn't there.
        let i = at;
        for (let n = 0; n < 3; n++) if (rs[(i = (i + (e.shiftKey ? 2 : 1)) % 3)]) break;
        const to = rs[i];
        if (to?.isContentEditable) enterNote(to);
        else to?.focus({ preventScroll: true });
      } else if (e.key === "Tab" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && tab === "note" && (e.target as HTMLElement | null)?.closest?.(".skill-bar")) {
        // Tab from Contents goes into the note, and the page stays where it is.
        const ed = pageRef.current?.querySelector<HTMLElement>(".skill-main [contenteditable='true']");
        if (ed) (e.preventDefault(), enterNote(ed));
      } else if (isNotes(e) && tab !== "note") {
        e.preventDefault();
        e.stopPropagation();
        setTab("note");
        focusNote();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  // Esc from the list goes back to the note (D440), as Back does: after the list has had it (a selection, a search clears first).
  useEffect(() => {
    if (phone || tab !== "read") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || blocked || escTaken(e)) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true'], [role='menu'], [role='dialog']") || document.querySelector("[data-radix-popper-content-wrapper]")) return;
      e.preventDefault();
      setTab("note");
      focusNote();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (railShown && wantRail.current) railRef.current?.querySelector<HTMLElement>("button:not([tabindex='-1'])")?.focus({ preventScroll: true });
    wantRail.current = false;
  }, [railShown]);
  /** The caret into the note once its editor is drawn: on a tab just switched to Note it mounts a few frames later. */
  /** Back on the note, the caret goes into it where he was reading, once his place is back: the editor's own focus
   *  scrolled to its caret at the top, and on a slow machine it landed after the place was put back (F2186). */
  const focusNote = () => {
    let n = 0;
    // Focus he moves himself while it waits (F6 to the side column the moment the editor took the caret) stays his.
    const from = document.activeElement;
    const go = () => {
      const now = document.activeElement;
      if (now && now !== from && now !== document.body && !now.closest(".note-page")) return;
      const ed = pageRef.current?.querySelector<HTMLElement>(".note-page [contenteditable='true']");
      if (ed && !restoring.current) enterNote(ed);
      else if (++n < 300) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  };
  /** Focus into the note by key: the editor would scroll to its caret, and the reading place is his. */
  const enterNote = (ed: HTMLElement) => {
    const page = pageRef.current;
    const y = page?.scrollTop ?? 0;
    restoring.current = true;
    ed.focus({ preventScroll: true });
    // The caret starts in the first block he can see, so the first arrow key moves from where he is reading.
    const line = page?.querySelector(".skill-bar")?.getBoundingClientRect().bottom ?? 0;
    const first = y > 0 ? [...ed.querySelectorAll<HTMLElement>(":scope > :is(p, h1, h2, h3, h4)")].find((b) => b.getBoundingClientRect().top >= line) : null;
    if (first) window.getSelection()?.collapse(first, 0);
    let n = 0;
    const hold = () => {
      if (page && page.scrollTop !== y) page.scrollTop = y;
      if (++n < 4) requestAnimationFrame(hold);
      else restoring.current = false;
    };
    hold();
  };
  const pinned = useRef(0);
  const [part, setPart] = useState(0);
  // The current part stays in sight in a side column scrolled or too short to show it.
  useEffect(() => {
    const r = railRef.current;
    const row = r?.querySelector<HTMLElement>(".skill-part[aria-current]");
    const box = r?.querySelector<HTMLElement>(".skill-part-list");
    if (!row || !box || box.matches(":hover")) return;
    // Only the outline's own list moves: his try and questions stay where he put them.
    const a = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.bottom > b.bottom) box.scrollTop += a.bottom - b.bottom + 28;
    else if (a.top < b.top) box.scrollTop -= b.top - a.top + 28;
  }, [part, railShown, narrow, tab]);
  const spy = (el: HTMLElement) => {
    if (pinned.current && Date.now() - pinned.current < 400) return;
    pinned.current = 0;
    const hs = [...el.querySelectorAll<HTMLElement>(".note-editor :is(h1, h2, h3)")];
    const top = (el.querySelector(".skill-bar")?.getBoundingClientRect().bottom ?? 0) + 86;
    let at = 0;
    hs.forEach((h, i) => { if (h.getBoundingClientRect().top <= top) at = i; });
    // At the foot of the page the last parts can't scroll up to the line: the last one in sight is where he is.
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) hs.forEach((h, i) => { if (h.getBoundingClientRect().top < el.getBoundingClientRect().bottom) at = Math.max(at, i); });
    setPart(at);
  };
  useEffect(() => {
    const el = phone ? pageRef.current?.closest<HTMLElement>(".phone-page") : null;
    if (!el) return;
    const on = () => {
      spy(el);
      if (!restoring.current) save(noteScroll, String(Math.round(el.scrollTop)));
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [!!phone, noteScroll]);
  // A `# comment` in a code block is code, as the editor draws it: counted, Contents landed a heading off (F2183).
  const noteParts_ = useMemo(() => noteParts(notes.text ?? ""), [notes.text]);
  const parts = useMemo(() => noteParts_.map((p) => ({ depth: p.depth, text: p.heading })), [noteParts_]);
  /** The part after `i` with lines under it, for "Next: recall …". */
  const nextPart = (i: number) => noteParts_.findIndex((p, j) => j > i && p.lines.length > 0);
  /** He is done with part `i`: what it showed goes (a recall started there again starts fresh). */
  const leavePart = (i: number) => dropHeld(`${skill.id} ${i} `);
  const endRecall = (i: number) => {
    leavePart(i);
    setPartAt(null);
    // Back beside the part he recalled, once the note is drawn again (its editor is made over some frames): its Recall
    // knows which drawn heading is that part.
    let n = 0;
    const back = () => {
      const mark = noteCol.current?.querySelector<HTMLElement>(`.part-recall-mark[data-part="${i}"]`);
      // On the phone the heading stays mounted. A frame can arrive before the closing
      // sheet has let go of the page, when even a visible button cannot take focus.
      if (!mark || (phone && !usable(mark))) return void (++n < 120 ? requestAnimationFrame(back) : toPart(i));
      mark.scrollIntoView({ block: "center" });
      mark.focus({ preventScroll: true });
    };
    requestAnimationFrame(back);
  };
  const tenBtn = useRef<HTMLButtonElement>(null);
  const nowTry = tries.ts?.find((t) => t.active);
  /** Its try is asked about only if not asked today (Review's check-in) and not just written up (F2301). */
  const askTry = useAskable(nowTry);
  // Asked here, so Review's check-in leaves it for today.
  useEffect(() => void (ten?.at === "try" && nowTry && markAsked(nowTry.id)), [ten?.at, nowTry?.id]);
  /** Once run on this visit, the button stays where Stop puts focus back, even when its try was just asked (F2255). */
  const [tenRan, setTenRan] = useState(false);
  /** Something to do in it: a part to recall or a try to check in on. */
  const canTen = !skill.archived && (pickPart(noteParts_, []) !== null || askTry || !!ten || tenRan);
  /** Starts Ten minutes on the part he has gone longest without recalling. */
  const startTen = async () => {
    const recalls = await ore<Recalled[]>("recall-part", skill.id, "--list").catch(() => []);
    const plan = planTen(pickPart(noteParts_, recalls), !!nowTry && askable(nowTry)); // read now: asked since the last draw
    if (!plan) return notify("Nothing for Ten minutes yet: your try was asked about lately, and the note has no part to recall.", "info");
    setTenRan(true);
    // A recall or recap he started it from ends: Stop comes back to the note, not to that.
    dropHeld(`${skill.id} `);
    setPartAt(null);
    setRecap(false);
    setRun(newRun());
    setTen(plan);
  };
  /** Stop or Esc: back on the note, at the button that started it. What he wrote in a recall stays a draft. */
  const stopTen = () => {
    if (ten?.part != null) leavePart(ten.part);
    setTen(null);
    setReading(false);
    tenBack.current = true;
  };
  // After the commit that closed it: on the iPhone the page stays inert until its sheet has gone, and a focus
  // asked for in the next frame could land before that and be dropped (F2255).
  const tenBack = useRef(false);
  useEffect(() => {
    if (ten || !tenBack.current) return;
    tenBack.current = false;
    tenBtn.current?.focus();
  }, [ten]);
  const tenTo = (at: TenStep) => {
    if (ten?.part != null && at !== "read") leavePart(ten.part);
    setReading(false);
    if (at === "recall") setRound((r) => r + 1);
    setTen((t) => t && { ...t, at });
  };
  const toPart = (i: number) => {
    pinned.current = Date.now();
    setPart(i);
    if (narrow) (setRailPeek(false), railBtn.current?.focus());
    if (i === 0 && !phone) pageRef.current?.scrollTo({ top: 0 });
    else (phone ? pageRef.current : noteCol.current)?.querySelectorAll<HTMLElement>(".note-editor :is(h1, h2, h3)")[i]?.scrollIntoView({ block: "start" });
  };
  /** Ten minutes, a recap or a recall: each takes the note's place (on the iPhone, a full sheet over it) until he leaves it. */
  const focusView = ten ? (
    <>
      <TenStrip skill={skill} ten={ten} at={ten.at === "recall" && reading ? "read" : ten.at} onStep={tenTo} onStop={stopTen} />
          {ten.at === "recall" && ten.part !== null && noteParts_[ten.part] ? (
            <PartRecall
              key={`ten ${ten.part} ${round}`}
              skill={skill}
              part={noteParts_[ten.part]!.heading}
              lines={noteParts_[ten.part]!.lines}
              at={ten.part}
              blocked={blocked}
              add={(t, h, at) => notes.append(t, h, at)}
              onRun={setRun}
              onOpenAt={onOpenAt ?? ((id) => onOpenSource(id))}
              onNext={() => {}}
              onRecap={() => tenTo("recap")}
              onClose={stopTen}
              ten={{
                step: (s) => `${tenStep(ten, s)} · `,
                onward: afterStep(ten, "recall") === "try" ? "Next: your try" : "Next: the recap",
                go: () => tenTo(afterStep(ten, "recall")),
                onPhase: setReading,
              }}
            />
          ) : ten.at === "try" && nowTry ? (
            <section className="part-recall ten-try" aria-labelledby="part-recall-title">
              <p className="eyebrow">{tenStep(ten, "try")} · Your try</p>
              <h2 id="part-recall-title">{tryLabel(nowTry)}</h2>
              {nowTry.when && <p className="quiet">{nowTry.when}</p>}
              <p className="part-ask">Did you try it since last time? How did it go?</p>
              <Did
                key={nowTry.id}
                t={nowTry}
                skip="Not yet, go on"
                onSave={async (text, mine) => {
                  const ok = await tries.did(nowTry, text, mine);
                  if (ok) setRun((r) => ({ ...r, tried: text }));
                  return ok;
                }}
                onClose={() => tenTo("recap")}
                onEscape={stopTen}
              />
            </section>
          ) : (
            <RecallRecap
              ten
              skill={skill}
              run={run}
              readNext={shelf?.toread[0]}
              onDig={skill.goal ? () => (setTen(null), setRecalling("goal")) : undefined}
              onReview={onReviewSkill && (() => (setTen(null), onReviewSkill()))}
              onOpenSource={(id) => (setTen(null), onOpenSource(id))}
              onClose={stopTen}
            />
          )}
    </>
  ) : recap ? (
    <RecallRecap
            skill={skill}
            run={run}
            readNext={shelf?.toread[0]}
            onDig={skill.goal ? () => (setRecap(false), setRecalling("goal")) : undefined}
            onReview={onReviewSkill && (() => (setRecap(false), onReviewSkill()))}
            onOpenSource={(id) => (setRecap(false), onOpenSource(id))}
            onClose={() => (setRecap(false), focusNote())}
          />
  ) : partAt !== null && noteParts_[partAt] ? (
    <PartRecall
            key={partAt}
            skill={skill}
            part={noteParts_[partAt]!.heading}
            lines={noteParts_[partAt]!.lines}
            at={partAt}
            blocked={blocked}
            next={nextPart(partAt) >= 0 ? noteParts_[nextPart(partAt)]!.heading : undefined}
            add={(t, h, at) => notes.append(t, h, at)}
            onRun={setRun}
            onOpenAt={onOpenAt ?? ((id) => onOpenSource(id))}
            onRecap={() => (leavePart(partAt), setPartAt(null), setRecap(true))}
            onNext={() => (leavePart(partAt), setPartAt(nextPart(partAt)))}
            onClose={() => endRecall(partAt)}
          />
  ) : null;
  /** The iPhone's close (its X, a pull down): what each view's own Back does. */
  const closeFocus = () => (ten ? stopTen() : recap ? (setRecap(false), focusNote()) : partAt !== null && endRecall(partAt));
  const shown = tries.open;
  // A try's page, or the Forge: also for a try that is gone (removed, or a link from before), once the tries are read.
  if (onSubPage)
    return (
      <div className="skill-page sub" data-color={skill.color} ref={subRef} tabIndex={-1}>
        {shown ? <TryPage key={shown.id} skill={skill} t={shown} tries={tries} onSub={onSub} onPassage={onQuestion} onReview={onReview} /> : <Forge skill={skill} tries={tries} onSub={onSub} />}
      </div>
    );
  return (
    <div
      className={`skill-page${phone ? "" : " mac"}${!phone && (narrow || !railShown) ? " solo" : ""}`}
      data-color={skill.color}
      ref={pageRef}
      onScroll={phone ? undefined : (e) => {
        const el = e.currentTarget;
        if (e.target !== el) return;
        fitRail();
        if (tab !== "note") return;
        spy(el);
        markAnchor(el);
        if (!restoring.current) save(noteScroll, String(Math.round(el.scrollTop)));
      }}
    >
      {find.open && (
        <FindBar
          roots={() => [find.note ? noteCol.current?.querySelector<HTMLElement>(".skill-note") : pageRef.current]}
          scope={find.note ? "note" : "page"}
          within={pageRef.current}
          query={find.query}
          onQuery={(query) => setFind((f) => ({ ...f, query }))}
          focus={find.focus}
          // Closed, focus goes back to what it searched: the skill note (from a ⌘K match in it, or with the note as
          // the page), else the sources list, its keyboard home, as the reader's goes to its text; else the skill's name. The place stays.
          onClose={() => {
            const note = find.note;
            setFind((f) => ({ ...f, open: false }));
            const page = pageRef.current;
            const to = [note || (!phone && tab === "note") ? noteCol.current?.querySelector<HTMLElement>(".skill-note [contenteditable='true']") : null, page?.querySelector<HTMLElement>(".list"), page?.querySelector<HTMLElement>("h1.skill-name button")].find(usable);
            if (to) focusQuietly(to);
          }}
        />
      )}
      <header className="skill-hero">
        <BadgePicker skill={skill} k={stats?.strength} onChanged={onSkillChanged} notify={notify} />
        {/* The Mac lays the title and gems over the note's column; the iPhone keeps them children of the header. */}
        <div className={phone ? "skill-head-phone" : "skill-head-main"}>
        <div className="skill-title">
          <div className="skill-name-row">
            <SkillName skill={skill} onRenamed={onSkillChanged} notify={notify} />
            {/* How much it matters (D173), Linear's priority bars; archived, the one thing to do is bring it back. */}
            {skill.archived ? (
              <button className="skill-unarchive" onClick={onBringBack}>
                <Archive size={16} aria-hidden="true" />
                Bring back
              </button>
            ) : (
              <MoreButton className="skill-importance" label={`Importance: ${levelOf(skill).label}`} hint={`Importance: ${levelOf(skill).label}`} icon={<ImportanceIcon skill={skill} />} actions={importance} align="start" />
            )}

          </div>
          <Goal skill={skill} lastTry={lastGoalTry(notes.text)} onTry={() => setRecalling("goal")} onChanged={onSkillChanged} notify={notify} tools={<Tools tries={tries} onSub={onSub} />} ten={canTen && (
            <Hint text="A guided ten minutes: recall a part, read what you missed, your try, a recap">
              <button ref={tenBtn} className="settings-btn skill-ten" aria-pressed={!!ten} onClick={() => (ten ? stopTen() : void startTen())}>
                Ten minutes
              </button>
            </Hint>
          )} />
        </div>
        {phone && stats && stats.strength.solid + stats.strength.growing + stats.strength.new > 0 && <Strength s={stats} color={skill.color} />}
        </div>
      </header>
      {!phone && (
          <Hint text={railShown ? "Hide side panel" : "Show side panel: your try, questions and outline"} keys="side-panel" side="left">
            <button ref={railBtn} className={`icon-btn skill-rail-toggle${floating ? " open" : ""}`} aria-label={railShown ? "Hide side panel" : "Show side panel"} aria-expanded={railShown} onClick={() => toggleRail()}>
              <SidebarRight size={15} aria-hidden="true" />
            </button>
          </Hint>
      )}

      {phone ? (
        <>
          {trying}
          {/* The note is the page (D438): read and written in place, as in Apple Notes. */}
          <section className="skill-note phone-skill-note" data-tone="note" ref={noteCol}>
            {warmUp && (
              <div className="warm-up">
                <b>What do you already know about {skill.name}?</b>
                <button className="warm-start" onClick={() => setRecalling("warm")}>Start</button>
              </div>
            )}
            <NoteBody notes={notes} editorRef={editor} targets={targets} onOpen={onOpen} folds={`skill:${skill.id}`} label="Skill note" placeholder={notes.text === "" ? "Or just start writing. Type / for blocks." : "Type / for blocks, [[ to link."} />
            <LinkedFrom target={ref} onOpen={onOpen} />
            {!skill.archived && <RecallMarks host={noteCol} parts={noteParts_} onRecall={(i) => (dropHeld(`${skill.id} `), setRun(newRun()), setPartAt(i))} />}
          </section>
          {phone.bar && parts.length > 1 && createPortal(
            <button className="phone-icon" aria-label="Contents" onClick={(e) => openSheet("contents", e.currentTarget)}>
              <ListBullets size={18} aria-hidden="true" />
            </button>,
            phone.bar,
          )}
          {/* Liquid Glass's floating toolbar: what sits beside the note, one tap away. */}
          <nav className="phone-skill-tools" aria-label={`${skill.name} tools`}>
            <button onClick={(e) => openSheet("sources", e.currentTarget)}><BookOpen size={20} aria-hidden="true" />Sources</button>
            <button className="lav" onClick={(e) => openSheet("questions", e.currentTarget)}><QuestionIcon size={20} aria-hidden="true" />Questions</button>
            {skill.goal && <button onClick={() => setRecalling("goal")}><Pickaxe size={20} aria-hidden="true" />{digLeft(skill.id) ? "Continue Dig" : "Dig"}</button>}
          </nav>
          {/* A recall, its recap or Ten minutes: a full sheet over the note, which stays out of sight until he compares (D441). */}
          {focusView && !phone.covered && (
            <PhoneSheet className="phone-skill-sheet phone-recall-sheet" color={skill.color} label={ten ? `Ten minutes on ${skill.name}` : `Recall in ${skill.name}`} title={ten ? "Ten minutes" : skill.name} large onLarge={(l) => !l && closeFocus()} onClose={closeFocus}>
              {focusView}
            </PhoneSheet>
          )}
          {onTop === "sources" && (
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Sources" large={large} onLarge={setLarge} onClose={() => setSheet(null)} head={<>
              <h2>Sources</h2>
              <HeadSearch label="Search sources" value={search.value} onChange={search.set} open={searching} setOpen={setSearching} onKeys={search.keys} />
              <button className="phone-icon" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}><Plus size={18} aria-hidden="true" /></button>
            </>}>
              {children}
            </PhoneSheet>
          )}
          {onTop === "questions" && (
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Questions" large={large} onLarge={setLarge} onClose={() => setSheet(null)}>
              <div className="skill-col side">{questions}</div>
            </PhoneSheet>
          )}
          {onTop === "contents" && (
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Contents" large={large} onLarge={setLarge} onClose={() => setSheet(null)}>
              <div className="phone-parts">
                {parts.map((h, i) => (
                  <button key={i} className="skill-part" data-depth={h.depth} aria-current={i === part ? "location" : undefined} onClick={() => (setSheet(null), toPart(i))}>
                    <span className="num">{i + 1}</span>{h.text}
                  </button>
                ))}
              </div>
            </PhoneSheet>
          )}
        </>
      ) : focusView ? (
        <div className="skill-grid"><div className="skill-main recall-main">{focusView}</div></div>
        ) : (
        <div className={`skill-grid${railShown ? "" : " no-rail"}${narrow ? " narrow" : ""}`}>
          <div className="skill-main">
            <div className="skill-bar">
              {tab === "read" ? (
                <Hint text="Back to the note" keys="notes">
                  <button className="skill-back" onClick={() => (setTab("note"), focusNote())}>
                    <ArrowLeft size={14} aria-hidden="true" />
                    Note
                  </button>
                </Hint>
              ) : (
                parts.length > 1 && <Contents parts={parts} part={part} onPick={toPart} />
              )}
              {tabs}
              <span className="fold-fill" />
              {tab === "read" && (
                <>
                  <HeadSearch label="Search sources" inputRef={search.inputRef} value={search.value} onChange={search.set} open={searching} setOpen={setSearching} onKeys={search.keys} />
                  {sources?.details}
                  <Hint text={`Add a source to ${skill.name}`} keys="add">
                    <button className="icon-btn" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}>
                      <Plus size={14} weight="bold" aria-hidden="true" />
                    </button>
                  </Hint>
                </>
              )}
            </div>
            {tab === "read" ? (
              <div className="skill-col side skill-sources" data-tone="read" {...sourcePanel.body}><div className="fold-body">{children}</div></div>
            ) : (
              <div
                className={`skill-col note-page${parts.length > 1 ? " long" : ""}`}
                ref={noteCol}
                onMouseDown={clickBelow(editor)}
                onWheel={() => void (pinned.current = 0)}
                onKeyDownCapture={() => void (pinned.current = 0)}
              >
                <section className="skill-card skill-note" data-tone="note" onMouseDown={clickBelow(editor)}>
                  {warmUp && (
                    <div className="warm-up">
                      <b>What do you already know about {skill.name}?</b>
                      <Hint text="Without looking. It becomes your note’s first draft, and recalling first makes it stick.">
                        <button className="warm-start" onClick={() => setRecalling("warm")}>Start</button>
                      </Hint>
                    </div>
                  )}
                  <NoteBody notes={notes} editorRef={editor} targets={targets} onOpen={onOpen} folds={`skill:${skill.id}`} label="Skill note" placeholder={notes.text === "" ? "Or just start writing. Type / for blocks." : "Type / for blocks, [[ to link."} />
                  <LinkedFrom target={ref} onOpen={onOpen} />
                  <RecallMarks host={noteCol} parts={noteParts_} onRecall={(i) => (dropHeld(`${skill.id} `), setRun(newRun()), setPartAt(i))} />
                </section>
              </div>
            )}
          </div>
          {railShown && (
            <div className="skill-rail" ref={railRef} role={floating ? "dialog" : "complementary"} aria-label={`${skill.name} side panel`}>
              {/* One list, in the order it needs him (D440): his try, his open questions, what to read next. */}
              <div className="skill-col side skill-rail-lists">
                {trying}
                {questions}
                {shelf && <ReadNext skill={skill} shelf={shelf} onOpenSource={onOpenSource} onAddSource={onAddSource} onMore={pick} />}
              </div>
              {stats && stats.strength.solid + stats.strength.growing + stats.strength.new > 0 && <StrengthLine s={stats} skill={skill} onReview={onReviewSkill} />}
            </div>
          )}
        </div>
      )}
      {recalling === "warm" && <SkillRecall skill={skill} blocked={blocked} append={append} notify={notify} onClose={() => setRecalling(null)} />}
      {recalling === "goal" && skill.goal && <DigPopup skill={skill} blocked={blocked} append={append} notify={notify} onPassage={onQuestion} onClose={() => setRecalling(null)} />}
    </div>
  );
}

/** Puts a page back at a saved place. The note's editor is made and laid out over some frames, a second or more on a
 *  slow machine, so the place is set again each frame until the page is tall enough to hold it: given up after 30
 *  frames, a slow machine left the note at the top it had while the editor was still empty (F2181).
 *  His own scroll, key or click first ends it: his place wins. `restoring` is set meanwhile: those scrolls aren't his to save. */
function holdScroll(el: HTMLElement, want: number, restoring: { current: boolean }, his: "wheel" | "touchstart"): () => void {
  const end = performance.now() + 3000;
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const t of [his, "keydown", "mousedown"]) el.removeEventListener(t, mine);
    restoring.current = false;
  };
  const mine = () => stop();
  const put = () => {
    el.scrollTop = want;
    if (Math.abs(el.scrollTop - want) > 1 && performance.now() < end) raf = requestAnimationFrame(put);
    else raf = requestAnimationFrame(stop);
  };
  restoring.current = true;
  for (const t of [his, "keydown", "mousedown"]) el.addEventListener(t, mine, { once: true });
  put();
  return stop;
}

/** The skill's badge opens the icon picker in place, as a Notion page icon does; picks save at once. */
function BadgePicker({ skill, k, onChanged, notify }: { skill: Skill; k?: SkillStats["strength"]; onChanged: () => void; notify: Notify }) {
  const [open, setOpen] = useState(false);
  // What each was last set to here: two picks in a row, the second before the first's re-read, undo to the first.
  const shown = useRef({ icon: skill.icon ?? "", color: skill.color ?? "" });
  useEffect(() => void (shown.current = { icon: skill.icon ?? "", color: skill.color ?? "" }), [skill.icon, skill.color]);
  const set = (key: "icon" | "color", value: string) => {
    const before = shown.current[key];
    if (before === value) return;
    return change(notify, valueChange({
      field: `skill ${skill.id} ${key}`, before, after: value,
      message: `Changed the ${key === "icon" ? "icon" : "colour"} of ${skill.name}`,
      kind: "quiet",
      key: `skill ${skill.id}`,
      show: (v) => void (shown.current[key] = v),
      write: (v) => ore("skills", "set", skill.id, opt(key, v)),
      settled: onChanged,
    }));
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Hint text={hasIcon(skill.icon) ? "Change icon" : "Add icon"}>
        <Popover.Trigger asChild>
          <button className={`skill-badge${skill.color ? " tinted" : ""}`} aria-label={hasIcon(skill.icon) ? "Change icon" : "Add icon"}>
            {/* The icon wears the level's ring (D370): its container says how far the level is. */}
            <DotRing size={64} share={k ? levelRing(k).share : 0} ghost={k ? levelRing(k).ghost : 0} />
            {hasIcon(skill.icon) ? <SkillIcon icon={skill.icon} color={skill.color} /> : <span className="initial">{initial(skill.name)}</span>}
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content className="popover" side="bottom" align="start" sideOffset={6} collisionPadding={12} onOpenAutoFocus={focusFilter}>
          <IconPicker
            value={skill.icon}
            color={skill.color ?? ""}
            onPick={(icon) => {
              void set("icon", icon);
              setOpen(false);
            }}
            onColor={(c) => void set("color", c)}
            onRemove={() => {
              void set("icon", "");
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The name's first character as he sees it: a whole emoji (👩‍👩‍👧, 🇪🇸), not its first code point. */
function initial(name: string): string {
  return [...new Intl.Segmenter().segment(name)][0]?.segment ?? "";
}

const FOLDS = "ore.skill-folds";
function foldedIds(): string[] {
  try {
    const v: unknown = JSON.parse(load(FOLDS) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** A section that folds to its header (Notion's toggle heading); folds are remembered for every skill. Its
 *  title is a folder tab, or with `menu` the tabs of its views; the caret at the far right folds it. `summary`
 *  stays in the header so a folded section still says what is in it. `actions`: its right-click menu (its
 *  create action), which unfolds it first, as its + does. */
function Fold({ id, title, icon: I, tone, summary, summaryFolded = false, menu, panel, action, actions = [], children }: { id: string; title: string; icon: typeof PixelBook; tone: string; summary?: ReactNode; summaryFolded?: boolean; menu?: ReactNode; panel?: TabPanel; action?: ReactNode; actions?: MenuAction[]; children: ReactNode }) {
  // On the iPhone a section is a sheet's or the page's, always open (D438).
  const [open, setOpen] = useState(() => PHONE || !foldedIds().includes(id));
  const toggle = () => {
    const next = !open;
    setOpen(next);
    const rest = foldedIds().filter((x) => x !== id);
    save(FOLDS, JSON.stringify(next ? rest : [...rest, id]));
  };
  return (
    // A section's right-click menu is the Mac's. On the iPhone its actions are the buttons in its head, and the
    // menu library's own touch timer opened it over a held row's menu (F46).
    <WithMenu actions={PHONE ? [] : actions.map((a) => ({ ...a, run: () => (open || toggle(), a.run()) }))}>
    <section className="skill-card fold" data-tone={tone}>
      <div className="card-head">
        {/* Picking a view of a folded section opens it, or the pick would show nothing. */}
        <span className="card-title" onClickCapture={() => menu && !open && toggle()}>{menu ?? <HeadTab icon={I} tone={tone}>{title}</HeadTab>}</span>
        {summary && !(summaryFolded && open) ? <span className="fold-sum">{summary}</span> : <span className="fold-fill" />}
        {/* Its + adds into the body, so a folded card opens first, or the new row would be hidden. */}
        {action && <span className="fold-action" onClickCapture={() => !open && toggle()}>{action}</span>}
        {/* At the far right, past the section's actions (D226, Tyler 2026-11-12): beside the tabs it read as one more view. */}
        {!PHONE && <Hint text={open ? "Fold" : "Unfold"}>
          <button className="fold-head caret-only" aria-expanded={open} aria-label={`${open ? "Fold" : "Unfold"} ${title}`} onClick={toggle}>
            <CaretRight className="caret" size={10} weight="bold" aria-hidden="true" />
          </button>
        </Hint>}
      </div>
      {(open || panel) && <div className="fold-body" {...panel?.body} hidden={!open}>{open && children}</div>}
    </section>
    </WithMenu>
  );
}



/** `ore stats --skill`: the D23 numbers, strength and its growth line, read again when the library changes under the
 *  open page (an exercise retired in Review over it) and once a write to its `questions` saved (store.ts): a read
 *  crossed by one never lands. */
function useStats(skill: string): SkillStats | null {
  const [s, setS] = useState<SkillStats | null>(null);
  const [again, setAgain] = useState(0);
  const changes = useLibraryChanges();
  const reads = useRef(store.reader()).current;
  useEffect(() => store.follow("questions", () => setAgain((n) => n + 1)), []);
  useEffect(() => setS(null), [skill]);
  useEffect(() => {
    let live = true;
    const read = reads.begin(["questions"]);
    ore<SkillStats[]>("stats", opt("skill", skill)).then(
      (r) => live && read.lands() && setS(r[0] ?? null),
      () => live && read.lands() && setS(null),
    );
    return () => {
      live = false;
    };
  }, [skill, changes, again, reads]);
  return s;
}

/** His goal for the skill (D101), under its name in place of the why (D63): one thing he could show
 *  he can do. Click to write, Enter or clicking away saves (D211), Esc keeps what was there. Try it opens the
 *  closed-book recall with the goal as its prompt; each try is saved, dated, in the skill note. */
/** A goal's longest (D102; core checks it on write). */
const GOAL_MAX = 140;

function Goal({ skill, lastTry, onTry, onChanged, notify, tools, ten }: { skill: Skill; lastTry: string | null; onTry: () => void; onChanged: () => void; notify: Notify; tools: ReactNode; /** Ten minutes, beside Dig (D442). */ ten?: ReactNode }) {
  const [draft, setDraft] = useState<string | null>(null);
  const goalRef = useRef<HTMLElement>(null);
  useFocusBack(draft !== null, goalRef);
  // The goal as last saved here, so a second edit before the first's re-read undoes to the first.
  const shownGoal = useRef(skill.goal ?? "");
  useEffect(() => void (shownGoal.current = skill.goal ?? ""), [skill.goal]);
  // The goal as he saved it, shown at once until the library is read again: on a slow library the old goal stood
  // there after Enter, and a click meant for the new one fell beside it (F2218).
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => setSaved((v) => (v === (skill.goal ?? "") ? null : v)), [skill.goal]);
  useEffect(() => setSaved(null), [skill.id]);
  const goal = saved ?? skill.goal ?? "";
  const save = async () => {
    const v = (draft ?? "").trim();
    setDraft(null);
    const before = shownGoal.current;
    if (v === before) return;
    // Emptying the field throws the goal away: say so, with Undo.
    const ok = await change(notify, valueChange({
      field: `skill ${skill.id} goal`, before, after: v,
      message: v ? `Goal for ${skill.name}` : `Cleared the goal for ${skill.name}`,
      kind: v ? "quiet" : "info",
      key: `skill ${skill.id}`,
      // One that fails leaves the goal as it was, so typing this goal again still saves it.
      show: (value) => void ((shownGoal.current = value), setSaved(value)),
      write: (value) => ore("skills", "set", skill.id, opt("goal", value)),
      settled: onChanged,
    }));
    // The field opens again with what he typed, so a failed save loses nothing.
    if (!ok) setDraft(v);
  };
  if (draft !== null)
    return (
      // The field wraps and grows, so a long goal's start stays in view (Linear's issue title), and the letters
      // left show once the 140 (D102) are nearly used, since the field stops taking them there (F437).
      <div className="skill-goal-edit">
        <Grow
          className="skill-goal editing"
          autoFocus
          onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
          value={draft}
          maxLength={GOAL_MAX}
          placeholder="Something you could show, like “Explain X to a beginner”"
          aria-label={`Your goal for ${skill.name}`}
          // One line of meaning: a pasted line break is a space.
          onChange={(e) => setDraft(e.target.value.replace(/\s*\n\s*/g, " ").slice(0, GOAL_MAX))}
          // Clicking away saves (D211); an emptied field keeps the goal, only Enter clears it.
          onBlur={() => document.hasFocus() && ((draft ?? "").trim() ? void save() : setDraft(null))}
          onKeyDown={(e) => {
            keepKeysIn(e); // ⌘Z still reaches the app history
            if (e.key === "Enter" && !e.nativeEvent.isComposing) (e.preventDefault(), void save());
            if (e.key === "Escape") setDraft(null);
          }}
        />
        {GOAL_MAX - draft.length <= 20 && (
          <span className={`skill-goal-left${draft.length >= GOAL_MAX ? " none" : ""}`} role="status" aria-label={`${GOAL_MAX - draft.length} letters left`}>
            {GOAL_MAX - draft.length}
          </span>
        )}
      </div>
    );
  return (
    <div className="skill-goal-row">
      <Hint text={goal ? "Edit your goal" : "A goal you could show gives this skill a target"}>
        {/* A span, not a button: a button is always a box, and the goal's lines must wrap as text so Dig stays on its last word. */}
        <span ref={goalRef} role="button" tabIndex={0} className={`skill-goal${goal ? "" : " empty"}`} onClick={() => setDraft(goal)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setDraft(goal))}>
          <Target size={15} weight="bold" aria-hidden="true" />
          <span>{goal || "What could you show you can do?"}</span>
        </span>
      </Hint>
      {goal && "\u00a0"}
      {goal && (
        <Hint text={lastTry ? `Do it from memory · last dig ${shortDate(lastTry)}` : "Do it from memory; the mole checks it against your key points"}>
          <button className="pill-btn small" onClick={onTry}>
            {/* One he left half done says so: nothing else told him his words were waiting (real-use round 16). */}
            {digLeft(skill.id) ? "Continue Dig" : "Dig"}
          </button>
        </Hint>
      )}
      {ten}
      {tools}
    </div>
  );
}

/** How far the page scrolls before its tab row is at the top: the header's height. */
function headH(page: HTMLElement): number {
  const main = page.querySelector<HTMLElement>(".skill-main");
  return main ? Math.round(main.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop) : 0;
}

const GOAL_TRY = /^## (?:Goal try|Dig), (\d{4}-\d{2}-\d{2})\s*$/gm;
/** The date of his latest dig at the goal, from the skill note's "Dig, <date>" headings ("Goal try" before D325). */
function lastGoalTry(text: string | null): string | null {
  const all = [...(text ?? "").matchAll(GOAL_TRY)].map((m) => m[1]!).sort();
  return all.at(-1) ?? null;
}
function shortDate(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const EXPLAIN_SHOWN = 5;

/** Strength (D62, D63): solid memories and the level they reached, the split into solid, growing and
 *  new, what he forgot to win back, the 12-week growth line, and the ideas he can now explain. */
function Strength({ s, color }: { s: SkillStats; color?: string }) {
  const k = s.strength;
  const { ready, rough } = growingGems(k);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const p = levelProgress(k);
  // One vocabulary with the header: the gem states, then cards not reviewed yet as empty slots.
  const legend: [GemKind, number, string, string, { seam?: boolean; polished?: boolean }?][] = [
    ["cut", k.polished ?? 0, GEM_WORD.polished, "Polished: cut, and passed as a remix", { polished: true }],
    ["cut", k.mended ?? 0, GEM_WORD.mended, "Won back: cut, missed, and cut again", { seam: true }],
    ["cut", k.solid - (k.polished ?? 0) - (k.mended ?? 0), GEM_WORD.cut, "Cut: you'd still recall these three weeks from now"],
    ["ready", ready, GEM_WORD.ready, "Nearly cut: cut if you recall them at their next review"],
    ["dull", k.win_back, GEM_WORD.dull, "Missed: cut once, then missed. Review to win them back"],
    ["rough", rough, GEM_WORD.rough, "Rough: reviewed, not near solid yet"],
    ["empty", k.new, GEM_WORD.empty, "Not reviewed yet"],
  ];
  const shown = all ? k.explain : k.explain.slice(0, EXPLAIN_SHOWN);
  return (
    // Strength is said once, in the header: the number, one line, the level meter. The split, growth and what
    // he can now explain open from it (D62: reward what he remembers, never volume).
    <Popover.Root open={open} onOpenChange={setOpen}>
      {/* D90: the gem being cut (a ring to the next level, the level on it), the count, and the near goal. Words only on hover. */}
      <Hint text={gemHint(k, p.line)}>
        <Popover.Trigger asChild>
          <button className="hero-strength" aria-label={gemHint(k, p.line)}>
            {/* The iPhone's header (D272): the rocks in the order they grow, walking into the level ring and the cut count. */}
            <span className="strength-line" aria-hidden="true">
              {([["rough", rough], ["dull", k.win_back], ["ready", ready]] as const).map(([kind, n]) =>
                n > 0 ? <span key={kind} className="strength-step"><Gem kind={kind} size={18} />{n}</span> : null,
              )}
              {/* Before a gem is cut, the nearly cut count above leads: no 0 and no Lv 0 (F2317). */}
              <span className="strength-end"><GemRing k={k} size={28} />{gemCount(k).kind === "cut" && k.solid}</span>
              {gemCount(k).kind === "cut" && <span className="strength-lv">Lv {k.level}</span>}
            </span>
            <GemRing k={k} size={56} badge ring={false} />
            <span className="strength-side">
              <span className="strength-big"><Roll id={`solid:${s.skill}`} value={k.solid} /></span>
              <NearGoal k={k} />
            </span>
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content
          // The page's own keys take Esc before Radix sees it, so the breakdown closes itself (F114).
          onKeyDown={(e) => { if (e.key === "Escape" && !escTaken(e.nativeEvent)) { e.preventDefault(); setOpen(false); } }}
          aria-label="Gem breakdown" className="popover strength-pop" data-color={color} side="bottom" align="end" sideOffset={6} collisionPadding={12}>
          <div className="strength">
            <div className="strength-legend">
              {legend.map(([kind, n, word, why, look]) =>
                n > 0 ? (
                  <Hint key={why} text={why}>
                    <span role="img" aria-label={`${n} · ${why}`} tabIndex={0}>
                      <Gem kind={kind} size={18} {...look} />
                      {n.toLocaleString()} {word}
                    </span>
                  </Hint>
                ) : null,
              )}
            </div>
            {/* D197: the number that moves every session, while the cut count waits weeks. */}
            {k.depth > 0 && (
              <Hint text="How long these memories now last, added up">
                <p className="strength-depth"><b>{depthText(k.depth)}</b> deep</p>
              </Hint>
            )}
            <Growth points={s.growth} />
            {k.explain.length > 0 && (
              <div className="strength-explain">
                <h3>You can now explain</h3>
                <ul>
                  {shown.map((e) => (
                    <li key={e.id}><ExerciseText text={e.question} inline /></li>
                  ))}
                </ul>
                {k.explain.length > EXPLAIN_SHOWN && (
                  <button className="answered-toggle" aria-expanded={all} onClick={() => setAll(!all)}>
                    {all ? "Show fewer" : `Show all ${k.explain.length}`}
                  </button>
                )}
              </div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The note's headings, from a Contents button over the note (D440, as the iPhone's D438): the one he is in marked, a click goes there.
 *  It took the place of the side column's "In this note". */
/** Recall beside each heading of the note that has lines under it (D440): write that part from memory.
 *  Laid over the editor, not in it, so the note's Markdown stays his: placed from the headings' own boxes and placed
 *  again when the note grows, shrinks or reflows. */
/** A heading's words as drawn: its Markdown marks and link targets off. */
const plain = (t: string) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim();

function RecallMarks({ host, parts, onRecall }: { host: { current: HTMLElement | null }; parts: NotePart[]; onRecall: (i: number) => void }) {
  const [at, setAt] = useState<{ i: number; top: number; left: number }[]>([]);
  useEffect(() => {
    // The iPhone's note column is the note itself (D438).
    const box = host.current?.matches(".skill-note") ? host.current : host.current?.querySelector<HTMLElement>(".skill-note");
    if (!box) return;
    let raf = 0;
    const place = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const o = box.getBoundingClientRect();
        // Each part is paired with the drawn heading of its name and level, in order: the editor draws headings the
        // parts don't count (a toggle's, one in a quote) and a heading folded away has no box to sit beside.
        let k = 0;
        const next = [...box.querySelectorAll<HTMLElement>(".note-editor :is(h1, h2, h3)")].flatMap((h) => {
          const depth = Number(h.tagName[1]);
          const i = parts.findIndex((p, j) => j >= k && p.depth === depth && plain(p.heading) === plain(h.textContent ?? ""));
          if (i < 0) return [];
          k = i + 1;
          const r = h.getBoundingClientRect();
          if (!parts[i]!.lines.length || !r.width || !r.height) return [];
          const words = document.createRange();
          words.selectNodeContents(h);
          // After the last line's words: a heading that wraps has its Recall at its end, in the room headings keep
          // free at their right (F2185).
          const lines = [...words.getClientRects()].filter((x) => x.width > 0);
          const last = lines.filter((x) => x.bottom >= Math.max(...lines.map((y) => y.bottom)) - 2);
          const end = Math.max(...last.map((x) => x.right), r.left);
          const mid = last.length ? (last[0]!.top + last[0]!.bottom) / 2 : r.top + r.height / 2;
          return [{ i, top: mid - o.top, left: Math.min(end - o.left + 12, o.width - 76) }];
        });
        setAt((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
      });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    const mo = new MutationObserver(place);
    mo.observe(box, { subtree: true, childList: true, characterData: true });
    return () => (cancelAnimationFrame(raf), ro.disconnect(), mo.disconnect());
  }, [host, parts]);
  return (
    <>
      {at.map(({ i, top, left }) => (
        <Hint key={i} text={`Write “${parts[i]!.heading}” from memory, then compare`}>
          <button className="part-recall-mark" data-part={i} style={{ top, left }} aria-label={`Recall ${parts[i]!.heading} from memory`} onMouseDown={(e) => e.stopPropagation()} onClick={() => onRecall(i)}>
            Recall
          </button>
        </Hint>
      ))}
    </>
  );
}

function Contents({ parts, part, onPick }: { parts: { depth: number; text: string }[]; part: number; onPick: (i: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Hint text="Contents">
        <Popover.Trigger asChild>
          <button className="icon-btn skill-contents" aria-label="Contents">
            <ListBullets size={15} aria-hidden="true" />
          </button>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal>
        <Popover.Content
          className="popover skill-contents-pop"
          aria-label="Contents"
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[aria-current]")?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !escTaken(e.nativeEvent)) return void (e.preventDefault(), setOpen(false));
            const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".skill-part")];
            const i = all.indexOf(document.activeElement as HTMLElement);
            const to = e.key === "ArrowDown" ? all[i + 1] : e.key === "ArrowUp" ? all[i - 1] : e.key === "Home" ? all[0] : e.key === "End" ? all.at(-1) : undefined;
            if (to) (e.preventDefault(), to.focus());
          }}
        >
          <nav aria-label="In this note">
            {parts.map((h, i) => (
              <button key={i} className="skill-part" data-depth={h.depth} aria-current={i === part ? "location" : undefined} onClick={() => (setOpen(false), onPick(i))}>{h.text}</button>
            ))}
          </nav>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Sources shown under Read next before the row that opens the whole list. */
const READ_SHOWN = 3;

/** Read next (D440): the first sources to read, one line each and a line on where he is in it; a click opens it in the
 *  Reader. The rest of the list, what he finished and what he archived open in place of the note. */
function ReadNext({ skill, shelf, onOpenSource, onAddSource, onMore }: { skill: Skill; shelf: NonNullable<Props["shelf"]>; onOpenSource: (id: string) => void; onAddSource: () => void; onMore: (status: string) => void }) {
  const first = shelf.toread.slice(0, READ_SHOWN);
  const more = shelf.toread.length - first.length;
  const rest: [string, string] | null = more > 0 ? ["toread", "Everything else to read"] : shelf.finished ? ["done", "Finished"] : shelf.archived ? ["archived", "Archived"] : null;
  return (
    <Fold
      id="read-next"
      title="Read next"
      icon={PixelBook}
      tone="read"
      actions={[{ id: "add", label: "Add a source", run: onAddSource }]}
      action={
        <Hint text={`Add a source to ${skill.name}`} keys="add">
          <button className="icon-btn" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}>
            <Plus size={14} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
      }
    >
      {shelf.notice}
      {shelf.confirmed !== false && !first.length && !rest && <p className="quiet">Nothing to read yet. Add a source with +, or file one here from All sources.</p>}
      {first.map((i) => (
        <button key={i.id} className="read-next-row" data-find="" onKeyDown={moveRow} onClick={() => onOpenSource(i.id)}>
          <span className="t">{i.title}</span>
          <span className="p">{readLine(i)}</span>
        </button>
      ))}
      {rest && (
        <button className="read-next-row more" onKeyDown={moveRow} onClick={() => onMore(rest[0])}>
          <span className="t">{rest[1]}</span>
        </button>
      )}
    </Fold>
  );
}

/** A source's line under Read next: where he is in it, and what it is. */
export function readLine(i: Pick<Item, "status" | "type" | "author">): string {
  return [i.status === "reading" ? "Reading" : "Not started", kindLabel(i.type), i.author].filter(Boolean).join(" · ");
}

/** The skill's strength as one quiet line at the foot of the side column (D440): its gems and the level. It opens what
 *  they mean, in the words Review and Home use (D249), with a review of only this skill. */
function StrengthLine({ s, skill, onReview }: { s: SkillStats; skill: Skill; onReview?: () => void }) {
  const k = s.strength;
  const { ready, rough } = growingGems(k);
  const [open, setOpen] = useState(false);
  const p = levelProgress(k);
  const level = levelWords(k); // before a gem is cut, the ones nearly cut lead (F2317)
  const rows: [GemKind, number, string, string, { seam?: boolean; polished?: boolean }?][] = [
    ["cut", k.polished ?? 0, "Polished", "cut, and passed as a remix", { polished: true }],
    ["cut", k.mended ?? 0, "Won back", "cut, came loose, and cut again", { seam: true }],
    ["cut", k.solid - (k.polished ?? 0) - (k.mended ?? 0), "Cut", "you'd still recall these three weeks from now"],
    ["ready", ready, "Nearly cut", "one good answer in Review from cut"],
    ["dull", k.win_back, "Came loose", "was cut, then slipped"],
    ["rough", rough, "Rough", "reviewed, not near cut yet"],
    ["empty", k.new, "New", "waiting for its first review"],
  ];
  const shown = rows.filter(([, n]) => n > 0);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button className="skill-strength-line" aria-label={`How strong ${skill.name} is: ${gemHint(k, p.line)}`}>
          {/* One gem per state he has, never one per idea: fifty gems would push the level out of the column. */}
          <span className="gems" aria-hidden="true">
            {shown.map(([kind, , word, , look]) => <Gem key={word} kind={kind} size={14} {...look} />)}
          </span>
          <span className="lv">{level}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          onKeyDown={(e) => { if (e.key === "Escape" && !escTaken(e.nativeEvent)) { e.preventDefault(); setOpen(false); } }}
          aria-label={`How strong ${skill.name} is`} className="popover strength-pop skill-strength-pop" data-color={skill.color} side="top" align="start" sideOffset={8} collisionPadding={12}>
          <h2>How strong {skill.name} is</h2>
          <p className="what">A gem is one idea you hold. It is cut when you would still recall it three weeks from now.</p>
          <ul className="states">
            {shown.map(([kind, n, word, why, look]) => (
              <li key={word}>
                <Gem kind={kind} size={16} {...look} />
                <span><b>{word}</b> {n.toLocaleString()}<span className="why">{why}</span></span>
              </li>
            ))}
          </ul>
          <p className="what">The level goes up as gems are cut. {level}.</p>
          {k.depth > 0 && <p className="strength-depth"><b>{depthText(k.depth)}</b> deep</p>}
          <Growth points={s.growth} />
          {k.explain.length > 0 && (
            <div className="strength-explain">
              <h3>You can now explain</h3>
              <ul>{k.explain.slice(0, EXPLAIN_SHOWN).map((e) => <li key={e.id}><ExerciseText text={e.question} inline /></li>)}</ul>
            </div>
          )}
          {onReview && k.solid + k.growing > 0 && (
            <button className="pill-btn" onClick={() => (setOpen(false), onReview())}>Review only {skill.name}</button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Weekly solid memories including the current week: an area line with the latest point marked; nothing at
 *  all until two weeks differ, so a new skill shows no flat line (D23: no trend at small n). */
export function Growth({ points }: { points: SkillStats["growth"] }) {
  if (points.length < 2 || new Set(points.map((p) => p.solid)).size < 2) return null;
  const w = 300;
  const h = 56;
  const max = Math.max(...points.map((p) => p.solid), 1);
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 3 - (p.solid / max) * (h - 8)] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy.at(-1)!;
  const first = points[0]!;
  const span = count(points.length - 1, "week"); // The final sample is today.
  return (
    <figure className="strength-growth">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`Solid memories over ${span}: ${first.solid} to ${points.at(-1)!.solid}`}>
        <polygon points={`2,${h - 3} ${line} ${w - 2},${h - 3}`} className="area" />
        <polyline points={line} className="stroke" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="dot" style={{ left: `${(lx / w) * 100}%`, top: ly }} aria-hidden="true" />
      <figcaption>
        <span>{span} ago</span>
        <span>Now</span>
      </figcaption>
    </figure>
  );
}

/** Questions (D47, D75): his questions under this skill. Answer writes toward the answer in place;
 *  Begin research runs D17 research, and a source added from it is linked to the question. Nothing
 *  counts or badges them (D23). */
function Questions({ skill, onMatches, onQuestion, onOpenSource, onAdded, notify }: { skill: Skill; onMatches: Props["onMatches"]; onQuestion: (q: Question) => void; onOpenSource: (id: string) => void; onAdded: () => void; notify: Notify }) {
  const { qs, setQs, failed: loadError, retrying, reload, retry, writing } = useQuestions("skill", skill.id);
  const loading = !loadError && (qs === null || retrying);
  const opening = useLate(loading, 300);
  const [showAnswered, setShowAnswered] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const askRef = useRef<HTMLButtonElement>(null);
  useFocusBack(asking, askRef);

  useLayoutEffect(() => {
    if (!onMatches) return;
    const matches = new Map<string, string[]>();
    for (const q of qs ?? []) if (q.status === "open") for (const x of q.matches) {
      matches.set(x.item, [...(matches.get(x.item) ?? []), questionText(q)]);
    }
    onMatches(matches);
  }, [qs, onMatches]);

  const { setStatus, remove } = useQuestionEdits(setQs, notify, writing);

  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const find = query.trim();
  /** Searched (D203): by the question first, then its source and what he has answered; answered ones show with the rest. */
  const found = useMemo(() => (find ? ranked(qs ?? [], find, (q) => [questionText(q), q.item_title, ...q.answers.map((a) => a.text)]) : (qs ?? [])), [qs, find]);
  const open = found.filter((q) => q.status !== "done");
  const answered = found.filter((q) => q.status === "done");
  /** The Answered tab is there once a question is answered; a search looks through both, so it shows one tab. */
  const byStatus = answered.length > 0 && !find;
  const current = byStatus && showAnswered ? "answered" : "open";
  const links = useTabPanel(current);
  const panel = PHONE ? undefined : links;
  return (
    <Fold
      id="questions"
      title="Questions"
      icon={PixelQuestion}
      tone="question"
      summary={open.length && !find ? `${open.length} open` : null}
      summaryFolded
      panel={panel}
      menu={<HeadTabs panel={panel} label="Questions shown" tabs={byStatus ? QUESTION_TABS : QUESTION_TABS.slice(0, 1)} value={current} onChange={(v) => setShowAnswered(v === "answered")} />}
      actions={[{ id: "search", label: "Search questions", run: () => setSearching(true) }, { id: "ask", label: "Add a question", run: () => setAsking(true) }]}
      action={<>
        <HeadSearch
          label="Search questions"
          value={query}
          onChange={setQuery}
          open={searching}
          setOpen={setSearching}
          onKeys={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.closest(".skill-card")?.querySelector<HTMLElement>(QUESTION_CONTROL)?.focus();
          }}
        />
        <Hint text="Add a question">
          <button className="icon-btn" ref={askRef} aria-label="Add a question" onClick={() => setAsking(true)}>
            <Plus size={14} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
      </>}
    >
      {asking && (
        <AskQuestion
          skills={[skill.id]}
          notify={notify}
          onDone={(added) => {
            setAsking(false);
            if (added) {
              reload();
              onAdded();
            }
          }}
        />
      )}
      {loading && opening && <p className="quiet"><Working stage="read" label="Loading questions…" /></p>}
      {loadError && <div className="empty-state err" role="alert">
        <p>{loadError}</p>
        <button className="pill-btn" onClick={retry}>Try again</button>
      </div>}
      {!retrying && !loadError && qs && !qs.length && !asking && !find && <p className="quiet">No questions yet. Add one with +, or highlight a passage as a question while you read.</p>}
      {!retrying && !loadError && qs && find && !found.length && <p className="quiet">No questions match “{find}”.</p>}
      {/* Open and Answered are the header's tabs (D226); a search looks through both. */}
      {!(byStatus && showAnswered) && (showAll || find ? open : open.slice(0, QUESTION_CAP)).map((q) => (
        <QuestionRow key={q.id} q={q} skill={skill} onQuestion={onQuestion} onOpenSource={onOpenSource} onAdded={onAdded} onStatus={setStatus} onRemove={remove} onChanged={reload} onWriting={writing} notify={notify} />
      ))}
      {!find && !(byStatus && showAnswered) && open.length > QUESTION_CAP && (
        <button className="answered-toggle" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${open.length}`}
        </button>
      )}
      {(find ? true : byStatus && showAnswered) &&
        answered.map((q) => <QuestionRow key={q.id} q={q} skill={skill} onQuestion={onQuestion} onOpenSource={onOpenSource} onAdded={onAdded} onStatus={setStatus} onRemove={remove} onChanged={reload} onWriting={writing} notify={notify} />)}
    </Fold>
  );
}

const QUESTION_TABS: HeadTab<"open" | "answered">[] = [
  { id: "open", label: "Questions", icon: PixelQuestion, tone: "question" },
  { id: "answered", label: "Answered", icon: Check, tone: "question" },
];

/** Open questions shown before "Show all", so Sources stays in view below them. */
const QUESTION_CAP = 5;
/** An answered typed question shows its answer directly. Its control is Reopen (D75).
 *  A question from a highlight still opens the passage, even after it is answered. */
const QUESTION_CONTROL = 'button.question-quote, .q-check[tabindex="0"]';

/** ↑ ↓ move between the questions (or the sources to read) in this section, as in any list here; Enter or a click opens one. */
function moveRow(e: ReactKeyboardEvent<HTMLButtonElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const rows = [...(e.currentTarget.closest(".fold-body")?.querySelectorAll<HTMLButtonElement>(`${QUESTION_CONTROL}, .read-next-row`) ?? [])];
  const next = rows[rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)];
  e.preventDefault();
  next?.focus();
}

// Like Reader's enrichment, a Mac research request belongs to its question even if search
// hides and remounts the row. Keep only the current wait, never a completed result.
const researching = new Map<string, Promise<Research["sources"] | null>>();

function QuestionRow({ q, skill, onQuestion, onOpenSource, onAdded, onStatus, onRemove, onChanged, onWriting, notify }: {
  q: Question;
  skill: Skill;
  onQuestion: (q: Question) => void;
  onOpenSource: (id: string) => void;
  onAdded: () => void;
  onStatus: (q: Question, status: "open" | "done") => void;
  onRemove: (q: Question) => void;
  /** After his answer changed: the list reloads. */
  onChanged: () => void;
  onWriting: (write: Promise<unknown>) => void;
  notify: Notify;
}) {
  const [found, setFound] = useState<Research["sources"] | null>(null);
  const [request, setRequest] = useState(() => researching.get(q.id));
  const busy = !!request;
  const researchStatus = busy && <Working stage="search" label="Finding sources…" />;
  const [added, setAdded] = useState<string[]>([]);
  /** Suggested sources being added now: each shows it is working, and a second click does nothing. */
  const [adding, setAdding] = useState<string[]>([]);
  const [answering, setAnswering] = useState(false);
  const done = q.status === "done";
  const own = typedQuestion(q);
  const controlId = !PHONE && own ? `skill-question-${q.id}` : undefined;
  const answeredTitle = done && controlId ? `${controlId}-title` : undefined;
  // Reopen and Undo move the row between two lists. Follow this question in search,
  // or its neighbour on the same tab, unless a different control already took focus.
  useLayoutEffect(() => {
    if (!controlId) return;
    return () => {
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || focused.id !== controlId) return;
      const panel = focused.closest(".skill-card");
      if (!panel) return;
      const controls = () => [...panel.querySelectorAll<HTMLElement>(QUESTION_CONTROL)];
      const at = controls().indexOf(focused);
      queueMicrotask(() => {
        if (!panel.isConnected || document.activeElement !== document.body) return;
        const rows = controls();
        const to = document.getElementById(controlId) ?? rows[at] ?? rows.at(-1) ?? panel.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        if (usable(to)) focusQuietly(to);
      });
    };
  }, [controlId]);
  // A typed question is his own text, kept as typed; a highlight's passage reads as the page shows it.
  const exact = own ? q.exact.replace(/\s+/g, " ").trim() : passageText(q.exact);
  // Sources that may answer it and that he hasn't written from yet (D75).
  const credited = new Set(q.answers.map((c) => c.item));
  const maybe = q.matches.filter((m) => !credited.has(m.item));

  const research = () => {
    // Menu picks can run after the menu returns focus. Check the request itself, even before a repaint.
    if (researching.has(q.id)) return;
    const run = ore<Research>("research", q.id).then((r) => r.sources).catch((e) => {
      notify(errorText(e, "find sources"), "error");
      return null;
    }).finally(() => researching.delete(q.id));
    if (!PHONE) researching.set(q.id, run);
    setRequest(run);
  };
  useEffect(() => {
    if (!request) return;
    void request.then((sources) => {
      if (sources) setFound(sources);
      setRequest(undefined);
    });
  }, [request]);

  // D17: one click adds one source, filed under this skill and linked to the question; never auto-added.
  const add = async (url: string) => {
    if (adding.includes(url)) return;
    setAdding((a) => [...a, url]);
    try {
      const r = await ore<AddedSource>("add", url, opt("skill", skill.id), opt("for", q.id));
      const show = (on: boolean) => setAdded((a) => on ? [...a, url] : a.filter((u) => u !== url));
      const refresh = async () => { onAdded(); onChanged(); };
      const { undo, redo } = importHistory([r], ore, refresh);
      show(true);
      // Keep the question linked. Only change the Add button once Undo or Redo has succeeded.
      const message = r.kept ? addedAgain(r.title, r.filed ?? [], !!r.restored, [skill], [skill.id]) : `Added “${r.title}”`;
      notify(message, "info", undo && (() => undo().then(() => show(false))), redo && (() => redo().then(() => show(true))));
      await refresh();
    } catch (e) {
      notify(errorText(e), "error");
    }
    setAdding((a) => a.filter((u) => u !== url));
  };

  // The same actions as the hover buttons, in the ⋯ and right-click menus; delete last (AGENTS.md).
  // The row is one Tab stop and the ⋯ the next (Linear): the hover buttons are only for the pointer.
  const actions: MenuAction[] = [
    ...(own ? [] : [{ id: "open", label: "Open passage", run: () => onQuestion(q) }]),
    ...(maybe.length && !done ? [{ id: "lead", label: `Open “${maybe[0]!.title}”`, run: () => onOpenSource(maybe[0]!.item) }] : []),
    ...(done ? [] : [
      { id: "answer", label: "Answer…", run: () => setAnswering(true) },
      ...(!PHONE && busy ? [] : [{ id: "research", label: "Begin research", run: research }]),
    ]),
    { id: "status", label: done ? "Reopen" : "Mark answered", run: () => onStatus(q, done ? "open" : "done") },
    askFirst({ id: "delete", label: "Delete question", danger: true, divider: true, run: () => onRemove(q) }, "Delete this question"),
  ];

  return (
    <WithMenu actions={actions} hold>
    <div className={`question${done ? " done" : ""}`}>
      {/* D131: the question is the row; a circle at the left is Answered (Things), as a try's box is Tried. */}
      <Hint text={done ? "Reopen" : "Mark answered"} side={answeredTitle ? "left" : "bottom"}>
        <button className="q-check" id={done ? controlId : undefined} tabIndex={answeredTitle ? 0 : -1} role="checkbox" aria-checked={done}
          aria-label={done ? "Reopen" : "Mark answered"} aria-describedby={answeredTitle}
          onKeyDown={answeredTitle ? moveRow : undefined} onClick={(e) => {
            // As with a menu pick, give the keys to the next row or, after the last, to the tabs.
            const row = !PHONE && e.currentTarget.closest<HTMLElement>(".question");
            if (row) keepFocusNear(row);
            onStatus(q, done ? "open" : "done");
          }}>
          {done && <Check size={12} aria-hidden="true" />}
        </button>
      </Hint>
      {answeredTitle ? (
        <span className="question-quote" id={answeredTitle} data-find=""><span className="note">{exact}</span></span>
      ) : own ? (
        <button id={controlId} tabIndex={0} className="question-quote" data-find="" onKeyDown={moveRow} onClick={() => !done && setAnswering(!answering)} aria-expanded={answering}>
          <span className="note">{exact}</span>
        </button>
      ) : (
        // The passage it came from is in the hint and one click away; the row keeps to the question and its source.
        <Hint text={q.note ? `“${exact}”` : "Open this passage"}>
          <button tabIndex={0} className="question-quote" data-find="" onKeyDown={moveRow} onClick={() => onQuestion(q)}>
            <span className={q.note ? "note" : "note passage"}>{q.note || exact}</span>
            <span className="from">{q.item_title}</span>
          </button>
        </Hint>
      )}
      {!answering && q.answers.length > 0 && (
        <ul className="question-answers">
          {q.answers.map((c) => (
            <li key={c.ts}>
              {c.text}
              {c.item && c.item_title && (
                <>
                  {" · "}
                  <button className="question-src" onClick={() => onOpenSource(c.item!)}>{c.item_title}</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {maybe.length > 0 && !done && (
        // A purple dot at the right (F82: round, D184): a source that may answer it; the hint names them, a click opens the first.
        <Hint text={<span className="hint-lines">{maybe.map((m) => <span key={m.item}>{m.quote ? "May answer it" : "To read"} · {m.title}</span>)}</span>} side="left">
          <button className="q-lead" tabIndex={-1} aria-label={`Open ${maybe[0]!.title}, which may answer it`} onClick={() => onOpenSource(maybe[0]!.item)} />
        </Hint>
      )}
      <div className="question-actions">
        {!done && (
          <>
            <button tabIndex={-1} onClick={() => setAnswering(!answering)} aria-expanded={answering}>
              Answer
            </button>
            <button tabIndex={-1} onClick={research} disabled={busy}>
              {PHONE && busy ? researchStatus : "Begin research"}
            </button>
          </>
        )}
        {done && <button tabIndex={-1} onClick={() => onStatus(q, "open")}>Reopen</button>}
        <MoreButton label="Question actions" actions={actions} />
      </div>
      {answering && (
        <AnswerBox
          q={q}
          notify={notify}
          onClose={() => setAnswering(false)}
          onRewrite={onChanged}
          onWriting={onWriting}
          onSaved={(saved, how) => {
            if (how !== "contribution") setAnswering(false);
            announce(q, saved, how, notify, onChanged);
            onChanged();
          }}
        />
      )}
      {/* The Mac menu comes and goes on hover. Its pending status stays beside the result. */}
      {!PHONE && researchStatus}
      {(PHONE || !busy) && found && !found.length && <p className="quiet">No sources found for this question. Begin research again to try once more.</p>}
      {found && found.length > 0 && (
        <ul className="found">
          {found.map((s) => (
            <li key={s.url}>
              <div>
                <span className="title">{s.title}</span> <span className="sub">{s.site} · {s.type}</span>
                <div className="why">{s.why}</div>
              </div>
              {adding.includes(s.url) ? (
                <Working label="Adding…" slow="A long page or video takes a minute." />
              ) : (
                <button onClick={() => void add(s.url)} disabled={added.includes(s.url)}>
                  {added.includes(s.url) ? "Added" : "Add"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
    </WithMenu>
  );
}

// Kept past a quit, as a dig's and a try's words are: held in memory alone, a restart lost them (real-use round 9).
const recallDrafts = kept<string>("ore.skill-recall-drafts", 30 * 24 * 3600_000);

/** D41: a closed-book recall across what he has read, saved as the skill note's first draft. A popup
 *  over the page, which is blurred out of reading range while he writes (D34.4); Close, Esc or a click
 *  outside goes back (D34.5), and a click outside never drops text he has written. */
function SkillRecall({ skill, blocked, append, onClose }: { skill: Skill; blocked: boolean; append: (t: string, heading: string) => Promise<boolean>; notify: Notify; onClose: () => void }) {
  const keys = useKeymap();
  const key = skill.id;
  // Esc or Close keeps what he wrote as a draft for this skill until it is saved (as the finish quiz does).
  const [text, setTextState] = useState(() => recallDrafts.get(key) ?? "");
  const setText = (t: string) => {
    setTextState(t);
    if (t) recallDrafts.set(key, t);
    else recallDrafts.delete(key);
  };
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useFocusWhileMounted(field);

  const save = async () => {
    const t = text.trim();
    if (!t || saving) return;
    setSaving(true);
    if (await append(t, "Recall")) {
      recallDrafts.delete(key);
      onClose();
    }
    else setSaving(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked) return;
      if (is(e, "finish")) {
        e.preventDefault();
        void save();
      } else if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Trap>
    <div className="overlay recall" data-color={skill.color} onMouseDown={(e) => e.target === e.currentTarget && !text.trim() && onClose()}>
      <section className="panel skill-recall" role="dialog" aria-modal="true" aria-labelledby="skill-recall-title">
        <header className="skill-recall-head">
          <SkillChip skill={skill} />
          <span className="quiet">Warm up from memory</span>
          <Hint text={<>Close <kbd>Esc</kbd></>}>
            <button className="skill-recall-close" aria-label="Close" onClick={onClose}>
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          </Hint>
        </header>
        <h2 id="skill-recall-title">{`What do you know about ${skill.name}, across what you’ve read?`}</h2>
        <Grow ref={field} className="field" aria-labelledby="skill-recall-title" value={text} onChange={(e) => setText(e.target.value)} readOnly={saving} spellCheck />
        <div className="skill-recall-foot">
          <button onClick={onClose}>
            Cancel <kbd>Esc</kbd>
          </button>
          <button className="pill-btn" onClick={() => void save()} disabled={!text.trim() || saving}>
            {saving ? "Saving…" : "Save as first draft"} <kbd>{label(keys.finish)}</kbd>
          </button>
        </div>
      </section>
    </div>
    </Trap>
  );
}

/** Where Ten minutes is (D442): one segment per step with its planned minutes, the one he is on lit.
 *  A segment takes him to that step, so any step can be skipped; Read is reached from the compare. Stop or Esc ends it. */
/** Where a step sits in Ten minutes. The iPhone's strip is too narrow for its names and minutes: the step says its own. */
const tenStep = (ten: Ten, s: TenStep) => `Step ${ten.steps.indexOf(s) + 1} of ${ten.steps.length}${PHONE ? `, ${s === "try" ? "" : "about "}${MINUTES[s]} min` : ""}`;

function TenStrip({ skill, ten, at, onStep, onStop }: { skill: Skill; ten: Ten; at: TenStep; onStep: (s: TenStep) => void; onStop: () => void }) {
  const name: Record<TenStep, string> = { recall: "Recall a part", read: "Read what you missed", try: "Your try", recap: "Recap" };
  const here = ten.steps.indexOf(at);
  useEffect(() => {
    // Recall, its compare and the recap end it with their own Esc; the try's box marks its Esc as taken.
    const onKey = (e: KeyboardEvent) => {
      if (at !== "try" || e.key !== "Escape" || e.defaultPrevented || escTaken(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      onStop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="ten-strip">
      <nav className="ten-segs" aria-label={`Ten minutes on ${skill.name}`} style={{ gridTemplateColumns: ten.steps.map((s) => `minmax(44px, ${MINUTES[s]}fr)`).join(" ") }}>
        {ten.steps.map((s, i) => {
          const body = (
            <>
              <span className="ln" />
              <span className="lb">
                {name[s]}
                <em>{s === "recap" || s === "try" ? `${MINUTES[s]} min` : `about ${MINUTES[s]} min`}</em>
              </span>
            </>
          );
          const cls = `ten-seg${i === here ? " now" : i < here ? " done" : ""}`;
          return s === "read" || i === here ? (
            <span key={s} className={cls} aria-current={i === here ? "step" : undefined}>{body}</span>
          ) : (
            <button key={s} className={cls} onClick={() => onStep(s)} aria-label={`${i < here ? "Back to" : "Skip to"} ${name[s]}`}>{body}</button>
          );
        })}
      </nav>
      <Hint text={<>Stop the ten minutes; what you wrote is kept <kbd>Esc</kbd></>}>
        <button className="btn ghost" onClick={onStop}>Stop</button>
      </Hint>
    </div>
  );
}
