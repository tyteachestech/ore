import { SkillThenNow } from "./SkillThenNow";
import { ArrowLeft, Archive, ListBullets, Pickaxe, Plus, X } from "./icons";
import { createPortal } from "react-dom";
import { PhoneSheet } from "./phone/PhoneSheet";
import { HeadSearch } from "./HeadSearch";
import { ImportanceIcon, levelOf } from "./importance";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Grow } from "./Grow";
import type { LinkTarget, NoteEditorHandle } from "./editor/NoteEditor";
import * as Popover from "@radix-ui/react-popover";
import { focusFilter, hasIcon, IconPicker, SkillIcon } from "./IconPicker";
import { is, isNotes, label, useKeymap, keepKeysIn } from "./keys";
import { copyPart, LinkedFrom, NoteBody, useNotes } from "./Notes";
import { FindBar, onceFound } from "./Find";
import { escTaken, Hint } from "./Hint";
import { MoreButton, useTapCloses, type MenuAction } from "./Menu";
import { wordsFit } from "./fit-words";
import { questionOpened, wantedQuestion } from "./skill/open-question";
import { ShownCounts, ShownLine } from "./Shown";
import { change, valueChange } from "./change";
import { ore, opt, PHONE, type Item, type Question, type Skill, type SkillStats, type Tab } from "./ore";
import type { Straight } from "./review-drafts";
import { useQuestionDraft, questionText, useQuestionEdits, useQuestions } from "./Questions";
import { SkillChip, SkillName, SkillSaid } from "./Skills";
import { focusQuietly, kept, load, save, usable, useFocusBack, useFocusWhileMounted, useLibraryChanges, type Notify } from "./util";
import { Trap } from "./Trap";
import { useTries, type Sub } from "./Forge";
import { MINUTES, type Ten, type TenStep } from "./ten-minutes";
import { noteParts, type NotePart } from "../../../packages/core/src/note-parts";
import { store } from "./store";
import { SkillDesk } from "./skill/SkillDesk";
import { citesOf, headingsOf, plain } from "./skill/Margin";
import { questionActions, QuestionsView } from "./skill/QuestionsView";
import { useSkillRecall } from "./skill/recall-run";
import { cameWords, canRecall, RecallMenu, useRecalls } from "./skill/RecallMenu";
import { latestRecalls } from "./ten-minutes";
import { toFirstRow } from "./skill/rows";
import type { SkillDrop } from "./SkillDrops";
import { SkillHome, useSkillOpening } from "./skill/SkillHome";
import { TriesView, tryActions, type TryEntry } from "./skill/TriesView";

import { useDrawingFocus } from "./skill/useDrawingFocus";

export type Props = {
  skill: Skill;
  /** The Mac's page tabs beside Note (D437): which list of sources shows, whether Archived has any, how to change it, and the rows' details menu. */
  sources?: { status: string; reveal?: string | null; archived: boolean; go: (s: Tab, focusList?: boolean) => void; details: ReactNode };
  /** A source's menu, as its row in the lists has it, and Rename… typed on its cover. */
  sourceMenu?: (i: Item) => MenuAction[];
  onRename?: (i: Item, title: string) => Promise<boolean>;
  /** The Mac's: a cover dragged onto a sidebar skill. */
  drop?: SkillDrop;
  /** The sources' search (D203): what is typed narrows the list below; `keys` moves from the field into the rows. */
  search: { value: string; set: (v: string, input?: InputEvent) => void; keys: (e: ReactKeyboardEvent<HTMLInputElement>) => void };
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
  /** What the sidebar offers for this skill, on a right-click of its name here too. */
  menu?: MenuAction[];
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
  /** The sources could not be read: the row of three says so. */
  unread?: boolean;
  /** Review only this skill's exercises. `short`: two minutes; `first`: opening on the one its overview asks; `straight`:
   *  he pressed that question itself. */
  onReviewSkill?: (short?: boolean, first?: string, straight?: Straight) => void;
  /** Where the page is (D322): itself, its Tries or one try's page, and on the iPhone its note. */
  sub: Sub;
  onSub: (s: Sub) => void;
  /** The iPhone: the overview is the page; the note opens over it, Sources and Questions as sheets, and the note's
   *  parts from the bar's Contents. `bar` is
   *  the slot in the screen's top bar where Contents goes; `covered`, another screen or sheet is over the page
   *  (a source opened from Sources, Add): its sheet goes while it is, and is back with Back. */
  phone?: { bar: HTMLElement | null; onCloseReading?: () => void; covered?: boolean };
};


/** A skill's page (D46): one overview of what waits in it, Mac and iPhone (skill/SkillHome.tsx), from which its note, reading,
 *  questions (D47) and tries each open in full. */
export function SkillPage(p: Props) {
  return p.phone ? <PhoneSkillPage {...p} phone={p.phone} /> : <SkillDesk {...p} />;
}

function PhoneSkillPage({ skill, sources, search, targets, blocked, onOpen, onQuestion, onMatches, onReview, onOpenSource, onOpenAt, onAdded, onAddSource, onSkillChanged, importance, onBringBack, notify, findInNote, onFound, children, shelf, unread, onReviewSkill, phone, sub, onSub, sourceMenu, onRename }: Props & { phone: NonNullable<Props["phone"]> }) {
  const tries = useTries(skill.id, notify, typeof sub === "string" && sub.startsWith("try:") ? sub.slice(4) : undefined, skill.color);
  const ref = useMemo(() => ({ skill: skill.id }), [skill.id]);
  const notes = useNotes(ref, notify);
  /** The note is open over the overview. */
  const onNote = sub === "note";
  /** On his way to a part of the note. */
  const going = useRef(false);
  // The note column keeps where it was scrolled, like the reader (back from a source, or a relaunch).
  const noteCol = useRef<HTMLDivElement>(null);
  const noteScroll = `ore.skillnote.scroll.${skill.id}`;
  const loaded = notes.text !== null;
  /** True while the saved place is being put back: those scrolls aren't his. */
  const restoring = useRef(false);
  /** The note is on screen at its own place: until then, where it is scrolled isn't his to save. */
  const placed = useRef(false);
  useEffect(() => {
    if (!onNote) placed.current = false;
    if (!onNote || !loaded) return;
    placed.current = true;
    // The screen scrolls the note (D438).
    const el = pageRef.current?.closest<HTMLElement>(".phone-page");
    const want = Number(load(noteScroll) ?? 0);
    // A ⌘K match, or a part he pressed, decides where the note is instead.
    if (!el || !(want > 0) || findInNote || going.current) return;
    return holdScroll(el, want, restoring, "touchstart");
  }, [onNote, loaded, noteScroll]);
  const editor = useRef<NoteEditorHandle>(null);
  // The iPhone's sheets: one open at a time, at its medium height first.
  const [sheet, setSheetState] = useState<"sources" | "questions" | "contents" | null>(() => (wantedQuestion(skill.id) ? "questions" : null));
  const [large, setLarge] = useState(false);
  const setSheet = (s: typeof sheet) => (setLarge(false), setSheetState(s));
  /** The sheet on screen: none while a screen it led to is over the page; back with Back, as he left it. */
  const onTop = phone.covered ? null : sheet;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || recall.busy) return;
      if (isNotes(e)) {
        e.preventDefault();
        openNote(() => editor.current?.focus());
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
  // Tries, or a try, he reopens the app on takes the keys. The same wrapper
  // stays mounted when another device removes the plan under the caret.
  const subRef = useRef<HTMLDivElement>(null);
  const onSubPage = !!sub && !onNote && (sub === "forge" || !!tries.ts);
  useEffect(() => {
    if (onSubPage && document.activeElement === document.body) subRef.current?.focus({ preventScroll: true });
  }, [onSubPage, tries.open?.id]);
  /** `note`: opened by ⌘K on a match in the skill note, so it searches only there. */
  const [find, setFind] = useState({ open: false, query: "", focus: 0, note: false });
  useEffect(() => {
    if (!onNote && find.note) setFind((f) => ({ ...f, open: false, note: false, query: "" }));
    if (!loaded || !findInNote) return;
    if (!onNote) return onSub("note");
    const query = findInNote;
    return onceFound(() => noteCol.current, query, () => {
      setFind((f) => ({ open: true, query, focus: f.focus + 1, note: true }));
      onFound();
    });
  }, [loaded, findInNote, onNote]);
  // His questions, one open over the note at a time (skill/QuestionsView.tsx).
  const qs = useQuestions("skill", skill.id);
  const edits = useQuestionEdits(qs.setQs, notify, qs.writing);
  /** The try I used it on the overview opened: it is ready to write up. */
  const [enter, setEnter] = useState<TryEntry | null>(null);
  const [question, setQuestion] = useState<string | null>(() => wantedQuestion(skill.id));
  useEffect(questionOpened, []);
  // Held here, not in the field: a sheet closed while one saves neither loses its words nor opens on a blank field next time.
  const ask = useQuestionDraft();
  const [asked, setAsked] = useState({ query: "", open: false });
  const askSheet = (id: string | null, asks = false) => (setQuestion(id), (asks ? ask.begin() : ask.shut()), setAsked({ query: "", open: false }), setSheetState("questions"), setLarge(id !== null));
  const recalls = useRecalls(skill.id);
  const [since] = useState(() => Date.now());
  useLayoutEffect(() => {
    if (!onMatches) return;
    const m = new Map<string, string[]>();
    for (const q of qs.qs ?? []) if (q.status === "open") for (const x of q.matches) m.set(x.item, [...(m.get(x.item) ?? []), questionText(q)]);
    onMatches(m);
  }, [qs.qs, onMatches]);
  // Only the note's own headings count, in the same order as Recall (F2183).
  const noteParts_ = useMemo(() => noteParts(notes.text ?? ""), [notes.text]);
  const pinned = useRef(0);
  const [part, setPart] = useState(0);
  const spy = (el: HTMLElement) => {
    if (pinned.current && Date.now() - pinned.current < 400) return;
    pinned.current = 0;
    const hs = headingsOf(el, noteParts_);
    const top = 86;
    let at = 0;
    hs.forEach((h, i) => { if (h && h.getBoundingClientRect().top <= top) at = i; });
    // At the foot of the page the last parts can't scroll up to the line: the last one in sight is where he is.
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) hs.forEach((h, i) => { if (h && h.getBoundingClientRect().top < el.getBoundingClientRect().bottom) at = Math.max(at, i); });
    setPart(at);
  };
  useEffect(() => {
    const el = pageRef.current?.closest<HTMLElement>(".phone-page");
    if (!el) return;
    const on = () => {
      if (!onNote) return void (sub || restoring.current || (homeAt.current = el.scrollTop));
      spy(el);
      if (placed.current && !restoring.current) save(noteScroll, String(Math.round(el.scrollTop)));
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [noteScroll, sub, noteParts_]);
  /** Where the overview was scrolled, for Back from the note or a try; each of those opens at its top. */
  const homeAt = useRef(0);
  useLayoutEffect(() => {
    const el = (pageRef.current ?? subRef.current)?.closest<HTMLElement>(".phone-page");
    if (!el) return;
    // The overview is drawn over some frames, so it may not be tall enough yet.
    if (!sub && homeAt.current > 0) return holdScroll(el, homeAt.current, restoring, "touchstart");
    el.scrollTop = 0;
  }, [sub]);
  const lastOf = useMemo(() => latestRecalls(noteParts_, recalls ?? []), [noteParts_, recalls]);
  const parts = useMemo(() => noteParts_.map((p) => ({ depth: p.depth, text: plain(p.heading) })), [noteParts_]);
  const headings = () => noteCol.current && headingsOf(noteCol.current, noteParts_);
  /** Opens the note, then does this once its words are drawn (its editor is made over some frames). */
  const openNote = (then: () => void, target?: number) => {
    if (onNote) return then();
    going.current = true;
    onSub("note");
    const end = performance.now() + 3000;
    const wait = () => {
      const drawn = editor.current && (target === undefined ? !noteParts_.length || headings()?.some(Boolean) : headings()?.[target]);
      if (!drawn && performance.now() < end) return void requestAnimationFrame(wait);
      then();
      going.current = false;
    };
    requestAnimationFrame(wait);
  };
  const toPart = (i: number) => openNote(() => {
    const h = headings()?.[i];
    if (!h) return;
    pinned.current = Date.now();
    setPart(i);
    h.scrollIntoView({ block: "start" });
  }, i);
  const cites = useMemo(() => citesOf(notes.text ?? "", noteParts_), [notes.text, noteParts_]);
  const tenBtn = useRef<HTMLButtonElement>(null);
  const recall = useSkillRecall({
    place: phone.covered ? "covered" : sheet ?? sub,
    skill, notes, parts: noteParts_, tries, blocked, readNext: shelf?.toread[0], notify, host: noteCol, home: onNote ? undefined : pageRef,
    toPart, tenButton: () => tenBtn.current, onOpenSource, onOpenAt, onPassage: onQuestion, onReviewSkill, onRehearse: (id) => (setEnter({ id, to: "rehearse" }), onSub(`try:${id}`)),
  });
  const drawing = useDrawingFocus(noteCol, skill, noteParts_, notes.text ?? "", notify);
  /** To these words in a part of the note, shown for a moment: where an answer went. */
  const toLine = (i: number, words?: string) => openNote(() => {
    const want = words && plain(words).slice(0, 40);
    const at = want ? [...(noteCol.current?.querySelectorAll<HTMLElement>(".ProseMirror :is(li, p)") ?? [])].findLast((e) => plain(e.textContent ?? "").includes(want)) : undefined;
    if (!at) return toPart(i);
    at.scrollIntoView({ block: "center" });
    at.animate?.([{ background: "color-mix(in srgb, var(--question-solid) 34%, transparent)" }, { background: "transparent" }], { duration: 1800, easing: "ease-out" });
  });
  const shown = tries.open;
  const first = useSkillOpening(skill, blocked || !!phone.covered);
  const fromQuestion = (id: string, at?: string) => (at?.startsWith("q:") ? (onOpenAt ?? onOpenSource)(id, at) : at ? onQuestion({ item: id, id: `ann:${at}` }) : onOpenSource(id));
  // A try's page, or Tries: also for a try that is gone (removed, or a link from before), once the tries are read.
  if (onSubPage)
    return (
      <div className="skill-page sub" data-color={skill.color} ref={subRef} tabIndex={-1}>
        <TriesView notify={notify} one={!!shown} skill={skill} tries={tries} sub={sub} onSub={onSub as (s: Sub) => void} onPassage={onQuestion} onNotYet={() => onSub(null)} onReview={onReview} enter={enter} onEntered={() => setEnter(null)} />
      </div>
    );
  const canMenu = !skill.archived && canRecall(skill, noteParts_, [], recall.onTen, !!notes.text?.trim() || !shelf || shelf.toread.length + shelf.finished + shelf.archived > 0);
  const recallMenu = (trigger: ReactNode) => (
    <RecallMenu
      skill={skill} parts={noteParts_} drawings={[]} recalls={recalls} onPart={recall.start}
      onWhole={skill.goal ? () => recall.whole("goal") : undefined} onTen={recall.onTen} trigger={trigger}
    />
  );
  return (
    <div
      className="skill-page pocket" data-note={onNote || undefined}
      data-color={skill.color}
      ref={pageRef}
    >
      {find.open && (onNote || !find.note) && (
        <FindBar
          roots={() => [find.note ? noteCol.current : pageRef.current]}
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
            const to = [note ? noteCol.current?.querySelector<HTMLElement>("[contenteditable='true']") : null, page?.querySelector<HTMLElement>(".list"), page?.querySelector<HTMLElement>("h1.skill-name button")].find(usable);
            if (to) focusQuietly(to);
          }}
        />
      )}
      {!onNote && <header className="skill-hero">
        <BadgePicker skill={skill} onChanged={onSkillChanged} notify={notify} />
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
        {/* What the skill is for, straight under its name, then what he has shown. */}
        <Goal skill={skill} onChanged={onSkillChanged} notify={notify} />
        {stats && <StrengthLine s={stats} />}
      </header>}
      <>
          {!onNote ? (
            <SkillHome
              skill={skill} first={first} toread={shelf?.toread} past={shelf ? shelf.finished + shelf.archived : 0} questions={qs.qs} tries={tries.ts} parts={loaded ? noteParts_ : null} written={!!notes.text?.trim()} since={since} recalls={recalls} blocked={blocked}
              failed={{ sources: !shelf && !!unread, tries: !!tries.error, questions: !!qs.failed, note: !!notes.error }}
              onReview={(short, straight) => onReviewSkill?.(short, first?.id, straight)} onRead={onOpenSource} onReading={() => setSheet("sources")} onPast={() => (sources?.go(shelf?.finished ? "done" : "archived"), setSheet("sources"))} onAdd={onAddSource}
              onTry={(id, write) => (setEnter(write ? { id, to: "write" } : null), onSub(`try:${id}`))} onPlan={(t, when) => tries.plan(t, { when })} onTries={() => onSub("forge")} onQuestion={(id) => askSheet(id)} onQuestions={() => askSheet(null)} onAsk={() => askSheet(null, true)}
              onNote={() => onSub("note")} onPart={toPart} onCopy={(i) => copyPart(notes.text ?? "", i, notify)} onRecall={skill.archived ? undefined : recall.start} onWrite={skill.archived ? () => onSub("note") : () => recall.whole("warm")} onRename={onRename}
              recallMenu={canMenu && loaded && recallMenu(<button ref={tenBtn} className="icon-btn" aria-label="Recall"><Pickaxe size={18} aria-hidden="true" /></button>)}
              menus={{ source: (i) => sourceMenu?.(i) ?? [], try: (t) => tryActions(t, tries, notify, onQuestion), question: (q) => questionActions(q, { edits, notify, onSource: fromQuestion }) }}
            />
          ) : <>
          {/* Read and written in place, as in Apple Notes. */}
          <section className="skill-note phone-skill-note" data-tone="note" aria-label="Note" ref={noteCol}>
            <SkillThenNow pair={stats?.then_now} />
            {recall.warmUp && (
              <div className="warm-up">
                <b>What do you already know about <SkillSaid skill={skill} />?</b>
                <button className="warm-start" onClick={() => recall.whole("warm")}>Start</button>
              </div>
            )}
            <NoteBody notes={notes} editorRef={editor} targets={targets} onOpen={onOpen} folds={`skill:${skill.id}`} label="Skill note" placeholder={notes.text === "" ? "Or just start writing" : "Start writing"} />
            <LinkedFrom target={ref} onOpen={onOpen} />
            {!skill.archived && <RecallMarks host={noteCol} parts={noteParts_} onRecall={recall.start} last={(i) => cameWords(lastOf[i])} />}
          </section>
          {drawing}
          {phone.bar && parts.length > 1 && createPortal(
            <button className="phone-icon" aria-label="Contents" onClick={() => setSheet("contents")}>
              <ListBullets size={18} aria-hidden="true" />
            </button>,
            phone.bar,
          )}
          {canMenu && (
            // Under his thumb, over the note.
            <nav className="phone-skill-tools" aria-label={`${skill.name} tools`}>{recallMenu(<button ref={tenBtn}><Pickaxe size={20} aria-hidden="true" />Recall</button>)}</nav>
          )}
          </>}
          {/* A recall, its recap or Ten minutes: a full sheet over the note, which stays out of sight until he compares (D441). */}
          {recall.view && !phone.covered && (
            <PhoneSheet className="phone-skill-sheet phone-recall-sheet" color={skill.color} label={recall.ten ? `Ten minutes on ${skill.name}` : `Recall in ${skill.name}`} title={recall.ten ? "Ten minutes" : skill.name} large onLarge={(l) => !l && recall.close()} onClose={recall.close}>
              {recall.view}
            </PhoneSheet>
          )}
          {onTop === "sources" && (
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Reading" large={large} onLarge={setLarge} onClose={() => { phone.onCloseReading?.(); setSheet(null); }} head={<>
              <h2>Reading</h2>
              <HeadSearch label="Search sources" value={search.value} onChange={search.set} open={searching} setOpen={setSearching} onKeys={search.keys} />
              <button className="phone-icon" aria-label={`Add a source to ${skill.name}`} onClick={onAddSource}><Plus size={18} aria-hidden="true" /></button>
            </>}>
              {children}
            </PhoneSheet>
          )}
          {onTop === "questions" && (
            <PhoneSheet className="phone-skill-sheet" color={skill.color} label="Questions" large={large} onLarge={setLarge} onClose={() => setSheet(null)} head={question ? (
              <button className="skill-back" onClick={() => setQuestion(null)}><ArrowLeft size={18} aria-hidden="true" />Questions</button>
            ) : <>
              <h2>Questions</h2>
              <HeadSearch label="Search questions" value={asked.query} onChange={(query) => setAsked((a) => ({ ...a, query }))} open={asked.open} setOpen={(open) => setAsked((a) => ({ ...a, open }))} onKeys={toFirstRow} />
              <button className="phone-icon" aria-label="Ask a question" onClick={ask.begin}><Plus size={18} aria-hidden="true" /></button>
            </>}>
              <QuestionsView
                one={!!question} query={asked.query} skill={skill} qs={qs} edits={edits} parts={noteParts_} cites={cites} noteText={notes.text} append={notes.append} strike={notes.strike} notify={notify}
                open={question} onOpen={(id) => (setQuestion(id), setLarge(true))} asking={!!ask.draft} onAsking={(on) => (on ? ask.begin() : ask.setDraft(null))} ask={ask}
                onSource={fromQuestion}
                onPart={(i, words) => (setSheet(null), requestAnimationFrame(() => toLine(i, words)))} onReview={onReview} onAdded={onAdded} onTry={skill.archived ? undefined : (question, plan) => (setSheet(null), setEnter({ question, plan }), onSub("forge"))}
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
      {recall.popup}
    </div>
  );
}

/** Puts a page back at a saved place. The note's editor is made and laid out over some frames, a second or more on a
 *  slow machine, so the place is set again each frame until the page is tall enough to hold it: given up after 30
 *  frames, a slow machine left the note at the top it had while the editor was still empty (F2181).
 *  The parts over the note load after it, and the browser's own scroll anchoring would move the place by their height, so
 *  that is off until he moves.
 *  His own scroll, key or click first ends it: his place wins. `restoring` is set meanwhile: those scrolls aren't his to save. */
export function holdScroll(el: HTMLElement, want: number, restoring: { current: boolean }, his: "wheel" | "touchstart"): () => void {
  const end = performance.now() + 3000;
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    restoring.current = false;
  };
  const mine = () => {
    stop();
    for (const t of [his, "keydown", "mousedown"]) el.removeEventListener(t, mine);
    el.style.overflowAnchor = "";
  };
  el.style.overflowAnchor = "none";
  const put = () => {
    el.scrollTop = want;
    if (Math.abs(el.scrollTop - want) > 1 && performance.now() < end) raf = requestAnimationFrame(put);
    else raf = requestAnimationFrame(stop);
  };
  restoring.current = true;
  for (const t of [his, "keydown", "mousedown"]) el.addEventListener(t, mine, { once: true });
  put();
  return mine;
}

/** The skill's badge opens the icon picker in place, as a Notion page icon does; picks save at once. */
export function BadgePicker({ skill, onChanged, notify }: { skill: Skill; onChanged: () => void; notify: Notify }) {
  const [open, setOpen] = useState(false);
  useTapCloses(open, () => setOpen(false));
  const badge = useRef<HTMLButtonElement>(null);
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
          <button ref={badge} className={`skill-badge${skill.color ? " tinted" : ""}`} aria-label={hasIcon(skill.icon) ? "Change icon" : "Add icon"}>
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


/** `ore stats --skill`: what he has shown in the skill, read again when the library changes under the
 *  open page (an exercise retired in Review over it) and once a write to its `questions` or `tries` saved (store.ts): a read
 *  crossed by one never lands. */
export function useStats(skill: string): SkillStats | null {
  const [s, setS] = useState<SkillStats | null>(null);
  const [again, setAgain] = useState(0);
  const changes = useLibraryChanges();
  const reads = useRef(store.reader()).current;
  useEffect(() => {
    const off = ["questions", "tries"].map((key) => store.follow(key, () => setAgain((n) => n + 1)));
    return () => off.forEach((f) => f());
  }, []);
  useEffect(() => setS(null), [skill]);
  useEffect(() => {
    let live = true;
    const read = reads.begin(["questions", "tries"]);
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
 *  he can do. Click to write, Enter or clicking away saves (D211), Esc keeps what was there. Recall
 *  has the Dig at it (D325). */
/** A goal's longest (D102; core checks it on write). */
const GOAL_MAX = 140;

export function Goal({ skill, onChanged, notify }: { skill: Skill; onChanged: () => void; notify: Notify }) {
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
    // The field opens again with what he typed, so a failed save loses nothing. One open again already holds newer words.
    if (!ok) setDraft((now) => now ?? v);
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
        {/* A span, not a button: a button is always a box, and the goal's lines must wrap as text. */}
        <span ref={goalRef} role="button" tabIndex={0} className={`skill-goal${goal ? "" : " empty"}`} onClick={() => setDraft(goal)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setDraft(goal))}>
          <span>{goal || "What could you show you can do?"}</span>
        </span>
      </Hint>
    </div>
  );
}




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
        const next = headingsOf(box, parts).flatMap((h, i) => {
          if (!h) return [];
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
      {/* Placed for the parts as they were a frame ago: one deleted since has no heading to name. */}
      {at.filter(({ i }) => parts[i]).map(({ i, top, left }) => (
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

/** What he has shown, shared by the Mac and iPhone. */
export function StrengthLine({ s }: { s: SkillStats }) {
  return <div className="skill-shown"><ShownCounts value={s.shown} /><ShownLine history={s.shown.history} /></div>;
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
