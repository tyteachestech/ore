// MOCK (throwaway): three home views for a skill page, picked by localStorage "ore.skillhome" = now | tab | page | side.
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { askAhead } from "../ahead";
import { ExerciseText } from "../ExerciseText";
import { planOf, TryLine, usesOf, type Tries } from "../Forge";
import { Hint } from "../Hint";
import { WithMenu, type MenuAction } from "../Menu";
import { ArrowRight, BookOpen, NoteIcon, Plus, Question as QuestionIcon, TryIcon, type Icon } from "../icons";
import { SkillIcon } from "../IconPicker";
import { PHONE, type Item, type PartRecall, type Question, type ReviewOpening, type Skill, type Try } from "../ore";
import { questionText } from "../Questions";
import { openingArgs, pickArgs } from "../review-session";
import { load } from "../util";
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { day } from "./drawn";
import { plain } from "./Margin";
import { QuestionMark, TryMark } from "./Marks";
import { howFar, Picture, useSources } from "./sources";
import { byNear, readOn } from "./Strip";
import "../home.css";
import "./home-mock.css";

export type Mode = "now" | "tab" | "page" | "side";
export const mode = (): Mode => (load("ore.skillhome") === "now" ? "now" : "page") as Mode;

/** The exercise a review of only this skill opens with: undefined until read, null with none due. */
export function useSkillOpening(skill: string): string | null | undefined {
  const [q, set] = useState<string | null | undefined>();
  useEffect(() => {
    let live = true;
    askAhead<ReviewOpening>(...openingArgs(pickArgs([skill]))).then((o) => live && set(o?.first?.question ?? null), () => live && set(null));
    return () => void (live = false);
  }, [skill]);
  return q;
}

/** What he can do to a try from here; the rest is on its page. */
export const tryActions = (t: Try, tries: Tries): MenuAction[] => [
  ...(t.active ? [] : [{ id: "pick", label: "Try this now", run: () => void tries.pick(t) }]),
  { id: "delete", label: "Remove", danger: true, divider: true, run: () => void tries.remove(t) },
];

export type HomeData = {
  skill: Skill; first: string | null | undefined; toread: Item[]; questions: Question[]; tries: Try[]; parts: NotePart[]; recalls: Map<string, PartRecall>;
  onReview: () => void; onRead: (id: string) => void; onReading: () => void; onAdd: () => void; onTry: (id: string) => void; onTries: () => void;
  onQuestion: (id: string) => void; onQuestions: () => void; onAsk: () => void; onNote: () => void; onPart: (i: number) => void; ofItem: (i: Item) => MenuAction[]; ofTry: (t: Try) => MenuAction[]; ofAsked: (q: Question) => MenuAction[]; onRecall: (i: number) => void;
};

const may = (q: Question) => q.matches.filter((m) => !q.answers.some((a) => a.item === m.item)).length;
/** What a question waits on, in words; `verb` only when he can do it now. */
const ofQuestion = (q: Question): { s: string; verb?: string } =>
  q.answers.length > 1 ? { s: `${q.answers.length} pieces, ready to put together`, verb: "Answer" }
    : q.answers.length ? { s: "One piece so far" } : may(q) ? { s: may(q) === 1 ? "One reading may answer it" : `${may(q)} readings may answer it` } : { s: "Nothing on it yet" };

type StepT = { kind: string; mark: ReactNode; title: ReactNode; sub?: ReactNode; go: () => void; verb: string; extra?: ReactNode };
function stepsOf(d: HomeData): StepT[] {
  const r = readOn(d.toread), q = byNear(d.questions)[0], t = d.tries.find((x) => x.active);
  return [
    ...(d.first ? [{ kind: "review", mark: <SkillIcon icon={d.skill.icon} color={d.skill.color} dot />, title: <ExerciseText text={d.first} inline />, go: d.onReview, verb: "Start review", extra: <button className="settings-btn home-quiet" onClick={d.onReview}>2 minutes</button> }] : []),
    ...(t ? [{ kind: "plan", mark: <TryMark t={t} size={20} />, title: <TryLine t={t} />, sub: t.when, go: () => d.onTry(t.id), verb: "I used it" }] : []),
    ...(q ? [{ kind: "ask", mark: <QuestionMark q={q} size={20} />, title: questionText(q), sub: ofQuestion(q).s, go: () => d.onQuestion(q.id), verb: "Answer" }] : []),
    ...(r ? [{ kind: "read", mark: <BookOpen size={18} />, title: r.title, sub: howFar(r), go: () => d.onRead(r.id), verb: "Keep reading" }] : []),
  ];
}

/** Home's path, for one skill. */
export function SkillPath({ d, small }: { d: HomeData; small?: boolean }) {
  const steps = stepsOf(d);
  if (d.first === undefined) return null;
  return (
    <section className={small ? "home-path small" : "home-path"} aria-label="Next in this skill">
      {steps.map((s, i) => (
        <div key={s.kind} className="home-step home-thing" data-step={s.kind} data-on={i === 0 || undefined} data-last={i === steps.length - 1 || undefined} data-color={d.skill.color} style={{ "--way": 0 } as CSSProperties} onClick={(e) => !(e.target as Element).closest("button") && s.go()}>
          <span className="home-node" aria-hidden="true">{s.mark}</span>
          <div className="home-text">
            <button className="home-title home-open" onClick={s.go}><span>{s.title}</span></button>
            {s.sub && <div className="home-sub"><span>{s.sub}</span></div>}
            {i === 0 && <div className="home-acts"><button className="pill-btn home-go" onClick={s.go}>{s.verb}</button>{!small && s.extra}</div>}
          </div>
        </div>
      ))}
    </section>
  );
}

const Head = ({ name, Mark, onAll, onNew, newLabel, act }: { act?: ReactNode; name: string; Mark: Icon; onAll: () => void; onNew?: () => void; newLabel?: string }) => (
  <header className="sh-head"><h2><button className="sh-name" onClick={onAll}><Mark size={16} aria-hidden="true" />{name}<ArrowRight size={13} aria-hidden="true" /></button></h2>
    {onNew && <Hint text={newLabel!}><button className="icon-btn" aria-label={newLabel} onClick={onNew}><Plus size={14} weight="bold" aria-hidden="true" /></button></Hint>}{act}</header>
);
const Start = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button className="sh-start" onClick={onClick}><Plus size={14} weight="bold" aria-hidden="true" />{children}</button>;

type Lead = { title: ReactNode; sub?: string; pic?: Item; verb: string; go: () => void; short?: boolean };
type Part = { p: NotePart; i: number; r?: PartRecall };

/** The one thing to do first: what is due, else a part of the note to say from memory, else the next reading. */
function leadOf(d: HomeData, worth: Part | undefined, now: Item | undefined): Lead {
  if (d.first) return { title: <ExerciseText text={d.first} inline />, verb: "Start review", go: d.onReview, short: true };
  if (now?.status === "reading") return { title: now.title, sub: howFar(now), pic: now, verb: "Keep reading", go: () => d.onRead(now.id) };
  if (worth) return { title: plain(worth.p.heading), sub: worth.r ? `Last recalled ${day(worth.r.at)}` : "In your note, not recalled yet", verb: "Recall", go: () => d.onRecall(worth.i) };
  if (now) return { title: now.title, sub: howFar(now), pic: now, verb: "Start reading", go: () => d.onRead(now.id) };
  return { title: `Add something to read for ${d.skill.name}`, verb: "Add a source", go: d.onAdd, short: false };
}

const STEPS = ["Idea", "Planned", "Used", "Used again", "Part of how I work"];
/** What he is trying in real life, as the sentence he set himself, how far it has come, and what came of it last. */
function Trying({ d, t }: { d: HomeData; t: Try | undefined }) {
  const step = !t ? 0 : usesOf(t) >= 2 ? 3 : usesOf(t) === 1 ? 2 : t.when ? 1 : 0;
  const last = t?.uses?.at(-1);
  return (
    <section className="sh-try" aria-label="Tries">
      <Head name="Tries" Mark={TryIcon} onAll={d.onTries} act={t?.active && <button className="settings-btn sh-verb" onClick={() => d.onTry(t.id)}>{t.when || usesOf(t) ? "I used it" : "Plan it"}</button>} />
      {t ? (
        <WithMenu actions={d.ofTry(t)} hold><div className="sh-plan" onClick={(e) => !(e.target as Element).closest("button") && d.onTry(t.id)}>
          <TryMark t={t} size={48} />
          <div>
            <button className="sh-does" onClick={() => d.onTry(t.id)}>{t.when && <span>{t.when}</span>}<b><TryLine t={t} /></b></button>
            <ol className="desk-steps sh-steps" aria-label={`How far it has come: ${STEPS[step]}`}>{STEPS.map((s, i) => <li key={s} data-on={i <= step || undefined} aria-current={i === step ? "step" : undefined}>{i === step ? s : ""}</li>)}</ol>
            {last?.reflection && <p>{last.reflection}</p>}
          </div>
        </div></WithMenu>
      ) : <Start onClick={d.onTries}>Plan something to try</Start>}
    </section>
  );
}

/** What there is to read, as a shelf of covers. */
function Shelf({ d, reads }: { d: HomeData; reads: Item[] }) {
  return (
    <section className="sh-read" aria-label="Reading">
      <Head name="Reading" Mark={BookOpen} onAll={d.onReading} onNew={d.onAdd} newLabel={`Add a source to ${d.skill.name}`} />
      <div className="sh-shelf">{reads.map((i) => (
        <WithMenu key={i.id} actions={d.ofItem(i)} hold><button className="sh-cover" onClick={() => d.onRead(i.id)}><Picture item={i} /><span className="t">{i.title}</span><span className="s">{howFar(i)}</span></button></WithMenu>
      ))}</div>
    </section>
  );
}

/** What he wants to know, each with the sources that hold a piece of the answer beside it. */
function Asking({ d, qs }: { d: HomeData; qs: Question[] }) {
  const ids = (q: Question) => [...new Set([...q.answers.map((a) => a.item), ...q.matches.map((m) => m.item)].filter((x): x is string => !!x))].slice(0, 3);
  const items = useSources(qs.flatMap(ids));
  return (
    <section className="sh-asks" aria-label="Questions">
      <Head name="Questions" Mark={QuestionIcon} onAll={d.onQuestions} onNew={d.onAsk} newLabel="Ask a question" />
      {qs.map((q) => {
        const o = ofQuestion(q);
        return (
          <WithMenu key={q.id} actions={d.ofAsked(q)} hold><div className="sh-asked" onClick={(e) => !(e.target as Element).closest("button") && d.onQuestion(q.id)}>
            <QuestionMark q={q} size={28} />
            <button className="sh-open" onClick={() => d.onQuestion(q.id)}><span className="t">{questionText(q)}</span><span className="s">{o.s}</span></button>
            {o.verb ? <button className="settings-btn sh-verb" onClick={() => d.onQuestion(q.id)}>{o.verb}</button>
              : <span className="sh-from">{ids(q).map((id) => <Hint key={id} text={items.get(id)?.title ?? "Open"}><button aria-label={items.get(id)?.title ?? "Open"} onClick={() => d.onRead(id)}><Picture item={items.get(id)} /></button></Hint>)}</span>}
          </div></WithMenu>
        );
      })}
      {!qs.length && <Start onClick={d.onAsk}>Ask a question</Start>}
    </section>
  );
}

const DAY = 24 * 3600_000;
/** How much of a part should still be with him, from when he last said it from memory. */
const ink = (r?: PartRecall) => (r ? Math.max(0.35, 1 - (Date.now() - Date.parse(r.at)) / (45 * DAY)) : 0);
/** The note as its page, each part's words hidden: the heading is the question, and the ink is how fresh it is. */
function Page({ d, parts, next }: { d: HomeData; parts: Part[]; next?: number }) {
  return (
    <section className="sh-note" aria-label="Note">
      <Head name="Note" Mark={NoteIcon} onAll={d.onNote} />
      {parts.length ? <div className="sh-page">{parts.map(({ p, i, r }) => (
        <WithMenu key={i} hold actions={[{ id: "recall", label: "Recall", run: () => d.onRecall(i) }, { id: "open", label: "Open in the note", run: () => d.onPart(i) }]}><span className="sh-cell"><Hint text={r ? `Recalled ${day(r.at)}` : "Not recalled yet"}>
          <button className="sh-part" data-next={i === next || undefined} style={{ "--ink": ink(r) } as CSSProperties} aria-label={`Recall ${plain(p.heading)}`} onClick={() => d.onRecall(i)}>
            <b>{plain(p.heading)}</b>
            {p.lines.slice(0, 4).map((l, n) => <i key={n} style={{ width: `${Math.min(100, Math.max(28, l.length))}%` }} />)}
            <span>Recall</span>
          </button>
        </Hint></span></WithMenu>
      ))}</div> : <Start onClick={d.onNote}>Write what you know</Start>}
    </section>
  );
}

/** The arrow keys go to the nearest thing that way: the page is a grid of things, not one list. */
function moveOn(e: KeyboardEvent<HTMLElement>) {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".sh-ask, .sh-does, .sh-cover, .sh-open, .sh-part")];
  const from = all.find((x) => x === document.activeElement);
  if (!way || !from || e.metaKey || e.altKey) return;
  const mid = (x: HTMLElement) => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; };
  const [x, y] = mid(from);
  const far = (el: HTMLElement) => { const [a, b] = mid(el), on = (a - x) * way[0]! + (b - y) * way[1]!, off = Math.abs((a - x) * way[1]!) + Math.abs((b - y) * way[0]!); return on > 8 ? on + off * 2 : Infinity; };
  const to = all.filter((el) => el !== from).sort((a, b) => far(a) - far(b))[0];
  e.preventDefault();
  if (to && far(to) < Infinity) to.focus();
}

/** One page and no tabs: the next thing large, then each kind of thing in the shape that suits it. */
export function SkillPageHome({ d }: { d: HomeData }) {
  if (d.first === undefined) return null;
  const now = readOn(d.toread);
  const reads = [...(now ? [now] : []), ...d.toread.filter((i) => i !== now)].slice(0, 5);
  const parts: Part[] = d.parts.map((p, i) => ({ p, i, r: d.recalls.get(p.heading) })).filter((x) => x.p.lines.length > 0);
  // Never recalled first, then the longest ago; the page shows six of them, in the note's own order.
  const old = [...parts].sort((a, b) => (a.r?.at ?? "").localeCompare(b.r?.at ?? "") || a.i - b.i), worth = old[0];
  const shown = parts.filter((x) => old.indexOf(x) < 6);
  const lead = leadOf(d, worth, now);
  const t = d.tries.find((x) => x.active) ?? d.tries.find((x) => x.status === "open" && x.when) ?? d.tries.find((x) => x.status === "open");
  return (
    <div className="sh" onKeyDown={moveOn}>
      <div className="sh-lead">
        {lead.pic && <Picture item={lead.pic} />}
        <button className="home-title sh-ask" onClick={lead.go}><span>{lead.title}</span></button>
        {lead.sub && <p>{lead.sub}</p>}
        <div className="home-acts"><button className="pill-btn home-go" onClick={lead.go}>{lead.verb}</button>{lead.short && <button className="settings-btn home-quiet" onClick={lead.go}>2 minutes</button>}</div>
      </div>
      <Trying d={d} t={t} />
      {reads.length > 0 && <Shelf d={d} reads={reads} />}
      <Asking d={d} qs={byNear(d.questions).slice(0, 3)} />
      <Page d={d} parts={shown} next={d.first ? worth?.i : undefined} />
    </div>
  );
}

/** Beside the note at all times: the path, then the way into each list. */
export function SkillSide({ d, at }: { d: HomeData; at: string }) {
  const links: [string, string, Icon, () => void][] = [["note", "Note", NoteIcon, d.onNote], ["read", "All reading", BookOpen, d.onReading], ["questions", "All questions", QuestionIcon, d.onQuestions], ["tries", "All tries", TryIcon, d.onTries]];
  return (
    <aside className="sh-side">
      <SkillPath d={d} small />
      <nav aria-label="More in this skill">{links.map(([id, name, Mark, go]) => id !== at && !(id === "note" && at === "note") && <button key={id} onClick={go}><Mark size={15} aria-hidden="true" />{name}</button>)}</nav>
    </aside>
  );
}
void planOf; void PHONE;
