// The Mac's skill page. The note is a set of spreads: its words in a column to read, its drawings at the page's width
// with every label readable, and what belongs to a line (its source, his question, his try) beside that line. A click on
// a drawing steps into it. Reading, questions and tries are tabs over the same page, and the note keeps its place under
// them, so Esc is always back to the line he left.
import * as Tabs from "@radix-ui/react-tabs";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { askDig, DigPopup, digResult, useDigAsked } from "../Dig";
import { DIAGRAM_OPEN, type DiagramOpened, type NoteEditorHandle } from "../editor/NoteEditor";
import { Formulas } from "../ExerciseText";
import { FindBar, onceFound } from "../Find";
import { Did, planOf, TryLine, useTries, type Sub } from "../Forge";
import { HeadSearch } from "../HeadSearch";
import { toOpenTab } from "../HeadTabs";
import { escTaken, Hint } from "../Hint";
import { Archive, Plus } from "../icons";
import { ImportanceIcon, levelOf } from "../importance";
import { is, isNotes } from "../keys";
import { MoreButton } from "../Menu";
import { clickBelow, LinkedFrom, NoteBody, useNotes } from "../Notes";
import { ore, type PartRecall as Recalled, type Tab } from "../ore";
import { dropHeld, newRun, PartRecall, RecallRecap, useHeld, type RecallRun } from "../PartRecall";
import { questionText, useQuestionEdits, useQuestions } from "../Questions";
import { BadgePicker, Contents, Goal, holdScroll, lastGoalTry, RecallMarks, SkillRecall, StrengthLine, TenStrip, tenStep, useStats, type Props } from "../SkillPage";
import { SkillName } from "../Skills";
import { afterStep, pickPart, planTen, type Ten, type TenStep } from "../ten-minutes";
import { passageText } from "../text";
import { askable, markAsked, useAskable } from "../try-asked";
import { focusQuietly, load, save, usable } from "../util";
import { noteParts } from "../../../../packages/core/src/note-parts";
import { citesOf, headingsOf, Margin, plain, wordsOf } from "./Margin";
import { QuestionsView } from "./QuestionsView";
import { cameWords, RecallMenu, useRecalls } from "./RecallMenu";
import { Strip } from "./Strip";
import { TriesView } from "./TriesView";
import { UseLine } from "./UseLine";
import "./skill.css";

const DiagramFocus = lazy(() => import("./DiagramFocus"));

type View = "note" | "read" | "questions" | "tries";
const VIEWS: [View, string][] = [["note", "Note"], ["read", "Reading"], ["questions", "Questions"], ["tries", "Tries"]];
/** The room a drawing needs beside its text: under this the page is one column of text with drawings across it. */
const WIDE = 1320, TEXT = 480, GAP = 48;

export function SkillDesk({ skill, sources, search, targets, blocked, onOpen, onQuestion, onMatches, onReview, onOpenSource, onOpenAt, onAdded, onAddSource, onSkillChanged, importance, onBringBack, notify, findInNote, onFound, children, shelf, onReviewSkill, sub, onSub }: Props) {
  const tries = useTries(skill.id, notify, typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : undefined);
  const ref = useMemo(() => ({ skill: skill.id }), [skill.id]);
  const notes = useNotes(ref, notify);
  const loaded = notes.text !== null;
  const text = notes.text ?? "";
  const parts = useMemo(() => noteParts(text), [text]);
  const cites = useMemo(() => citesOf(text, parts), [text, parts]);
  const drawings = useMemo(() => [...text.matchAll(/!\[([^\]]*)\]\([^)]*?([a-z0-9-]+)\.excalidraw\)/g)].map((m) => ({ title: m[1]!.replace(/\|\d+x\d+$/, "") || m[2]!, name: m[2]! })), [text]);
  const stats = useStats(skill.id);
  const recalls = useRecalls(skill.id);
  const qs = useQuestions("skill", skill.id);
  const edits = useQuestionEdits(qs.setQs, notify, qs.writing);

  const [tab, setTab] = useState<Exclude<View, "tries">>("note");
  const view: View = sub ? "tries" : tab;
  const [question, setQuestion] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [searching, setSearching] = useState(false);

  const page = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const editor = useRef<NoteEditorHandle>(null);

  /** Another tab. The note stays laid out under it, so it is where he left it when he is back. */
  const show = (v: View) => {
    if (v !== "read") (search.set(""), setSearching(false));
    if (v === "tries") return void (sub || onSub("forge"));
    if (sub) onSub(null);
    setTab(v);
  };
  const toNote = () => {
    show("note");
    requestAnimationFrame(() => {
      const ed = sheet.current?.querySelector<HTMLElement>("[contenteditable='true']");
      ed?.focus({ preventScroll: true });
    });
  };
  const openQuestion = useCallback((id: string) => (setAsking(false), setQuestion(id), setTab("questions")), []);
  const openTry = useCallback((id: string) => onSub(`try:${id}`), [onSub]);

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
    let at = 0;
    headingsOf(sheet.current, parts).forEach((h, i) => h && h.getBoundingClientRect().top <= line && (at = i));
    setPart(at);
  };
  /** To a part of the note, and to these words in it if they are there: shown for a moment, then only the note. */
  const toPart = (i: number, words?: string) => {
    show("note");
    requestAnimationFrame(() => {
      const box = sheet.current, el = scroller.current;
      const h = box && headingsOf(box, parts)[i];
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

  // Recall, its recap, Ten minutes and the Dig: as they were, in the note's place.
  const [recalling, setRecalling] = useState<"warm" | "goal" | null>(() => (digResult(skill.id) ? "goal" : null));
  const [partAt, setPartAt] = useHeld<number | null>(`${skill.id} part`, null);
  const [run, setRun] = useHeld<RecallRun>(`${skill.id} run`, newRun);
  const [recap, setRecap] = useHeld(`${skill.id} recap`, false);
  const [ten, setTen] = useHeld<Ten | null>(`${skill.id} ten`, null);
  const [reading, setReading] = useState(false);
  const [round, setRound] = useState(0);
  const digAsked = useDigAsked();
  useEffect(() => {
    if (!digAsked) return;
    askDig(null);
    if (digAsked === skill.id && skill.goal) setRecalling("goal");
  }, [digAsked, skill.id, skill.goal]);
  const [warmUp, setWarmUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (warmUp === null && notes.text !== null) setWarmUp(notes.text === "");
  }, [warmUp, notes.text]);
  const append = useCallback(async (t: string, heading: string) => {
    const ok = await notes.append(t, heading);
    if (ok) setWarmUp(false);
    return ok;
  }, [notes]);
  const startPart = (i: number) => (dropHeld(`${skill.id} `), setRecap(false), setRun(newRun()), show("note"), setPartAt(i));
  const nextPart = (i: number) => parts.findIndex((p, j) => j > i && p.lines.length > 0);
  const leavePart = (i: number) => dropHeld(`${skill.id} ${i} `);
  const endRecall = (i: number) => {
    leavePart(i);
    setPartAt(null);
    requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>(`.part-recall-mark[data-part="${i}"]`)?.focus({ preventScroll: true }));
  };
  const nowTry = tries.ts?.find((t) => t.active);
  const askTry = useAskable(nowTry);
  useEffect(() => void (ten?.at === "try" && nowTry && markAsked(nowTry.id)), [ten?.at, nowTry?.id]);
  const canTen = !skill.archived && (pickPart(parts, []) !== null || askTry || !!ten);
  const startTen = async () => {
    const list = await ore<Recalled[]>("recall-part", skill.id, "--list").catch(() => []);
    const plan = planTen(pickPart(parts, list), !!nowTry && askable(nowTry));
    if (!plan) return notify("Nothing for Ten minutes yet: your try was asked about lately, and the note has no part to recall.", "info");
    dropHeld(`${skill.id} `);
    setPartAt(null);
    setRecap(false);
    setRun(newRun());
    show("note");
    setTen(plan);
  };
  const stopTen = () => {
    if (ten?.part != null) leavePart(ten.part);
    setTen(null);
    setReading(false);
    requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(".desk-recall")?.focus());
  };
  const tenTo = (at: TenStep) => {
    if (ten?.part != null && at !== "read") leavePart(ten.part);
    setReading(false);
    if (at === "recall") setRound((r) => r + 1);
    setTen((t) => t && { ...t, at });
  };
  const openAt = onOpenAt ?? ((id: string) => onOpenSource(id));
  const focusView = ten ? (
    <>
      <TenStrip skill={skill} ten={ten} at={ten.at === "recall" && reading ? "read" : ten.at} onStep={tenTo} onStop={stopTen} />
      {ten.at === "recall" && ten.part !== null && parts[ten.part] ? (
        <PartRecall
          key={`ten ${ten.part} ${round}`} skill={skill} part={parts[ten.part]!.heading} lines={parts[ten.part]!.lines} at={ten.part} blocked={blocked}
          add={(t, h, at) => notes.append(t, h, at)} onRun={setRun} onOpenAt={openAt} onNext={() => {}} onRecap={() => tenTo("recap")} onClose={stopTen}
          ten={{ step: (s) => `${tenStep(ten, s)} · `, onward: afterStep(ten, "recall") === "try" ? "Next: your try" : "Next: the recap", go: () => tenTo(afterStep(ten, "recall")), onPhase: setReading }}
        />
      ) : ten.at === "try" && nowTry ? (
        <section className="part-recall ten-try" aria-labelledby="part-recall-title">
          <p className="eyebrow">{tenStep(ten, "try")} · Your try</p>
          <h2 id="part-recall-title"><TryLine t={nowTry} /></h2>
          {nowTry.when && <p className="quiet">{nowTry.when}</p>}
          {!nowTry.point && planOf(nowTry) && <p className="quiet">“<Formulas text={passageText(nowTry.exact, true)} />”</p>}
          <p className="part-ask">Did you try it since last time? How did it go?</p>
          <Did
            key={nowTry.id} t={nowTry} skip="Not yet, go on" onClose={() => tenTo("recap")} onEscape={stopTen}
            onSave={async (t, mine) => {
              const ok = await tries.did(nowTry, t, mine);
              if (ok) setRun((r) => ({ ...r, tried: t }));
              return ok;
            }}
          />
        </section>
      ) : (
        <RecallRecap
          ten skill={skill} run={run} readNext={shelf?.toread[0]} onClose={stopTen}
          onDig={skill.goal ? () => (setTen(null), setRecalling("goal")) : undefined}
          onReview={onReviewSkill && (() => (setTen(null), onReviewSkill()))}
          onOpenSource={(id) => (setTen(null), onOpenSource(id))}
        />
      )}
    </>
  ) : recap ? (
    <RecallRecap
      skill={skill} run={run} readNext={shelf?.toread[0]} onClose={() => (setRecap(false), toNote())}
      onDig={skill.goal ? () => (setRecap(false), setRecalling("goal")) : undefined}
      onReview={onReviewSkill && (() => (setRecap(false), onReviewSkill()))}
      onOpenSource={(id) => (setRecap(false), onOpenSource(id))}
    />
  ) : partAt !== null && parts[partAt] ? (
    <PartRecall
      key={partAt} skill={skill} part={parts[partAt].heading} lines={parts[partAt].lines} at={partAt} blocked={blocked}
      next={nextPart(partAt) >= 0 ? parts[nextPart(partAt)]!.heading : undefined}
      add={(t, h, at) => notes.append(t, h, at)} onRun={setRun} onOpenAt={openAt}
      onRecap={() => (leavePart(partAt), setPartAt(null), setRecap(true))}
      onNext={() => (leavePart(partAt), setPartAt(nextPart(partAt)))}
      onClose={() => endRecall(partAt)}
    />
  ) : null;
  const inFocus = view === "note" && !!focusView;
  const onNote = view === "note" && !focusView;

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

  const toList = (s: Tab) => (show("read"), sources?.go(s, true));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || recalling || opened || partAt !== null || recap || ten) return;
      if (is(e, "go-toread")) toList("toread");
      else if (is(e, "go-done")) toList("done");
      else if (isNotes(e)) (e.preventDefault(), e.stopPropagation(), toNote());
      else if (is(e, "filter")) (e.preventDefault(), setFind((f) => ({ ...f, open: true, focus: f.focus + 1, note: false })));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  // Esc on any other tab is back on the note, once what is open in it has had the key.
  useEffect(() => {
    if (view === "note") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || blocked || escTaken(e)) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true'], [role='menu'], [role='dialog']") || document.querySelector("[data-radix-popper-content-wrapper]")) return;
      e.preventDefault();
      toNote();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // A tab opens at its top.
  const pane = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void pane.current?.scrollTo({ top: 0 }), [view, question, sub, inFocus]);

  const status = sources?.status ?? "toread";
  const lists: [string, string][] = [["toread", "To read"], ["done", "Done"], ...(sources?.archived || status === "archived" ? [["archived", "Archived"] as [string, string]] : [])];
  const empty = loaded && !text.trim();
  const openPart = opened ? partOf(opened.dom) : -1;

  return (
    <div className="skill-page desk" data-color={skill.color} data-view={view} ref={page}>
      {find.open && (
        <FindBar
          roots={() => [find.note || onNote ? sheet.current : pane.current]} scope={find.note ? "note" : "page"} within={onNote ? scroller.current : pane.current}
          query={find.query} onQuery={(query) => setFind((f) => ({ ...f, query }))} focus={find.focus}
          onClose={() => {
            setFind((f) => ({ ...f, open: false }));
            const to = [sheet.current?.querySelector<HTMLElement>("[contenteditable='true']"), pane.current?.querySelector<HTMLElement>(".list")].find(usable);
            if (to) focusQuietly(to);
          }}
        />
      )}
      <header className="desk-bar" data-tauri-drag-region>
        <BadgePicker size={34} skill={skill} k={stats?.strength} onChanged={onSkillChanged} notify={notify} />
        <SkillName skill={skill} onRenamed={onSkillChanged} notify={notify} />
        {skill.archived ? (
          <button className="skill-unarchive" onClick={onBringBack}><Archive size={16} aria-hidden="true" />Bring back</button>
        ) : (
          <MoreButton className="skill-importance" label={`Importance: ${levelOf(skill).label}`} hint={`Importance: ${levelOf(skill).label}`} icon={<ImportanceIcon skill={skill} />} actions={importance} align="start" />
        )}
        <Tabs.Root value={view} onValueChange={(v) => show(v as View)} className="desk-tabs">
          <Tabs.List className="side-tabs" aria-label={`${skill.name} views`} onFocus={toOpenTab}>
            {VIEWS.map(([id, name]) => <Tabs.Trigger key={id} value={id}>{name}</Tabs.Trigger>)}
          </Tabs.List>
        </Tabs.Root>
        <span className="fold-fill" />
        {onNote && parts.length > 1 && <Contents parts={parts.map((p) => ({ depth: p.depth, text: plain(p.heading) }))} part={part} onPick={toPart} />}
        <Hint text={`Add a source to ${skill.name}`} keys="add">
          <button className="icon-btn" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}><Plus size={15} weight="bold" aria-hidden="true" /></button>
        </Hint>
        {!skill.archived && loaded && !inFocus && (empty ? (
          <button className="pill-btn small desk-recall" onClick={() => setRecalling("warm")}>Write what you know</button>
        ) : (
          <RecallMenu
            skill={skill} parts={parts} drawings={drawings} recalls={recalls} onPart={startPart}
            onDrawing={(name) => (show("note"), requestAnimationFrame(() => drawFrom(name)))}
            onWhole={skill.goal ? () => setRecalling("goal") : undefined}
            onTen={canTen ? () => void startTen() : undefined}
          />
        ))}
      </header>
      <div className="desk-body">
        <div
          className="desk-note" ref={scroller} data-away={!onNote || undefined} inert={!onNote} data-beside={beside || undefined}
          onScroll={(e) => {
            if (e.target !== e.currentTarget) return;
            spy();
            if (!restoring.current) save(place, String(Math.round(e.currentTarget.scrollTop)));
          }}
          onMouseDown={clickBelow(editor)}
        >
          <div className="desk-sheet">
            <div className="desk-goal" onMouseDown={(e) => e.stopPropagation()}>
              <Goal skill={skill} lastTry={lastGoalTry(parts)} onChanged={onSkillChanged} notify={notify} tools={null} />
              {stats && stats.strength.solid + stats.strength.growing + stats.strength.new > 0 && <StrengthLine s={stats} skill={skill} onReview={onReviewSkill} />}
              <UseLine tries={tries.ts} onTry={openTry} />
            </div>
            <div onMouseDown={(e) => e.stopPropagation()}>
              <Strip
                toread={shelf?.toread} tries={tries.ts} questions={qs.qs}
                onRead={onOpenSource} onAdd={onAddSource} onTry={openTry} onTries={() => show("tries")} onQuestion={openQuestion}
                onAsk={() => (setAsking(true), show("questions"))}
              />
            </div>
            <section className="skill-note" data-tone="note" ref={sheet} data-wide={beside > 0 || undefined}>
              <NoteBody notes={notes} editorRef={editor} targets={targets} onOpen={onOpen} folds={`skill:${skill.id}`} label="Skill note" placeholder={empty ? "Start writing. Type / for blocks and drawings." : "Type / for blocks, [[ to link."} />
              <LinkedFrom target={ref} onOpen={onOpen} />
              {!skill.archived && <RecallMarks host={sheet} parts={parts} onRecall={startPart} last={(i) => cameWords(recalls.get(parts[i]?.heading ?? ""))} />}
              <Margin host={sheet} parts={parts} text={text} tries={tries.ts ?? NONE} questions={qs.qs ?? NONE} onSource={onOpenSource} onTry={openTry} onQuestion={openQuestion} />
            </section>
          </div>
        </div>
        {!onNote && (
          <div className="desk-pane" ref={pane} data-pane={inFocus ? "recall" : view}>
            {inFocus ? <div className="desk-recalling">{focusView}</div> : view === "read" ? (
              <div className="desk-reading">
                <div className="desk-reading-head">
                  <Tabs.Root value={status} onValueChange={(v) => sources?.go(v as Tab)}>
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
                skill={skill} qs={qs} edits={edits} parts={parts} cites={cites} noteText={text} append={notes.append} strike={notes.strike} notify={notify}
                open={question} onOpen={setQuestion} asking={asking} onAsking={setAsking}
                onSource={(id, at) => (at?.startsWith("q:") ? openAt(id, at) : at ? onQuestion({ item: id, id: `ann:${at}` }) : onOpenSource(id))}
                onPart={toPart} onReview={onReview} onAdded={onAdded}
              />
            ) : (
              <TriesView skill={skill} tries={tries} sub={sub} onSub={onSub as (s: Sub) => void} onPassage={onQuestion} onNotYet={toNote} />
            )}
          </div>
        )}
      </div>
      {opened && (
        <Suspense fallback={null}>
          <DiagramFocus
            key={opened.name} skill={skill.id} opened={opened} start={opened.start} notify={notify} onClose={() => setOpened(null)}
            title={openPart >= 0 ? plain(parts[openPart]!.heading) : drawings.find((d) => d.name === opened.name)?.title ?? skill.name}
            lines={openPart >= 0 ? wordsOf(text, parts, openPart) : []}
          />
        </Suspense>
      )}
      {recalling === "warm" && <SkillRecall skill={skill} blocked={blocked} append={append} onClose={() => setRecalling(null)} />}
      {recalling === "goal" && skill.goal && <DigPopup skill={skill} blocked={blocked} append={append} notify={notify} onPassage={onQuestion} onClose={() => setRecalling(null)} />}
    </div>
  );
}
const NONE: never[] = [];
