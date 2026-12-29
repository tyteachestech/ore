// What Home offers under Today and what he is reading: the question he is waiting to answer, and the plan he is trying.
import { useEffect, useState } from "react";
import { askAhead } from "./ahead";
import { planOf, TryLine } from "./Forge";
import { ore, PHONE, type Item, type Question, type ReviewOpening, type Skill, type Today, type Try } from "./ore";
import { questionText } from "./Questions";
import { openingArgs, pickArgs } from "./review-session";
import { QuestionMark, TryMark } from "./skill/Marks";
import { soFar } from "./skill/Strip";
import { useLibraryChanges } from "./util";

type Opening = { id: string; question: string; skill?: string };
/** The last one read, for Home to open on. */
let last: Opening | null | undefined;

/** The exercise the next session opens with, words and all, so Today can ask it. Undefined until it is read, null with
 *  nothing due. The same read starts the session if he starts within the minute (ahead.ts). */
export function useOpening(today: Today | null, pick: string[] | null, paused: boolean, reload: number): Opening | null | undefined {
  const [first, set] = useState(last);
  const setFirst = (o: Opening | null | undefined) => set((last = o));
  // Something was answered in a review over it: the question he saw is not what is next.
  const [under, setUnder] = useState({ paused, reload });
  if (under.paused !== paused || (!paused && under.reload !== reload)) {
    if (under.paused && !paused && under.reload !== reload) setFirst(undefined);
    setUnder({ paused, reload });
  }
  const picked = pick?.join(",") ?? null;
  const due = !!today?.due;
  useEffect(() => {
    if (paused) return;
    if (!today) return;
    if (!due) return setFirst(null);
    let live = true;
    // On the iPhone this runs on the screen's own thread, so the screen is drawn first.
    const t = setTimeout(() => {
      askAhead<ReviewOpening>(...openingArgs(pickArgs(picked === null ? null : picked.split(",")))).then(
        (o) => live && setFirst(o?.first?.question ? { id: o.first.id, question: o.first.question, skill: o.queue[0]?.skills[0] } : null),
        () => live && setFirst(null),
      );
    }, PHONE ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [today, due, picked, paused]);
  return due ? first : null;
}

const WEIGHT: Record<string, number> = { P1: 3, P2: 1.5, P3: 0 };
const WEEK = 7 * 86_400_000;
/** The open question most worth his time: how much its skill matters to him, how near it is to an answer, what could
 *  answer it, and how long it has waited. Time counts for at most two, so an old stray never outranks a live one.
 *  The weights are a guess. */
export function questionToSettle(questions: Question[], items: Item[], skills: Skill[], now = Date.now()): { q: Question; skill: Skill } | undefined {
  const sources = new Map(items.map((i) => [i.id, i]));
  return questions
    .filter((q) => q.status !== "done")
    .flatMap((q) => {
      const of = (sources.get(q.item)?.skills ?? []).flatMap((id) => skills.filter((s) => s.id === id && !s.archived));
      const skill = of.sort((a, b) => (a.priority ?? "P2").localeCompare(b.priority ?? "P2"))[0];
      if (!skill) return [];
      const waited = Math.min(2, Math.max(0, now - Date.parse(q.ts)) / WEEK / 2);
      return [{ q, skill, worth: WEIGHT[skill.priority ?? "P2"]! + 1.5 * Math.min(2, q.answers.length) + Math.min(2, q.matches.length) + waited }];
    })
    .sort((a, b) => b.worth - a.worth || a.q.ts.localeCompare(b.q.ts))[0];
}

/** The plan he touched last, in a skill he still has. */
export const tryInPlay = (tries: Try[], skills: Skill[]) =>
  [...tries].sort((a, b) => b.ts.localeCompare(a.ts)).find((t) => t.active && t.status === "open" && planOf(t) && skills.some((s) => s.id === t.activeSkill && !s.archived));

/** As last read, so Back finds the row he left from. */
let lastOpen: { questions: Question[]; tries: Try[] } = { questions: [], tries: [] };

export function StillOpen({ items, skills, reload, onQuestion, onTry }: {
  items: Item[];
  skills: Skill[];
  reload: number;
  onQuestion: (skill: string, id: string) => void;
  onTry: (skill: string, id: string) => void;
}) {
  const changes = useLibraryChanges();
  const [questions, setQuestions] = useState(lastOpen.questions);
  const [tries, setTries] = useState(lastOpen.tries);
  useEffect(() => void (lastOpen = { questions, tries }), [questions, tries]);
  useEffect(() => {
    let live = true;
    const list = <T,>(set: (v: T[]) => void) => (v: unknown) => live && set(Array.isArray(v) ? (v as T[]) : []);
    // A read that fails leaves what he saw: these rows are an offer, and each has its own page to say what went wrong.
    ore<Question[]>("questions").then(list(setQuestions), () => {});
    ore<Try[]>("tries", "--now").then(list(setTries), () => {});
    return () => { live = false; };
  }, [changes, reload]);
  const ask = questionToSettle(questions, items, skills);
  const plan = tryInPlay(tries, skills);
  if (!ask && !plan) return null;
  const line = (...parts: (string | undefined)[]) => <span className="home-meta">{parts.filter(Boolean).map((p) => <span key={p}>{p}</span>)}</span>;
  return (
    <section className="home-still" aria-label="Still open">
      <h2 className="home-h">Still open</h2>
      {ask && (
        <div className="home-thing" data-id={ask.q.id} onClick={() => onQuestion(ask.skill.id, ask.q.id)}>
          <QuestionMark q={ask.q} size={22} />
          <span className="home-text"><button className="title home-open"><span>{questionText(ask.q)}</span></button>{line(soFar(ask.q), ask.skill.name)}</span>
        </div>
      )}
      {plan && (
        <div className="home-thing" data-id={plan.id} data-color={skills.find((s) => s.id === plan.activeSkill)?.color} onClick={() => onTry(plan.activeSkill!, plan.id)}>
          <TryMark t={plan} size={22} />
          <span className="home-text"><button className="title home-open"><span><TryLine t={plan} /></span></button>{line(plan.when, skills.find((s) => s.id === plan.activeSkill)?.name)}</span>
        </div>
      )}
    </section>
  );
}
