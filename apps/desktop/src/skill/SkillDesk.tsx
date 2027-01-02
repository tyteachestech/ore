import { SkillThenNow } from "../SkillThenNow";
// The Mac's skill page. It opens on its overview (SkillHome.tsx), and the note, the reading, the questions and the tries
// each open from there in full: Esc is always back to it. The note is a set of spreads: its words in a column to read, its
// drawings at the page's width with every label readable, and what belongs to a line (its source, his question, his try)
// beside that line. A click on a drawing steps into it. The note stays laid out under the rest, so it keeps its place.
import * as Tabs from "@radix-ui/react-tabs";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DIAGRAM_OPEN, type DiagramOpened, type NoteEditorHandle } from "../editor/NoteEditor";
import { FindBar, onceFound } from "../Find";
import { useTries, type Sub } from "../Forge";
import { HeadSearch } from "../HeadSearch";
import { toOpenTab } from "../HeadTabs";
import { escTaken, Hint } from "../Hint";
import { Pickaxe, ArrowLeft, Archive, Plus } from "../icons";
import { ImportanceIcon, levelOf } from "../importance";
import { is, isNotes } from "../keys";
import { MoreButton, WithMenu } from "../Menu";
import { clickBelow, copyPart, LinkedFrom, NoteBody, useNotes } from "../Notes";
import { type Tab } from "../ore";
import { questionText, useQuestionDraft, useQuestionEdits, useQuestions } from "../Questions";
import { BadgePicker, Contents, Goal, holdScroll, RecallMarks, StrengthLine, useStats, type Props } from "../SkillPage";
import { SkillName } from "../Skills";
import { focusQuietly, load, save, usable } from "../util";
import { noteParts } from "../../../../packages/core/src/note-parts";
import { citesOf, headingsOf, Margin, plain, wordsOf } from "./Margin";
import { questionActions, QuestionsView } from "./QuestionsView";
import { dropHeld, hold, useHeld } from "../PartRecall";
import { keepListScroll } from "../list-scroll";
import { useSkillRecall } from "./recall-run";
import { cameWords, canRecall, RecallMenu, useRecalls } from "./RecallMenu";
import { latestRecalls } from "../ten-minutes";
import { questionOpened, wantedQuestion } from "./open-question";
import { SkillHome, useSkillOpening } from "./SkillHome";
import { TriesView, tryActions, type TryEntry } from "./TriesView";

import "./skill.css";

const DiagramFocus = lazy(() => import("./DiagramFocus"));

type View = "home" | "note" | "read" | "questions" | "tries";
const NAMES = { home: "", note: "Note", read: "Reading", questions: "Questions", tries: "Tries" } satisfies Record<View, string>;
/** The room a drawing needs beside its text: under this the page is one column of text with drawings across it. */
const WIDE = 1320, TEXT = 480, GAP = 48;

/** What a skill's page shows, and its question, outlive it while he is in a source, so Back returns to them; this lets go. */
export const forgetView = (skill: string | null) => (dropHeld(`tab ${skill}`), dropHeld(`question ${skill}`));
/** It opens on its note: for a link that quotes a line of it. */
export const openOnNote = (skill: string) => hold(`tab ${skill}`, "note");

export function SkillDesk({ skill, sources, search, targets, blocked, onOpen, onQuestion, onMatches, onReview, onOpenSource, onOpenAt, onAdded, onAddSource, onSkillChanged, menu = [], importance, onBringBack, notify, findInNote, onFound, children, shelf, unread, onReviewSkill, sub, onSub, sourceMenu, onRename, drop }: Props) {
  const tries = useTries(skill.id, notify, typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : undefined, skill.color);
  const ref = useMemo(() => ({ skill: skill.id }), [skill.id]);
  const notes = useNotes(ref, notify);
  const loaded = notes.text !== null;
  const text = notes.text ?? "";
  const parts = useMemo(() => noteParts(text), [text]);
  const cites = useMemo(() => citesOf(text, parts), [text, parts]);
  const drawings = useMemo(() => [...text.matchAll(/!\[([^\]]*)\]\([^)]*?([a-z0-9-]+)\.excalidraw\)/g)].map((m) => ({ title: m[1]!.replace(/\|\d+x\d+$/, "") || m[2]!, name: m[2]! })), [text]);
  const stats = useStats(skill.id);
  const recalls = useRecalls(skill.id);
  const lastOf = useMemo(() => latestRecalls(parts, recalls ?? []), [parts, recalls]);
  const qs = useQuestions("skill", skill.id);
  const edits = useQuestionEdits(qs.setQs, notify, qs.writing);

  const [tab, setTab] = useHeld<Exclude<View, "tries">>(`tab ${skill.id}`, "home");
  const first = useSkillOpening(skill, blocked);
  const view: View = sub ? "tries" : tab, home = view === "home";
  // Show from Add opens Reading over a remembered Note, also when this page is already here; his next press on a tab still counts.
  useLayoutEffect(() => {
    if (sources?.reveal) setTab("read");
  }, [sources?.reveal]);
  const [question, setQuestion] = useHeld<string | null>(`question ${skill.id}`, null);
  // Held here, not in the field: leaving Questions while one saves neither loses its words nor finds a blank field on the way back.
  const ask = useQuestionDraft();
  const [since] = useState(() => Date.now());
  const [searching, setSearching] = useState(false);

  const page = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const editor = useRef<NoteEditorHandle>(null);

  /** Another of its pages. The note stays laid out under it, so it is where he left it when he is back. */
  const show = (v: View) => {
    if (v !== "read") (search.set(""), setSearching(false));
    if (v === "tries") return void (sub || onSub("forge"));
    if (sub) onSub(null);
    setTab(v);
  };
  const enterNote = () => {
    const ed = sheet.current?.querySelector<HTMLElement>("[contenteditable='true']"), el = scroller.current;
    if (!ed || !el) return;
    ed.focus({ preventScroll: true });
    // The caret starts in the first block he can see, so the first arrow key moves from where he is reading (F2186).
    const top = el.getBoundingClientRect().top;
    const first = el.scrollTop > 0 && [...ed.querySelectorAll<HTMLElement>(":scope > :is(p, h1, h2, h3, h4)")].find((b) => b.getBoundingClientRect().top >= top);
    if (first) window.getSelection()?.collapse(first, 0);
  };
  /** Back on the overview, at the name he left it by. */
  const toHome = () => {
    show("home");
    requestAnimationFrame(() => {
      const from = page.current?.querySelector<HTMLElement>(`.sh-name[data-to="${NAMES[view]}"]`) ?? page.current?.querySelector<HTMLElement>(".sh-ask");
      if (!from) return;
      focusQuietly(from);
      from.scrollIntoView({ block: "nearest" });
    });
  };
  const toNote = () => (show("note"), requestAnimationFrame(enterNote));
  /** The note opened to read: the arrow keys scroll it, and N or a click is the way into its text. */
  const readNote = () => (show("note"), requestAnimationFrame(() => scroller.current?.focus({ preventScroll: true })));
  /** What a button on the overview opened to write in: its page puts the caret there, once. */
  const [enter, setEnter] = useState<string | null>(null);
  const entered = useCallback(() => setEnter(null), []);
  const [tryEntry, setTryEntry] = useState<TryEntry | null>(null);
  const openQuestion = useCallback((id: string, write = false) => (ask.shut(), setEnter(write ? id : null), setQuestion(id), setTab("questions")), []);
  useEffect(() => {
    const id = wantedQuestion(skill.id);
    if (id) (questionOpened(), openQuestion(id));
  }, [skill.id]);
  const openTry = useCallback((id: string, write = false) => (setTryEntry(write ? { id, to: "write" } : null), onSub(`try:${id}`)), [onSub]);
  const rehearse = (id: string) => (setTryEntry({ id, to: "rehearse" }), onSub(`try:${id}`));

  // Hints on source rows come from the questions still open here.
  useLayoutEffect(() => {
    if (!onMatches) return;
    const m = new Map<string, string[]>();
    for (const q of qs.qs ?? []) if (q.status === "open") for (const x of q.matches) m.set(x.item, [...(m.get(x.item) ?? []), questionText(q)]);
    onMatches(m);
  }, [qs.qs, onMatches]);

  // The note is where it was scrolled the last time he was here.
  const place = `ore.skillnote.scroll.${skill.id}`;
  const restoring = useRef(false);
  useEffect(() => {
    const want = Number(load(place) ?? 0);
    if (!loaded || !scroller.current || !(want > 0) || findInNote) return;
    return holdScroll(scroller.current, want, restoring, "wheel");
  }, [loaded, place]);

  /** The block at the top of the note and how far under the top it sits. A new width (the sidebar hides, the window
   *  resizes) lays out the text and redraws the drawings over it, so for a moment after one it is held there. */
  const anchor = useRef<{ el: HTMLElement; off: number } | null>(null);
  const turning = useRef(0);
  const markAnchor = () => {
    const el = scroller.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const first = el.scrollTop > 0 && [...el.querySelectorAll<HTMLElement>(".skill-note .ProseMirror > *")].find((b) => b.getBoundingClientRect().bottom > top);
    anchor.current = first ? { el: first, off: first.getBoundingClientRect().top - top } : null;
  };
  useLayoutEffect(() => {
    const el = scroller.current, inner = el?.firstElementChild;
    if (!el || !inner) return;
    let w = el.clientWidth;
    const his = () => (turning.current = 0);
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) (w = el.clientWidth, turning.current = performance.now() + 500);
      const a = anchor.current;
      if (performance.now() < turning.current && a?.el.isConnected) el.scrollTop += a.el.getBoundingClientRect().top - el.getBoundingClientRect().top - a.off;
    });
    ro.observe(el);
    ro.observe(inner);
    // Anywhere: a pick in Contents or a link to his line scrolls the note from outside it.
    for (const t of ["wheel", "keydown", "mousedown"]) window.addEventListener(t, his, { passive: true, capture: true });
    return () => (ro.disconnect(), ["wheel", "keydown", "mousedown"].forEach((t) => window.removeEventListener(t, his, true)));
  }, []);

  // Room for a drawing beside its text (a wide window), or none: then it takes the page's width.
  const [beside, setBeside] = useState(0);
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const read = () => setBeside(el.clientWidth >= WIDE ? el.clientWidth - TEXT - GAP : 0);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** The words of the note a place is in, for Contents. */
  const [part, setPart] = useState(0);
  const spy = () => {
    const el = scroller.current;
    if (!el || !sheet.current) return;
    const line = el.getBoundingClientRect().top + 90;
    const hs = headingsOf(sheet.current, parts);
    let at = 0;
    hs.forEach((h, i) => h && h.getBoundingClientRect().top <= line && (at = i));
    // At the foot of the page the last parts can't scroll up to the line: the last one in sight is where he is.
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) hs.forEach((h, i) => h && h.getBoundingClientRect().top < el.getBoundingClientRect().bottom && (at = i));
    setPart(at);
  };
  /** To a part of the note, and to these words in it if they are there: shown for a moment, then only the note. */
  const toPart = (i: number, words?: string) => {
    show("note");
    requestAnimationFrame(() => {
      const box = sheet.current, el = scroller.current;
      const h = box && (headingsOf(box, parts)[i] ?? box.querySelector<HTMLElement>(".ProseMirror"));
      if (!box || !el || !h) return;
      const want = words && plain(words).slice(0, 40);
      const at = want ? [...box.querySelectorAll<HTMLElement>(".ProseMirror :is(li, p)")].findLast((e) => plain(e.textContent ?? "").includes(want)) : undefined;
      const to = at ?? h;
      const y = to.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      el.scrollTo({ top: Math.max(0, y - (at ? el.clientHeight / 2 : 28)) });
      if (at && typeof at.animate === "function") at.animate([{ background: "color-mix(in srgb, var(--question-solid) 26%, transparent)" }, { background: "transparent" }], { duration: 1600, easing: "ease-out", pseudoElement: "::before" });
    });
  };

  // A drawing he opened, and what for.
  const [opened, setOpened] = useState<(DiagramOpened & { start: "look" | "draw" }) | null>(null);
  const forDrawing = useRef(false);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<DiagramOpened>).detail;
      if (!sheet.current?.contains(d.dom)) return;
      setOpened({ ...d, start: forDrawing.current ? "draw" : "look" });
      forDrawing.current = false;
    };
    window.addEventListener(DIAGRAM_OPEN, on);
    return () => window.removeEventListener(DIAGRAM_OPEN, on);
  }, []);
  const drawFrom = (name: string) => {
    const dom = sheet.current?.querySelector<HTMLElement>(`.note-diagram[data-name="${CSS.escape(name)}"]`);
    if (!dom) return;
    forDrawing.current = true;
    dom.scrollIntoView({ block: "center" });
    dom.click();
  };
  /** The part a drawing stands in: the last heading over it. */
  const partOf = (dom: HTMLElement) => {
    const y = dom.getBoundingClientRect().top;
    const hs = sheet.current ? headingsOf(sheet.current, parts) : [];
    return hs.reduce((at, h, i) => (h && h.getBoundingClientRect().top <= y + 4 ? i : at), -1);
  };

  // Recall, its recap, Ten minutes and the Dig, in the note's place.
  const openAt = onOpenAt ?? ((id: string) => onOpenSource(id));
  /** Where the recall that is on was started: it takes that page's place, and waits there if he goes to another. */
  const [recallOn, setRecallOn] = useHeld<"home" | "note">(`recall on ${skill.id}`, "note");
  const recall = useSkillRecall({
    place: opened ? "drawing" : view,
    skill, notes, parts, tries, blocked, readNext: shelf?.toread[0], notify, host: sheet, home: recallOn === "home" ? page : undefined, toPart, onStart: () => (setRecallOn(home ? "home" : "note"), home || show("note")), onNote: toNote,
    tenButton: () => page.current?.querySelector<HTMLElement>(".desk-recall") ?? null, onOpenSource, onOpenAt: openAt, onPassage: onQuestion, onReviewSkill, onRehearse: rehearse,
  });
  const inFocus = view === recallOn && !!recall.view;
  const onNote = view === "note" && !recall.view;

  // Find on the page (⌘F), and a ⌘K match in the note.
  const [find, setFind] = useState({ open: false, query: "", focus: 0, note: false });
  useEffect(() => {
    if (!loaded || !findInNote) return;
    if (view !== "note") return show("note");
    const query = findInNote;
    return onceFound(() => sheet.current, query, () => {
      setFind((f) => ({ open: true, query, focus: f.focus + 1, note: true }));
      onFound();
    });
  }, [loaded, findInNote, view]);

  const inPane = () => [".sh-ask", ".list", ".desk-row[aria-current]", "textarea, button:not([tabindex='-1'])"].map((s) => pane.current?.querySelector<HTMLElement>(s)).find(Boolean);
  const toList = (s: Tab) => (show("read"), sources?.go(s, true));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || opened || inFocus || recall.popup) return;
      if (is(e, "go-toread")) toList("toread");
      else if (is(e, "go-done")) toList("done");
      else if (isNotes(e)) (e.preventDefault(), e.stopPropagation(), toNote());
      else if (e.key === "F6") {
        // Between the bar and what is under it: Tab in the note indents, so it is the way out of it.
        e.preventDefault();
        const bar = page.current?.querySelector<HTMLElement>(".desk-bar");
        if (!bar?.contains(document.activeElement)) bar?.querySelector<HTMLElement>(".desk-home, .skill-name button")?.focus();
        else if (onNote) enterNote();
        else inPane()?.focus({ preventScroll: true });
      }
      else if (is(e, "filter")) (e.preventDefault(), setFind((f) => ({ ...f, open: true, focus: f.focus + 1, note: false })));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  // Esc on any of its pages is back on the overview, once what is open there has had the key. In the note's text Esc
  // selects the block, then lets go of the text, as in the reader: the next one leaves. With the layout: an Esc in the
  // moment a recall is back on screen is the recall's.
  useLayoutEffect(() => {
    if (home) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || blocked || inFocus || escTaken(e)) return; // a recall has its own Esc
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true'], [role='menu'], [role='dialog']") || document.querySelector("[data-radix-popper-content-wrapper]")) return;
      e.preventDefault();
      toHome();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Each opens at its top; the sources, where he left them.
  const pane = useRef<HTMLDivElement>(null);
  const status = sources?.status ?? "toread";
  useLayoutEffect(() => {
    const el = pane.current;
    if (!el) return;
    if (view === "read") return keepListScroll(el, `skill:${skill.id} ${status}`, el.querySelector<HTMLElement>("[id^='row-'][aria-selected='true']"));
    el.scrollTo({ top: 0 });
  }, [view, status, question, sub, inFocus]);

  /** A question's source, at its passage or at one that answers it. */
  const fromQuestion = (id: string, at?: string) => (at?.startsWith("q:") ? openAt(id, at) : at ? onQuestion({ item: id, id: `ann:${at}` }) : onOpenSource(id));
  const lists: [string, string][] = [["toread", "To read"], ["done", "Done"], ...(sources?.archived || status === "archived" ? [["archived", "Archived"] as [string, string]] : [])];
  const empty = loaded && !text.trim();
  const openPart = opened ? partOf(opened.dom) : -1;

  /** The parts, the Dig and the ten minutes, behind one Recall; none when there is nothing to recall yet. */
  const recallMenu = (trigger?: ReactNode) => !canRecall(skill, parts, drawings, recall.onTen, !!text.trim() || !shelf || shelf.toread.length + shelf.finished + shelf.archived > 0) ? null : (
    <RecallMenu
      skill={skill} parts={parts} drawings={drawings} recalls={recalls} onPart={recall.start} trigger={trigger}
      onDrawing={(name) => (show("note"), requestAnimationFrame(() => drawFrom(name)))}
      onWhole={skill.goal ? () => recall.whole("goal") : undefined}
      onTen={recall.onTen}
    />
  );

  return (
    <div className="skill-page desk" data-color={skill.color} data-view={view} ref={page}>
      {find.open && (
        <FindBar
          roots={() => [find.note || onNote ? sheet.current : pane.current]} scope={find.note ? "note" : "page"} within={onNote ? scroller.current : pane.current}
          query={find.query} onQuery={(query) => setFind((f) => ({ ...f, query }))} focus={find.focus}
          onClose={() => {
            setFind((f) => ({ ...f, open: false }));
            const to = [sheet.current?.querySelector<HTMLElement>("[contenteditable='true']"), pane.current?.querySelector<HTMLElement>(".list"), pane.current?.querySelector<HTMLElement>(".desk-row[aria-current]"), page.current?.querySelector<HTMLElement>(".sh-ask, .desk-home")].find(usable);
            if (to) focusQuietly(to);
          }}
        />
      )}
      <WithMenu actions={menu}>
      <header className="desk-bar" data-tauri-drag-region>
        <BadgePicker skill={skill} onChanged={onSkillChanged} notify={notify} />
        <div className="desk-head-row" data-tauri-drag-region>
          <SkillName skill={skill} onRenamed={onSkillChanged} notify={notify} />
          {skill.archived ? (
            <button className="skill-unarchive" onClick={onBringBack}><Archive size={16} aria-hidden="true" />Bring back</button>
          ) : (
            <MoreButton className="skill-importance" label={`Importance: ${levelOf(skill).label}`} hint={`Importance: ${levelOf(skill).label}`} icon={<ImportanceIcon skill={skill} />} actions={importance} align="start" />
          )}
          <span className="fold-fill" />
          {onNote && parts.length > 1 && <Contents parts={parts.map((p) => ({ depth: p.depth, text: plain(p.heading) }))} part={part} onPick={toPart} />}
          {!home && <Hint text={`Add a source to ${skill.name}`} keys="add">
            <button className="icon-btn" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}><Plus size={15} weight="bold" aria-hidden="true" /></button>
          </Hint>}
          {!skill.archived && loaded && !inFocus && !home && (recallMenu() ?? (
            <button className="pill-btn small desk-recall" aria-label="Write what you know" onClick={() => recall.whole("warm")}>Write<span>what you know</span></button>
          ))}
        </div>
        {/* What the skill is for, straight under its name; the icon stands beside the two. */}
        <Goal skill={skill} onChanged={onSkillChanged} notify={notify} />
        <div className="desk-nav" data-tauri-drag-region>
          {!home && <button className="desk-home" onClick={toHome}><ArrowLeft size={15} aria-hidden="true" />Overview</button>}
          {stats && home && <StrengthLine s={stats} />}
        </div>
      </header>
      </WithMenu>
      <div className="desk-body">
        <div
          className="desk-note" ref={scroller} tabIndex={-1} data-away={!onNote || undefined} inert={!onNote} data-beside={beside || undefined}
          onScroll={(e) => {
            if (e.target !== e.currentTarget) return;
            spy();
            if (performance.now() > turning.current) markAnchor();
            if (!restoring.current) save(place, String(Math.round(e.currentTarget.scrollTop)));
          }}
          onMouseDown={clickBelow(editor)}
        >
          <div className="desk-sheet">
            <section className="skill-note" data-tone="note" ref={sheet} data-wide={beside > 0 || undefined}>
              <SkillThenNow pair={stats?.then_now} />
              <NoteBody notes={notes} editorRef={editor} targets={targets} onOpen={onOpen} folds={`skill:${skill.id}`} label="Skill note" placeholder={empty ? "Start writing. Type / for blocks and drawings." : "Type / for blocks, [[ to link."} />
              <LinkedFrom target={ref} onOpen={onOpen} />
              {!skill.archived && <RecallMarks host={sheet} parts={parts} onRecall={recall.start} last={(i) => cameWords(lastOf[i])} />}
              <Margin host={sheet} parts={parts} text={text} tries={tries.ts ?? NONE} questions={qs.qs ?? NONE} onSource={onOpenSource} onTry={openTry} onQuestion={openQuestion} />
            </section>
          </div>
        </div>
        {!onNote && (
          <div className="desk-pane" ref={pane} data-pane={inFocus ? "recall" : view}>
            {inFocus ? <div className="desk-recalling">{recall.view}</div> : home ? (
              <SkillHome
                skill={skill} first={first} toread={shelf?.toread} past={shelf ? shelf.finished + shelf.archived : 0} questions={qs.qs} tries={tries.ts} parts={loaded ? parts : null} written={!empty} since={since} recalls={recalls} blocked={blocked}
                failed={{ sources: !shelf && !!unread, tries: !!tries.error, questions: !!qs.failed, note: !!notes.error }}
                onReview={(short, straight) => onReviewSkill?.(short, first?.id, straight)} onRead={onOpenSource} onReading={() => toList(status as Tab)} onPast={() => toList(shelf?.finished ? "done" : "archived")} onAdd={onAddSource}
                onTry={openTry} onTries={() => show("tries")} onPlan={(t, when) => tries.plan(t, { when })} onQuestion={openQuestion} onQuestions={() => (setQuestion(null), show("questions"))} onAsk={() => (ask.begin(), show("questions"))}
                onNote={readNote} onPart={toPart} onCopy={(i) => copyPart(text, i, notify)} onRecall={skill.archived ? undefined : recall.start} onWrite={skill.archived ? toNote : () => recall.whole("warm")} onRename={onRename} drop={drop}
                recallMenu={!skill.archived && loaded && recallMenu(<Hint text="Recall from memory"><button className="icon-btn desk-recall" aria-label="Recall"><Pickaxe size={16} aria-hidden="true" /></button></Hint>)}
                menus={{ source: (i) => sourceMenu?.(i) ?? [], try: (t) => tryActions(t, tries, notify, onQuestion), question: (q) => questionActions(q, { edits, notify, onSource: fromQuestion }) }}
              />
            ) : view === "read" ? (
              <div className="desk-reading">
                <div className="desk-reading-head">
                  <Tabs.Root value={status} onValueChange={(v) => sources?.go(v as Tab, false)}>
                    <Tabs.List className="side-tabs" aria-label="Sources shown" onFocus={toOpenTab}>
                      {lists.map(([id, name]) => <Tabs.Trigger key={id} value={id}>{name}</Tabs.Trigger>)}
                    </Tabs.List>
                  </Tabs.Root>
                  <span className="fold-fill" />
                  <HeadSearch label="Search sources" value={search.value} onChange={search.set} open={searching} setOpen={setSearching} onKeys={search.keys} />
                  {sources?.details}
                </div>
                {children}
              </div>
            ) : view === "questions" ? (
              <QuestionsView
                skill={skill} qs={qs} edits={edits} parts={parts} cites={cites} noteText={notes.text} append={notes.append} strike={notes.strike} notify={notify}
                open={question} onOpen={setQuestion} asking={!!ask.draft} onAsking={(on) => (on ? ask.begin() : ask.setDraft(null))} ask={ask}
                onSource={fromQuestion}
                onPart={toPart} onReview={onReview} onAdded={onAdded} enter={enter} onEntered={entered} onTry={skill.archived ? undefined : (question, plan) => (setTryEntry({ question, plan }), show("tries"))}
              />
            ) : (
              <TriesView notify={notify} skill={skill} tries={tries} sub={sub} onSub={onSub as (s: Sub) => void} onPassage={onQuestion} onNotYet={toHome} onReview={onReview} enter={tryEntry} onEntered={() => setTryEntry(null)} />
            )}
          </div>
        )}
      </div>
      {opened && (
        <Suspense fallback={null}>
          <DiagramFocus
            key={opened.name} skill={skill.id} opened={opened} start={opened.start} notify={notify} onClose={() => setOpened(null)}
            title={openPart >= 0 ? plain(parts[openPart]!.heading) : drawings.find((d) => d.name === opened.name)?.title ?? skill.name}
            lines={openPart >= 0 ? wordsOf(text, openPart) : []}
          />
        </Suspense>
      )}
      {recall.popup}
    </div>
  );
}
const NONE: never[] = [];
