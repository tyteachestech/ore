import { ArrowLeft, TryIcon, Archive, BookOpen, ListBullets, Pickaxe, Plus, Question as QuestionIcon, Target, X } from "./icons";
import { createPortal } from "react-dom";
import { PhoneSheet } from "./phone/PhoneSheet";
import { HeadSearch } from "./HeadSearch";
import { ImportanceIcon, levelOf } from "./importance";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Grow } from "./Grow";
import type { LinkTarget, NoteEditorHandle } from "./editor/NoteEditor";
import * as Popover from "@radix-ui/react-popover";
import { focusFilter, hasIcon, IconPicker, SkillIcon } from "./IconPicker";
import { is, isNotes, label, useKeymap, keepKeysIn } from "./keys";
import { LinkedFrom, NoteBody, useNotes } from "./Notes";
import { FindBar, onceFound } from "./Find";
import { escTaken, Hint } from "./Hint";
import { MoreButton, useTapCloses, type MenuAction } from "./Menu";
import { wordsFit } from "./fit-words";
import { ProgressRing } from "./Ring";
import { Gem, gemHint, levelRing, levelWords, type GemKind } from "./Gem";
import { change, valueChange } from "./change";
import { depthText, levelProgress, ore, opt, PHONE, type Item, type PartRecall as Recalled, type Question, type Skill, type SkillStats, type Tab } from "./ore";
import { questionText, useQuestionEdits, useQuestions } from "./Questions";
import { SkillChip, SkillName } from "./Skills";
import { focusQuietly, kept, load, save, usable, useFocusBack, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";
import { Trap } from "./Trap";
import { Did, planOf, TryLine, useTries, type Sub } from "./Forge";
import { afterStep, MINUTES, pickPart, planTen, type Ten, type TenStep } from "./ten-minutes";
import { askable, markAsked, useAskable } from "./try-asked";
import { passageText } from "./text";
import { ExerciseText, Formulas } from "./ExerciseText";
import { askDig, digLeft, DigPopup, digResult, useDigAsked } from "./Dig";
import { dropHeld, newRun, PartRecall, RecallRecap, useHeld, type RecallRun } from "./PartRecall";
import { DIG, noteParts, type NotePart } from "../../../packages/core/src/note-parts";
import { store } from "./store";
import { SkillDesk } from "./skill/SkillDesk";
import { citesOf, plain } from "./skill/Margin";
import { QuestionsView } from "./skill/QuestionsView";
import { cameWords, RecallMenu, useRecalls } from "./skill/RecallMenu";
import { Strip } from "./skill/Strip";
import { TriesView } from "./skill/TriesView";
import { UseLine } from "./skill/UseLine";
import { useDrawingFocus } from "./skill/useDrawingFocus";

export type Props = {
  skill: Skill;
  /** The Mac's page tabs beside Note (D437): which list of sources shows, whether Archived has any, how to change it, and the rows' details menu. */
  sources?: { status: string; archived: boolean; go: (s: Tab, focusList?: boolean) => void; details: ReactNode };
  /** The sources' search (D203): what is typed narrows the list below; `keys` moves from the field into the rows. */
  search: { value: string; set: (v: string) => void; keys: (e: ReactKeyboardEvent<HTMLInputElement>) => void };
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
  /** After the icon or color changed from the badge. */
  onSkillChanged: () => void;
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
  shelf?: { toread: Item[]; finished: number; archived: number };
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
export function SkillPage(p: Props) {
  // The Mac's page is its own (skill/SkillDesk.tsx): the note as spreads, its drawings at the page's width.
  return p.phone ? <PhoneSkillPage {...p} phone={p.phone} /> : <SkillDesk {...p} />;
}

function PhoneSkillPage({ skill, sources, search, targets, blocked, onOpen, onQuestion, onMatches, onReview, onOpenSource, onOpenAt, onAdded, onAddSource, onSkillChanged, importance, onBringBack, notify, findInNote, onFound, children, shelf, onReviewSkill, phone, sub, onSub }: Props & { phone: NonNullable<Props["phone"]> }) {
  const tries = useTries(skill.id, notify, typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : undefined);
  const ref = useMemo(() => ({ skill: skill.id }), [skill.id]);
  const notes = useNotes(ref, notify);
  // The note column keeps where it was scrolled, like the reader (back from a source, or a relaunch).
  const noteCol = useRef<HTMLDivElement>(null);
  const noteScroll = `ore.skillnote.scroll.${skill.id}`;
  const loaded = notes.text !== null;
  /** True while the saved place is being put back: those scrolls aren't his. */
  const restoring = useRef(false);
  useEffect(() => {
    // On the iPhone the page is the note, and the screen scrolls it (D438).
    const el = pageRef.current?.closest<HTMLElement>(".phone-page");
    const want = Number(load(noteScroll) ?? 0);
    // A ⌘K match decides where the note is instead.
    if (!loaded || !el || !(want > 0) || findInNote) return;
    return holdScroll(el, want, restoring, "touchstart");
  }, [loaded, noteScroll]);
  const editor = useRef<NoteEditorHandle>(null);
  // The closed-book popup: the D41 warm-up, or the Dig at his goal (D325).
  const [recalling, setRecalling] = useState<"warm" | "goal" | null>(() => (digResult(skill.id) ? "goal" : null));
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
  const [sheet, setSheetState] = useState<"sources" | "questions" | "contents" | null>(null);
  const [large, setLarge] = useState(false);
  const setSheet = (s: typeof sheet) => (setLarge(false), setSheetState(s));
  /** The sheet on screen: none while a screen it led to is over the page; back with Back, as he left it. */
  const onTop = phone.covered ? null : sheet;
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
    const query = findInNote;
    return onceFound(() => noteCol.current?.querySelector<HTMLElement>(".skill-note"), query, () => {
      setFind((f) => ({ open: true, query, focus: f.focus + 1, note: true }));
      onFound();
    });
  }, [loaded, findInNote]);
  // His questions, one open over the note at a time (skill/QuestionsView.tsx).
  const qs = useQuestions("skill", skill.id);
  const edits = useQuestionEdits(qs.setQs, notify, qs.writing);
  const [question, setQuestion] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const askSheet = (id: string | null, ask = false) => (setQuestion(id), setAsking(ask), setSheetState("questions"), setLarge(id !== null));
  const recalls = useRecalls(skill.id);
  useLayoutEffect(() => {
    if (!onMatches) return;
    const m = new Map<string, string[]>();
    for (const q of qs.qs ?? []) if (q.status === "open") for (const x of q.matches) m.set(x.item, [...(m.get(x.item) ?? []), questionText(q)]);
    onMatches(m);
  }, [qs.qs, onMatches]);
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
    const el = pageRef.current?.closest<HTMLElement>(".phone-page");
    if (!el) return;
    const on = () => {
      spy(el);
      if (!restoring.current) save(noteScroll, String(Math.round(el.scrollTop)));
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [noteScroll]);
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
      mark?.scrollIntoView({ block: "center" });
      mark?.focus({ preventScroll: true });
      // Asked again while the page behind the iPhone's sheet is still out of reach: that drops the focus (F2366).
      if (mark && document.activeElement === mark) return;
      if (++n < 120) requestAnimationFrame(back);
      else if (!mark) toPart(i);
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
    pageRef.current?.querySelectorAll<HTMLElement>(".note-editor :is(h1, h2, h3)")[i]?.scrollIntoView({ block: "start" });
  };
  const cites = useMemo(() => citesOf(notes.text ?? "", noteParts_), [notes.text, noteParts_]);
  const drawing = useDrawingFocus(noteCol, skill, noteParts_, notes.text ?? "", notify);
  /** To these words in a part of the note, shown for a moment: where an answer went. */
  const toLine = (i: number, words?: string) => {
    const want = words && plain(words).slice(0, 40);
    const at = want ? [...(noteCol.current?.querySelectorAll<HTMLElement>(".ProseMirror :is(li, p)") ?? [])].findLast((e) => plain(e.textContent ?? "").includes(want)) : undefined;
    if (!at) return toPart(i);
    at.scrollIntoView({ block: "center" });
    at.animate?.([{ background: "color-mix(in srgb, var(--question-solid) 34%, transparent)" }, { background: "transparent" }], { duration: 1800, easing: "ease-out" });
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
              <h2 id="part-recall-title"><TryLine t={nowTry} /></h2>
              {nowTry.when && <p className="quiet">{nowTry.when}</p>}
              {!nowTry.point && planOf(nowTry) && <p className="quiet">“<Formulas text={passageText(nowTry.exact, true)} />”</p>}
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
            part={noteParts_[partAt].heading}
            lines={noteParts_[partAt].lines}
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
        <TriesView one={!!shown} skill={skill} tries={tries} sub={sub} onSub={onSub as (s: Sub) => void} onPassage={onQuestion} onNotYet={() => onSub(null)} />
      </div>
    );
  return (
    <div
      className="skill-page pocket"
      data-color={skill.color}
      ref={pageRef}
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
            const to = [note ? noteCol.current?.querySelector<HTMLElement>(".skill-note [contenteditable='true']") : null, page?.querySelector<HTMLElement>(".list"), page?.querySelector<HTMLElement>("h1.skill-name button")].find(usable);
            if (to) focusQuietly(to);
          }}
        />
      )}
      <header className="skill-hero">
        <BadgePicker skill={skill} k={stats?.strength} onChanged={onSkillChanged} notify={notify} />
        {/* The Mac lays the title and gems over the note's column; the iPhone keeps them children of the header. */}
        <div className="skill-head-phone">
        <div className="skill-title">
          <div className="skill-name-row" ref={wordsFit}>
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
          <Goal skill={skill} lastTry={lastGoalTry(noteParts_)} onChanged={onSkillChanged} notify={notify} tools={null} />
        </div>
        <div className="pocket-lines">
          {stats && stats.strength.solid + stats.strength.growing + stats.strength.new > 0 && <StrengthLine s={stats} skill={skill} onReview={onReviewSkill} />}
          <UseLine tries={tries.ts} onTry={(id) => onSub(`try:${id}`)} />
        </div>
        </div>
      </header>
      <>
          <Strip
            toread={shelf?.toread} tries={tries.ts} questions={qs.qs}
            onRead={onOpenSource} onAdd={onAddSource} onTry={(id) => onSub(`try:${id}`)} onTries={() => onSub("forge")}
            onQuestion={(id) => askSheet(id)} onAsk={() => askSheet(null, true)}
          />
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
            {!skill.archived && <RecallMarks host={noteCol} parts={noteParts_} onRecall={(i) => (dropHeld(`${skill.id} `), setRun(newRun()), setPartAt(i))} last={(i) => cameWords(recalls.get(noteParts_[i]?.heading ?? ""))} />}
          </section>
          {drawing}
          {phone.bar && parts.length > 1 && createPortal(
            <button className="phone-icon" aria-label="Contents" onClick={() => setSheet("contents")}>
              <ListBullets size={18} aria-hidden="true" />
            </button>,
            phone.bar,
          )}
          {/* Liquid Glass's floating toolbar: what sits beside the note, one tap away. */}
          <nav className="phone-skill-tools" aria-label={`${skill.name} tools`}>
            <button onClick={() => setSheet("sources")}><BookOpen size={20} aria-hidden="true" />Reading</button>
            <button onClick={() => askSheet(null)}><QuestionIcon size={20} aria-hidden="true" />Questions</button>
            <button onClick={() => onSub("forge")}><TryIcon size={20} aria-hidden="true" />Tries</button>
            {!skill.archived && noteParts_.length > 0 && (
              <RecallMenu
                skill={skill} parts={noteParts_} drawings={[]} recalls={recalls} onPart={(i) => (dropHeld(`${skill.id} `), setRun(newRun()), setPartAt(i))}
                onWhole={skill.goal ? () => setRecalling("goal") : undefined} onTen={canTen ? () => void startTen() : undefined}
                trigger={<button ref={tenBtn}><Pickaxe size={20} aria-hidden="true" />Recall</button>}
              />
            )}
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
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Questions" large={large} onLarge={setLarge} onClose={() => setSheet(null)} head={question ? (
              <button className="skill-back" onClick={() => setQuestion(null)}><ArrowLeft size={18} aria-hidden="true" />Questions</button>
            ) : undefined}>
              <QuestionsView
                one={!!question} skill={skill} qs={qs} edits={edits} parts={noteParts_} cites={cites} noteText={notes.text ?? ""} append={notes.append} strike={notes.strike} notify={notify}
                open={question} onOpen={(id) => (setQuestion(id), setLarge(true))} asking={asking} onAsking={setAsking}
                onSource={(id, at) => (at?.startsWith("q:") ? (onOpenAt ?? onOpenSource)(id, at) : at ? onQuestion({ item: id, id: `ann:${at}` }) : onOpenSource(id))}
                onPart={(i, words) => (setSheet(null), requestAnimationFrame(() => toLine(i, words)))} onReview={onReview} onAdded={onAdded}
              />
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
      {recalling === "warm" && <SkillRecall skill={skill} blocked={blocked} append={append} onClose={() => setRecalling(null)} />}
      {recalling === "goal" && skill.goal && <DigPopup skill={skill} blocked={blocked} append={append} notify={notify} onPassage={onQuestion} onClose={() => setRecalling(null)} />}
    </div>
  );
}

/** Puts a page back at a saved place. The note's editor is made and laid out over some frames, a second or more on a
 *  slow machine, so the place is set again each frame until the page is tall enough to hold it: given up after 30
 *  frames, a slow machine left the note at the top it had while the editor was still empty (F2181).
 *  His own scroll, key or click first ends it: his place wins. `restoring` is set meanwhile: those scrolls aren't his to save. */
export function holdScroll(el: HTMLElement, want: number, restoring: { current: boolean }, his: "wheel" | "touchstart"): () => void {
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
export function BadgePicker({ skill, k, onChanged, notify, size = 64 }: { size?: number; skill: Skill; k?: SkillStats["strength"]; onChanged: () => void; notify: Notify }) {
  const [open, setOpen] = useState(false);
  useTapCloses(open, () => setOpen(false));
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
            <ProgressRing size={size} share={k ? levelRing(k).share : 0} ghost={k ? levelRing(k).ghost : 0} />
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


/** `ore stats --skill`: the D23 numbers, strength and its growth line, read again when the library changes under the
 *  open page (an exercise retired in Review over it) and once a write to its `questions` saved (store.ts): a read
 *  crossed by one never lands. */
export function useStats(skill: string): SkillStats | null {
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

export function Goal({ skill, lastTry, onTry, onChanged, notify, tools, ten }: { skill: Skill; lastTry: string | null; /** Dig, beside the goal; without it the goal is only its words. */ onTry?: () => void; onChanged: () => void; notify: Notify; tools: ReactNode; /** Ten minutes, beside Dig (D442). */ ten?: ReactNode }) {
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
      {goal && onTry && (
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


/** The date of his latest dig at the goal, from the skill note's "Dig, <date>" headings ("Goal try" before D325). */
export function lastGoalTry(parts: ReturnType<typeof noteParts>): string | null {
  return parts.flatMap((p) => DIG.exec(p.heading)?.[1] ?? []).sort().at(-1) ?? null;
}
function shortDate(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const EXPLAIN_SHOWN = 5;


/** The note's headings, from a Contents button over the note (D440, as the iPhone's D438): the one he is in marked, a click goes there.
 *  It took the place of the side column's "In this note". */
/** Recall beside each heading of the note that has lines under it (D440): write that part from memory.
 *  Laid over the editor, not in it, so the note's Markdown stays his: placed from the headings' own boxes and placed
 *  again when the note grows, shrinks or reflows. */
/** A heading's words as drawn: its Markdown marks and link targets off. */

export function RecallMarks({ host, parts, onRecall, last }: { host: { current: HTMLElement | null }; parts: NotePart[]; onRecall: (i: number) => void; /** What came the last time, said after it. */ last?: (i: number) => string }) {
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
            Recall{last?.(i) && <small>{last(i)}</small>}
          </button>
        </Hint>
      ))}
    </>
  );
}

export function Contents({ parts, part, onPick }: { parts: { depth: number; text: string }[]; part: number; onPick: (i: number) => void }) {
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




/** The skill's strength as one quiet line at the foot of the side column (D440): its gems and the level. It opens what
 *  they mean, in the words Review and Home use (D249), with a review of only this skill. */
export function StrengthLine({ s, skill, onReview }: { s: SkillStats; skill: Skill; onReview?: () => void }) {
  const k = s.strength;
  const [open, setOpen] = useState(false);
  const p = levelProgress(k);
  const level = levelWords(k); // before a gem is cut, the ones nearly cut lead (F2317)
  const rows: [GemKind, number, string, string, { seam?: boolean; polished?: boolean }?][] = [
    ["cut", k.polished ?? 0, "Polished", "cut, and passed as a remix", { polished: true }],
    ["cut", k.mended ?? 0, "Won back", "cut, came loose, and cut again", { seam: true }],
    ["cut", k.solid - (k.polished ?? 0) - (k.mended ?? 0), "Cut", "you'd still recall these three weeks from now"],
    ["ready", k.ready, "Nearly cut", "one good answer in Review from cut"],
    ["dull", k.win_back, "Came loose", "was cut, then slipped; one good answer wins it back"],
    ["rough", k.growing - k.ready - k.win_back, "Rough", "reviewed, not near cut yet"],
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

/** Solid memories over the last 12 weeks: an area line with the latest point marked; nothing at
 *  all until two weeks differ, so a new skill shows no flat line (D23: no trend at small n). */
function Growth({ points }: { points: SkillStats["growth"] }) {
  if (points.length < 2 || new Set(points.map((p) => p.solid)).size < 2) return null;
  const w = 300;
  const h = 56;
  const max = Math.max(...points.map((p) => p.solid), 1);
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 3 - (p.solid / max) * (h - 8)] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy.at(-1)!;
  const first = points[0]!;
  return (
    <figure className="strength-growth">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`Solid memories over 12 weeks: ${first.solid} to ${points.at(-1)!.solid}`}>
        <polygon points={`2,${h - 3} ${line} ${w - 2},${h - 3}`} className="area" />
        <polyline points={line} className="stroke" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="dot" style={{ left: `${(lx / w) * 100}%`, top: ly }} aria-hidden="true" />
      <figcaption>
        <span>12 weeks ago</span>
        <span>Now</span>
      </figcaption>
    </figure>
  );
}






// Kept past a quit, as a dig's and a try's words are: held in memory alone, a restart lost them (real-use round 9).
const recallDrafts = kept<string>("ore.skill-recall-drafts", 30 * 24 * 3600_000);

/** D41: a closed-book recall across what he has read, saved as the skill note's first draft. A popup
 *  over the page, which is blurred out of reading range while he writes (D34.4); Close, Esc or a click
 *  outside goes back (D34.5), and a click outside never drops text he has written. */
export function SkillRecall({ skill, blocked, append, onClose }: { skill: Skill; blocked: boolean; append: (t: string, heading: string) => Promise<boolean>; onClose: () => void }) {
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
    if (await append(t, skill.name)) {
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
export const tenStep = (ten: Ten, s: TenStep) => `Step ${ten.steps.indexOf(s) + 1} of ${ten.steps.length}${PHONE ? `, ${s === "try" ? "" : "about "}${MINUTES[s]} min` : ""}`;

export function TenStrip({ skill, ten, at, onStep, onStop }: { skill: Skill; ten: Ten; at: TenStep; onStep: (s: TenStep) => void; onStop: () => void }) {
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
