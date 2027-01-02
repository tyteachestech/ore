// A skill's overview, Mac and iPhone: one page and no tabs, so he sees whether anything here waits for him. The next thing
// stands large; then each kind of thing in the shape that suits it: his try as a panel with its steps, his reading as
// covers, his questions beside the sources that may answer them, his note as a page with its words hidden. Each name
// opens the whole of it.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { askAhead } from "../ahead";
import { ExerciseText } from "../ExerciseText";
import { keepFocusNear } from "../focus-near";
import { Grow } from "../Grow";
import { bare, keepField, PlanField, planSettled, TryLine, usesOf } from "../Forge";
import { Hint } from "../Hint";
import { ArrowRight, BookOpen, NoteIcon, Plus, Question as QuestionIcon, TryIcon, type Icon } from "../icons";
import { is } from "../keys";
import { WithMenu, type MenuAction } from "../Menu";
import { PHONE, type Item, type PartRecall, type Question, type ReviewOpening, type Skill, type Try } from "../ore";
import { questionText } from "../Questions";
import { askedOf, drafts, type Straight } from "../review-drafts";
import { ACTIVE_CAP_MS, openingArgs, pickArgs } from "../review-session";
import { SkillDrops, useSkillDrag, type SkillDrop } from "../SkillDrops";
import { store } from "../store";
import { TitleField } from "../TitleField";
import { useDay, useLibraryChanges } from "../util";
import { useLate, Working } from "../Working";
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { day } from "./drawn";
import { plain } from "./Margin";
import { QuestionMark, TryMark } from "./Marks";
import { answerable, leadOf, nearestThatWay, partsToRecall, readOn, type Opening, type Part } from "./skill-next";
import { byNear, mayAnswer } from "./questions-near";
import { howFar, Picture, useSources } from "./sources";
import "../home.css";
import "./skill-home.css";

/** The exercise a review of only this skill opens with: undefined until read, null with none due. Read again once
 *  something else has changed, and never while something is over the page (`blocked`: a review rates one after another). */
export function useSkillOpening(skill: Skill, blocked: boolean): Opening | null | undefined {
  const [first, set] = useState<Opening | null | undefined>();
  const changes = useLibraryChanges();
  const today = useDay();
  const [again, setAgain] = useState(0);
  useEffect(() => {
    const off = ["today", "reviews"].map((key) => store.follow(key, () => setAgain((n) => n + 1)));
    return () => off.forEach((f) => f());
  }, []);
  const now = `${skill.id} ${today} ${changes} ${again}`;
  const read = useRef("");
  useEffect(() => {
    if (blocked || read.current === now) return;
    let live = true;
    askAhead<ReviewOpening>(...openingArgs(pickArgs([skill.id]))).then((o) => o?.first?.question ? o.first : null, () => null)
      .then((o) => {
        // While he types an answer, the question stays the one he is answering; once he has left the field a second, the new one comes.
        const land = () => {
          if (!live) return;
          const at = document.activeElement;
          if (at?.matches(".sh-answer") && (at as HTMLTextAreaElement).value.trim()) return at.addEventListener("blur", () => setTimeout(land, 1000), { once: true });
          read.current = now;
          set(o);
        };
        land();
      });
    return () => void (live = false);
  }, [now, blocked]);
  return skill.archived ? null : first;
}

export type SkillHomeProps = {
  skill: Skill;
  /** Undefined or null until read. */
  first: Opening | null | undefined;
  toread: Item[] | undefined;
  /** Sources he has finished or put away here: Reading keeps its name while nothing is left to read. */
  past: number;
  questions: Question[] | null;
  tries: Try[] | null;
  /** The note's parts, null until it is read. */
  parts: NotePart[] | null;
  /** The note has words, under a heading or not. */
  written: boolean;
  /** When he opened the skill: a part recalled since is not asked for again. */
  since: number;
  recalls: PartRecall[] | null;
  /** What could not be read: said here, and its own page has the way to try again. */
  failed: { sources: boolean; tries: boolean; questions: boolean; note: boolean };
  blocked: boolean;
  /** `short`: two minutes. */
  onReview: (short: boolean, straight?: Straight) => void;
  onRead: (id: string) => void;
  onReading: () => void;
  /** His sources here that he has read or put away. */
  onPast: () => void;
  onAdd: () => void;
  /** `write`: pressed to write in it, so it opens with the caret in the field the button names. */
  onTry: (id: string, write?: boolean) => void;
  onTries: () => void;
  /** The moment that starts it, for a try that has none. */
  onPlan: (t: Try, when: string) => Promise<boolean>;
  onQuestion: (id: string, write?: boolean) => void;
  onQuestions: () => void;
  onAsk: () => void;
  onNote: () => void;
  onPart: (i: number) => void;
  /** One part of the note, as Markdown. */
  onCopy: (i: number) => void;
  /** An archived skill has none. */
  onRecall?: (i: number) => void;
  /** The empty note's: write what he already knows. */
  onWrite: () => void;
  /** Every way to recall: a part, the Dig, the ten minutes. */
  recallMenu?: ReactNode;
  onRename?: (item: Item, title: string) => Promise<boolean>;
  /** The Mac's: a cover dragged onto a sidebar skill is filed there. */
  drop?: SkillDrop;
  menus: { source: (i: Item) => MenuAction[]; try: (t: Try) => MenuAction[]; question: (q: Question) => MenuAction[] };
};

/** What a question waits on, in words, if anything has come; `ready` once there are pieces to put together. */
function waitsOn(q: Question): { said?: string; ready?: boolean } {
  const n = q.answers.length, may = mayAnswer(q);
  if (n > 1) return { said: `${n} pieces, ready to put together`, ready: true };
  return { said: n ? "One piece so far" : may ? (may === 1 ? "One reading may answer it" : `${may} readings may answer it`) : undefined };
}

const Head = ({ name, Mark, onAll, onNew, newLabel, children }: { name: string; Mark: Icon; onAll: () => void; onNew?: () => void; newLabel?: string; children?: ReactNode }) => (
  <header className="sh-head">
    <h2><button className="sh-name" data-to={name} onClick={onAll}><Mark size={16} aria-hidden="true" />{name}<ArrowRight size={13} aria-hidden="true" /></button></h2>
    {onNew && <Hint text={newLabel!}><button className="icon-btn" aria-label={newLabel} onClick={onNew}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>}
    {children}
  </header>
);
/** A kind of thing he has none of yet: how to start one. */
const First = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button className="sh-first" onClick={onClick}><Plus size={14} weight="bold" aria-hidden="true" />{children}</button>;
/** What is there but can't show here: its own page has it. */
const Go = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button className="sh-first" onClick={onClick}>{children}</button>;
/** A press anywhere on a thing opens it, but for its own buttons. */
const besides = (go: () => void) => (e: { target: EventTarget }) => void ((e.target as Element).closest("button, label") || go());

const STEPS = ["Idea", "Planned", "Used", "Used again", "Part of how I work"];
const stepOn = (t: Try) => (usesOf(t) ? Math.min(usesOf(t), 2) + 1 : t.when ? 1 : 0);
/** What he is trying in real life, as the sentence he set himself: how far it has come, and what came of it last. */
function Trying({ tries, failed, onTry, onTries, onPlan, menus }: Pick<SkillHomeProps, "tries" | "onTry" | "onTries" | "onPlan" | "menus"> & { failed: boolean }) {
  const open = tries?.filter((x) => x.status === "open") ?? [];
  const t = open.find((x) => x.active) ?? open.find((x) => x.when) ?? open[0];
  const last = t?.uses?.findLast((u) => u.reflection)?.reflection;
  const waiting = !tries && !failed;
  const late = useLate(waiting, 300);
  const box = useRef<HTMLElement>(null);
  /** Only an idea: what is missing is its moment, so he writes that here. */
  const idea = !!t && stepOn(t) === 0;
  const plan = async (when: string) => {
    const ok = await onPlan(t!, when);
    // The field goes once it is planned: the try has the keys, unless he has moved on.
    if (ok && when) requestAnimationFrame(() => document.activeElement === document.body && !PHONE && box.current?.querySelector<HTMLElement>(".sh-does")?.focus({ preventScroll: true }));
    return ok;
  };
  const planIt = () => {
    const field = box.current?.querySelector<HTMLTextAreaElement>(".plan-line .field");
    if (field?.value.trim()) void planSettled(t!);
    else field?.focus();
  };
  return (
    <section ref={box} className="sh-try" aria-label="Tries" data-waiting={waiting || undefined}>
      <Head name="Tries" Mark={TryIcon} onAll={onTries}>
        {t && (idea ? <button key="plan" className="settings-btn sh-verb" onMouseDown={keepField} onClick={planIt}>Plan it</button>
          : <button key="use" className="settings-btn sh-verb" onClick={() => onTry(t.id, true)}>I used it</button>)}
      </Head>
      {waiting && late && <Working label="Loading tries…" />}
      {t ? (
        <WithMenu actions={() => menus.try(t)} hold>
          <div className="sh-plan" onClick={besides(() => onTry(t.id))}>
            <TryMark key={t.id} t={t} size={48} />
            <div>
              <button className="sh-does" onClick={() => onTry(t.id)}>{t.when && <span>{t.when}</span>}<b><TryLine t={t} /></b></button>
              {idea ? <PlanField key={t.id} label="When" hint="the moment that starts it" value={bare(t.when, "When")} draftKey={`${t.id} when`} onSave={plan} /> : <ol className="desk-steps sh-steps" aria-label={`How far it has come: ${STEPS[stepOn(t)]}`}>
                {STEPS.map((s, i) => <li key={s} data-on={i <= stepOn(t) || undefined} aria-current={i === stepOn(t) ? "step" : undefined}>{i === stepOn(t) ? s : ""}</li>)}
              </ol>}
              {last && <p>{last}</p>}
            </div>
          </div>
        </WithMenu>
      ) : failed ? <Go onClick={onTries}>Your tries didn’t load</Go> : tries && (tries.length ? <First onClick={onTries}>Pick what to try next</First> : (
        <button className="sh-blank" aria-label="When…, I’ll…: Plan something to try" onClick={onTries}>When <i /> I’ll <i /></button>
      ))}
    </section>
  );
}

/** A source as its cover. */
function Cover({ item: i, drags, ref, ...props }: { item: Item; drags: boolean; ref?: Ref<HTMLButtonElement> } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const { setRef, press } = useSkillDrag(i.id, drags, ref);
  return (
    <button ref={setRef} className="sh-cover" data-id={i.id} {...props} onPointerDown={(e) => (props.onPointerDown?.(e), press(e))}>
      <Picture item={i} titled /><span className="t">{i.title}</span><span className="s">{howFar(i)}</span>
    </button>
  );
}
/** What there is to read, as a shelf of covers. */
function Shelf({ skill, reads, failed, asked, onRead, onReading, onPast, onAdd, onRename, menus, blocked, drop }: Pick<SkillHomeProps, "skill" | "onRead" | "onReading" | "onPast" | "onAdd" | "onRename" | "menus" | "blocked" | "drop"> & { /** Undefined until read. */ reads: Item[] | undefined; failed: boolean; /** The large one asks for a source already. */ asked: boolean }) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const actions = (i: Item) => menus.source(i).flatMap((a) => (a.id !== "rename" ? [a] : onRename ? [{ ...a, run: () => setRenaming(i.id) }] : []));
  /** The source lists' keys, on the cover that has focus, as its menu shows them. */
  const onKeys = (e: KeyboardEvent<HTMLElement>, i: Item) => {
    const key = !blocked && (["rename", "pin", "archive", "original", "reveal", "path", "copy"] as const).find((k) => is(e.nativeEvent, k));
    const act = key && !(key === "copy" && getSelection()?.toString()) && actions(i).find((a) => a.id === key);
    if (!act) return;
    e.preventDefault();
    keepFocusNear(e.currentTarget);
    act.run();
  };
  return (
    <section className="sh-read" aria-label="Reading">
      <Head name="Reading" Mark={BookOpen} onAll={onReading} onNew={onAdd} newLabel={`Add a source to ${skill.name}`} />
      {reads?.length ? (
        <SkillDrops items={reads} {...drop}><div className="sh-shelf" ref={shelf}>
          {reads.map((i) => renaming === i.id ? (
            <div key={i.id} className="sh-cover">
              <Picture item={i} titled />
              <TitleField value={i.title} onSave={(t) => onRename!(i, t)} onClose={() => {
                flushSync(() => setRenaming(null));
                shelf.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(i.id)}"]`)?.focus({ preventScroll: true });
              }} />
            </div>
          ) : (
            <WithMenu key={i.id} actions={() => actions(i)} hold>
              <Cover item={i} drags={!!drop && !renaming} onClick={() => onRead(i.id)} onKeyDown={(e) => onKeys(e, i)} />
            </WithMenu>
          ))}
        </div></SkillDrops>
      ) : failed ? <Go onClick={onReading}>Your sources didn’t load</Go> : reads && (asked ? <Go onClick={onPast}>See what you’ve read</Go> : <First onClick={onAdd}>Add something to read</First>)}
    </section>
  );
}

/** What he wants to know, each with the sources that hold a piece of the answer beside it. */
function Asking({ questions, failed, onRead, onQuestion, onQuestions, onAsk, menus }: Pick<SkillHomeProps, "questions" | "onRead" | "onQuestion" | "onQuestions" | "onAsk" | "menus"> & { failed: boolean }) {
  const qs = byNear(questions ?? []).slice(0, 3);
  const from = (q: Question) => [...new Set([...q.answers, ...q.matches].flatMap((x) => x.item ?? []))].slice(0, 3);
  const items = useSources(qs.flatMap(from));
  const waiting = !questions && !failed;
  const late = useLate(waiting, 300);
  return (
    <section className="sh-asks" aria-label="Questions" data-waiting={waiting || undefined}>
      <Head name="Questions" Mark={QuestionIcon} onAll={onQuestions} onNew={questions && !failed && !qs.length ? undefined : onAsk} newLabel="Ask a question" />
      {waiting && late && <Working label="Loading questions…" />}
      {qs.map((q) => {
        const { said, ready } = waitsOn(q);
        return (
          <WithMenu key={q.id} actions={() => menus.question(q)} hold>
            <div className="sh-asked" onClick={besides(() => onQuestion(q.id))}>
              <QuestionMark q={q} size={28} />
              <button className="sh-open" onClick={() => onQuestion(q.id)}><span className="t">{questionText(q)}</span>{said && <span className="s">{said}</span>}</button>
              {ready ? <button className="settings-btn sh-verb" onClick={() => onQuestion(q.id, true)}>Answer</button> : (
                <span className="sh-from">{from(q).flatMap((id) => items.get(id) ?? []).map((i) => <Hint key={i.id} text={i.title}><button aria-label={`Open ${i.title}`} onClick={() => onRead(i.id)}><Picture item={i} /></button></Hint>)}</span>
              )}
            </div>
          </WithMenu>
        );
      })}
      {!qs.length && (failed ? <Go onClick={onQuestions}>Your questions didn’t load</Go> : questions && <First onClick={onAsk}>Ask a question</First>)}
    </section>
  );
}

const DAY = 24 * 3600_000;
/** How dark a part's words are drawn: full on the day he said them from memory, faint 45 days on, none if he never has. A guess. */
const ink = (r?: PartRecall) => (r ? Math.max(0.35, 1 - (Date.now() - Date.parse(r.at)) / (45 * DAY)) : 0);
/** The note as its page, each part's words hidden: the heading is the question, and the colour is how fresh it is. */
function NotePage({ parts, written, next, ready, failed, onNote, onPart, onRecall, onWrite, recallMenu, onCopy }: Pick<SkillHomeProps, "written" | "onNote" | "onPart" | "onRecall" | "onWrite" | "recallMenu" | "onCopy"> & { parts: Part[]; /** The part whose Recall shows without a hover. */ next?: number; ready: boolean; failed: boolean }) {
  return (
    <section className="sh-note" aria-label="Note">
      <Head name="Note" Mark={NoteIcon} onAll={onNote}>{recallMenu}</Head>
      {parts.length ? (
        <div className="sh-page">
          {parts.map(({ p, i, r }) => {
            const name = plain(p.heading);
            return (
              <WithMenu key={i} hold actions={[...(onRecall ? [{ id: "recall", label: "Recall", run: () => onRecall(i) }] : []), { id: "open", label: "Open in the note", run: () => onPart(i) }, { id: "copy", label: "Copy this part", run: () => onCopy(i) }]}>
                <span className="sh-cell">
                  <Hint text={r ? `Recalled ${day(r.at)}` : "Not recalled yet"}>
                    <button className="sh-part" data-part={i} data-next={(!!onRecall && i === next) || undefined} style={{ "--ink": ink(r) } as CSSProperties} aria-label={onRecall ? `Recall ${name}` : name} onClick={() => (onRecall ?? onPart)(i)}>
                      <b>{name}</b>
                      {p.lines.slice(0, 4).map((l, n) => <i key={n} style={{ width: `${Math.min(100, Math.max(28, l.length))}%` }} />)}
                      {onRecall && <span>Recall</span>}
                    </button>
                  </Hint>
                </span>
              </WithMenu>
            );
          })}
        </div>
      ) : failed ? <Go onClick={onNote}>Your note didn’t load</Go> : ready && (written ? <Go onClick={onNote}>Open your note</Go> : (
        <button className="sh-sheet" aria-label="What do you already know? Write what you know" onClick={onWrite}><b>What do you already know?</b><i /><i /><i /><i /></button>
      ))}
    </section>
  );
}

/** The answer to the question due, typed on the overview: the draft Review keeps for it, so either place shows what he
 *  typed in the other, and leaving loses none of it. */
function useAnswer(due: Opening | undefined, blocked: boolean) {
  const kept = () => (due && drafts.answers(due).active?.text) || "";
  const [text, setText] = useState(kept);
  const took = useRef({ ms: 0, at: 0 });
  /** Adds the time since his last key: a pause counts for half a minute at most, so none of it is time away (a guess). */
  const spent = () => {
    const t = took.current, now = Date.now();
    if (t.at) t.ms += Math.min(now - t.at, 30_000);
    t.at = now;
  };
  // Another question, Review closed, or words typed in the quick quiz: what is kept now.
  useEffect(() => {
    if (blocked) return;
    const again = () => setText(kept());
    again();
    took.current = { ms: 0, at: 0 };
    addEventListener("storage", again);
    return () => removeEventListener("storage", again);
  }, [due && `${due.id}\n${askedOf(due)}`, blocked]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    text: due ? text : "",
    type: (words: string) => {
      spent();
      setText(words);
      drafts.keep(due!, words, drafts.answers(due!).active?.conf);
    },
    /** The time he took goes with it, as if he had typed it in Review. */
    done: () => {
      const { active, at } = drafts.answers(due!), typed = took.current.at > 0;
      if (typed) spent();
      if (active && typed) drafts.set(due!.id, { ...active, elapsedMs: Math.min((active.elapsedMs ?? 0) + took.current.ms, ACTIVE_CAP_MS) }, at);
      took.current = { ms: 0, at: 0 };
    },
  };
}

/** The arrow keys go from one thing to the nearest that way. */
function moveOn(e: KeyboardEvent<HTMLElement>) {
  if (e.metaKey || e.altKey || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".sh-ask, .sh-does, .sh-blank, button.sh-cover, .sh-open, .sh-part, .sh-sheet")];
  const from = all.indexOf(document.activeElement as HTMLElement);
  if (from < 0 || !e.key.startsWith("Arrow")) return;
  e.preventDefault();
  all[nearestThatWay(e.key, from, all.map((x) => x.getBoundingClientRect()))]?.focus();
}

export function SkillHome(d: SkillHomeProps) {
  const { skill, failed } = d;
  const toread = d.toread ?? [];
  const { shown, worth } = partsToRecall(d.parts ?? [], d.recalls ?? [], d.since);
  // The large one waits for all it is chosen from: a second choice under his pointer is worse than a moment of none.
  const ready = d.first !== undefined && (!!d.toread || failed.sources) && (!!d.parts || failed.note) && !!d.recalls;
  const late = useLate(!ready, 300);
  // Each part waits for what stands over it, or it would move from under his press as that arrives; a slow read holds them back a second.
  const over = ready && (!!d.tries || failed.tries);
  const slow = useLate(!over || !d.toread || !d.questions, 1000);
  const topped = over || slow, shelved = topped && (d.toread || failed.sources || slow), asked = d.questions || failed.questions || slow;
  const lead = ready ? leadOf({ first: d.first ?? null, toread, worth: d.onRecall && worth, failed: failed.sources }) : null;
  const now = readOn(toread);
  // The one shown large is not shown again under Reading (Home leaves it out of Jump back in the same way, D496).
  const top = lead?.kind === "read" ? lead.item : undefined;
  const reads = [...(now ? [now] : []), ...toread.filter((i) => i !== now)].filter((i) => i !== top).slice(0, 5);
  const big = !lead ? null
    : lead.kind === "review" ? { title: <ExerciseText text={lead.first.question} inline />, verb: "Start review", go: () => d.onReview(false), press: () => d.onReview(false, true) }
    : lead.kind === "read" ? { title: lead.item.title, sub: howFar(lead.item), verb: lead.item.status === "reading" ? "Keep reading" : "Start reading", go: () => d.onRead(lead.item.id) }
    : lead.kind === "recall" ? { title: plain(lead.part.p.heading), sub: lead.part.r ? `Last recalled ${day(lead.part.r.at)}` : "In your note, not recalled yet", verb: "Recall", go: () => d.onRecall!(lead.part.i) }
    : lead.kind === "failed" ? { title: "Your sources didn’t load", verb: "Open Reading", go: d.onReading }
    : { title: `Add something to read for ${skill.name}`, verb: "Add a source", go: d.onAdd };
  const answering = lead?.kind === "review" && answerable(lead.first) ? lead.first : undefined;
  const typed = useAnswer(answering, d.blocked);
  const check = () => (typed.done(), d.onReview(false, "check"));
  const ask = big && <button className={`home-title sh-ask${answering ? " whole" : ""}`} onClick={big.press ?? big.go}><span>{big.title}</span></button>;
  return (
    <div className="sh" onKeyDown={moveOn}>
      <section className="sh-lead" aria-label="Next">
        {lead && big ? <>
          {lead.kind === "read" && lead.item.thumbnail && <Picture item={lead.item} />}
          {top ? <WithMenu actions={() => d.menus.source(top).filter((a) => a.id !== "rename")} hold>{ask}</WithMenu> : ask}
          {big.sub && <p>{big.sub}</p>}
          {lead.kind === "review" && answerable(lead.first) && <Grow
            className="field sh-answer" rows={lead.first.kind === "card" ? 1 : 3} placeholder="Answer from memory" aria-label="Your answer" dir="auto"
            {...(lead.first.kind === "card" ? { autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: false, enterKeyHint: "done" as const } : {})}
            data-app-undo={typed.text ? undefined : ""} value={typed.text} onChange={(e) => typed.type(e.target.value)} onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              // As in Review: ↵ checks a Fact, and is a new line in an Explain answer.
              const plain = e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
              if (!is(e.nativeEvent, "finish") && !(plain && lead.first.kind === "card")) return;
              e.preventDefault();
              if (!e.repeat && typed.text.trim()) check();
            }}
          />}
          <div className="home-acts">
            {typed.text.trim() ? <Hint {...(lead.kind === "review" && lead.first.kind === "card" ? { text: <>Check your answer <kbd>↵</kbd></> } : { text: "Check your answer", keys: "finish" as const })}><button className="pill-btn home-go" onClick={check}>Check answer</button></Hint>
              : <button className="pill-btn home-go" onClick={big.go}>{big.verb}</button>}
            {lead.kind === "review" && <Hint text="A short review: it ends by itself after about two minutes"><button className="settings-btn home-quiet" onClick={() => d.onReview(true)}>2 minutes</button></Hint>}
          </div>
        </> : late && <Working label={`Opening ${skill.name}…`} />}
      </section>
      <Trying tries={d.tries} failed={failed.tries} onTry={d.onTry} onTries={d.onTries} onPlan={d.onPlan} menus={d.menus} />
      {/* With nothing here at all, the large one asks for the first source. */}
      {topped && (reads.length > 0 || d.past > 0 || (lead?.kind !== "add" && lead?.kind !== "failed")) && <Shelf {...d} reads={d.toread && reads} failed={failed.sources} asked={lead?.kind === "add"} />}
      {shelved && <Asking {...d} failed={failed.questions} />}
      {shelved && asked && <NotePage {...d} parts={shown} next={!lead || lead.kind === "recall" ? undefined : worth?.i} ready={!!d.parts} failed={failed.note} />}
    </div>
  );
}
