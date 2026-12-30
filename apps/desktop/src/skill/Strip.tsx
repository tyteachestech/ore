// The three things he came for, over the note: the source he is in, the try he is on, the question he is nearest to
// answering. One of each; the rest are a tab away.
import { AskIcon, Plus, TryIcon } from "../icons";
import type { Item, Question, Try } from "../ore";
import { TryLine, whenSaid } from "../Forge";
import { questionText } from "../Questions";
import { QuestionMark, TryMark } from "./Marks";
import { howFar, Picture } from "./sources";

/** The one to read on: the source he is in, latest first, else the top of his list. */
export const readOn = (toread: Item[]): Item | undefined =>
  toread.filter((i) => i.status === "reading").sort((a, b) => ((b as { opened_at?: string }).opened_at ?? "").localeCompare((a as { opened_at?: string }).opened_at ?? ""))[0] ?? toread[0];
/** The open question with the most to go on: his own pieces first, then readings that may answer it. */
export const byNear = (qs: Question[]): Question[] =>
  qs.filter((q) => q.status !== "done").sort((a, b) => b.answers.length - a.answers.length || b.matches.length - a.matches.length);
export const nearest = (qs: Question[]): Question | undefined => byNear(qs)[0];

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** What a question has so far, in a line. */
export function soFar(q: Question): string {
  const credited = new Set(q.answers.map((a) => a.item));
  const may = q.matches.filter((m) => !credited.has(m.item)).length;
  return q.answers.length ? count(q.answers.length, "piece of an answer", "pieces of an answer") : may ? count(may, "reading may answer it", "readings may answer it") : "";
}

export function Strip({ toread, tries, questions, failed, onRead, onReading, onAdd, onTry, onTries, onQuestion, onQuestions, onAsk }: {
  toread: Item[] | undefined;
  tries: Try[] | null;
  questions: Question[] | null;
  /** What could not be read: said here, and its tab has the way to try again. */
  failed: { sources: boolean; tries: boolean; questions: boolean };
  onRead: (id: string) => void;
  onReading: () => void;
  onAdd: () => void;
  onTry: (id: string) => void;
  onTries: () => void;
  onQuestion: (id: string) => void;
  onQuestions: () => void;
  onAsk: () => void;
}) {
  const next = readOn(toread ?? []);
  const now = tries?.find((t) => t.active);
  const q = nearest(questions ?? []);
  const last = now?.uses?.findLast((u) => u.reflection)?.reflection;
  // Nothing is said until it is read: an empty cell, never "Ask a question" over ones he has.
  return (
    <div className="desk-strip">
      <button className={next ? "desk-cell read" : "desk-cell"} disabled={!toread && !failed.sources} onClick={() => (next ? onRead(next.id) : failed.sources ? onReading() : onAdd())}>
        {next ? <Picture item={next} /> : <Plus size={16} aria-hidden="true" />}
        <span className="words">
          <span className="t">{next ? next.title : failed.sources ? "Your sources didn’t load" : toread && "Add something to read"}</span>
          {next && <span className="s">{howFar(next)}</span>}
        </span>
      </button>
      <button className="desk-cell" data-kind="try" disabled={!tries && !failed.tries} onClick={() => (now ? onTry(now.id) : onTries())}>
        {now ? <TryMark key={now.id} t={now} size={28} /> : <TryIcon size={16} aria-hidden="true" />}
        <span className="words">
          <span className="t">{now ? <TryLine t={now} /> : failed.tries ? "Your tries didn’t load" : !tries ? null : tries.length ? "Pick what to try next" : "Plan something to try"}</span>
          {now && <span className="s">{last ? `Last time: ${last}` : whenSaid(now.when)}</span>}
        </span>
      </button>
      <button className="desk-cell" data-kind="question" disabled={!questions && !failed.questions} onClick={() => (q ? onQuestion(q.id) : failed.questions ? onQuestions() : onAsk())}>
        {q ? <QuestionMark key={q.id} q={q} size={28} /> : <AskIcon size={16} aria-hidden="true" />}
        <span className="words">
          <span className="t">{q ? questionText(q) : failed.questions ? "Your questions didn’t load" : questions && "Ask a question"}</span>
          {q && <span className="s">{soFar(q)}</span>}
        </span>
      </button>
    </div>
  );
}
