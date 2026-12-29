// A quest is a question he wants to be able to answer: what he has found so far, his answer, and one try of it (a
// preview behind VITE_QUESTS). No data of its own: a question, its pieces, and a try marked on that same question.
import { triedText } from "../../../../packages/core/src/marks";
import type { Item, Question, Try } from "../ore";

export const QUESTS = import.meta.env?.VITE_QUESTS === "1";

/** What he does next in it. */
export type Step = "read" | "answer" | "plan" | "use" | "done";
export type Lead = { item: string; title: string; at?: string };

const over = (i: Item | undefined, readTo: number) => !!i && (i.status === "done" || !!i.archived_at || readTo >= 0.98);

/** The readings that may hold the next piece: those matched to it, then the source he asked it in. None he has written a
 *  piece from, or read to its end. */
export function leadsOf(q: Question, items: Map<string, Item>, readTo: (id: string) => number): Lead[] {
  const used = new Set(q.answers.map((a) => a.item));
  const from: Lead[] = q.matches.map((m) => ({ item: m.item, title: m.title, ...(m.quote && m.start !== undefined ? { at: `q:${m.start}:${m.start + m.quote.length}\n${m.quote}` } : {}) }));
  if (!q.typed && !from.some((l) => l.item === q.item)) from.push({ item: q.item, title: q.item_title, at: q.id });
  return from.filter((l) => !used.has(l.item) && !over(items.get(l.item), readTo(l.item)));
}

const used = (t: Try | undefined) => !!t && (t.status === "done" || (t.uses?.length ?? 0) > 0);
const planned = (t: Try | undefined) => !!t && !!triedText({ intent: "apply", marks: t.marks ?? ["apply"], note: t.passage_note, plan: t.note, when: t.when });
export const isUsed = used;

export function stepOf(q: Question, t: Try | undefined, leads: Lead[]): Step {
  if (q.status !== "done") return leads.length ? "read" : "answer";
  return used(t) ? "done" : planned(t) ? "use" : "plan";
}

/** His answer in one breath, once he has said it, and the pieces it was put together from. */
export function parts(q: Pick<Question, "status">, answers: Question["answers"]) {
  const said = q.status === "done" ? answers.at(-1) : undefined;
  return { said, pieces: said ? answers.slice(0, -1) : answers };
}

/** How a quest looks when it is small: a block for each piece and a gap for each reading that may hold one. There is
 *  always a gap while it is open, and never more than four blocks. */
export function pips(q: Question, leads: Lead[]): boolean[] {
  const have = Math.min(3, q.answers.length), gaps = Math.min(4 - have, Math.max(1, leads.length));
  return [...Array<boolean>(have).fill(true), ...Array<boolean>(gaps).fill(false)];
}

export type Kept = { day: string; id: string };
/** The quest Home opens on: the one he was on, until it is answered and a new day has come; else the open one most worth
 *  his time (`best`). */
export function questToday(questions: Question[], kept: Kept | null, day: string, best: () => Question | undefined): Question | undefined {
  const was = kept && questions.find((q) => q.id === kept.id);
  return was && (was.status !== "done" || kept.day === day) ? was : best() ?? was ?? undefined;
}
