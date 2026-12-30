// Which open question is nearest an answer, and what each has so far.
import type { Question } from "../ore";

/** The open questions, the one with the most to go on first: his own pieces, then readings that may answer it. */
export const byNear = (qs: Question[]): Question[] =>
  qs.filter((q) => q.status !== "done").sort((a, b) => b.answers.length - a.answers.length || b.matches.length - a.matches.length);

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Readings that may answer it, past the ones he has a piece from. */
export const mayAnswer = (q: Question): number => q.matches.filter((m) => !q.answers.some((a) => a.item === m.item)).length;
/** What a question has so far, in a line. */
export const soFar = (q: Question): string =>
  q.answers.length ? count(q.answers.length, "piece of an answer", "pieces of an answer") : mayAnswer(q) ? count(mayAnswer(q), "reading may answer it", "readings may answer it") : "";
