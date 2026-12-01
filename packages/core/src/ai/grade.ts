import { z } from "zod";
import { findCard } from "../cards.ts";
import type { Library } from "../library.ts";
import { findVariant } from "../remix.ts";
import { runAgent } from "./adapter.ts";
import { avoids, pointsOf, ratingOf } from "./rating.ts";

export { ratingOf } from "./rating.ts";

/** What the grader returns (grade@5): a yes or no per point, never a rating. Code makes the rating from
 *  them (`ratingOf`), the same way every time: asked for a score, judges agree less and vary more run to
 *  run than asked yes/no questions (CheckEval, Lee et al. EMNLP 2025; docs/research/brief-answer-grading.md). */
export const GraderOutput = z.strictObject({
  covered: z.array(z.boolean()), // one per point: the rubric's, or the model answer when there is none
  evidence: z.array(z.string()), // one per point: his words that state it, "" when not covered (D141)
  false_claim: z.string(), // what he stated that is false or contradicts the model answer, "" when nothing
  gaps: z.array(z.string()),
  feedback: z.string(),
});
type GraderOutput = z.infer<typeof GraderOutput>;

/** A proposed grade, as Review reads it: `covered` and `evidence` line up with the rubric (empty without one). */
export interface Graded { rating: number; gaps: string[]; feedback: string; covered: boolean[]; evidence: string[]; false_claim: string }

/** Turns the grader's yes/no answers into a grade: a yes it can't back with his own words is a no (an
 *  "Avoids…" point needs none), so it can't give credit without pointing at what he typed; then code rates. */
export function finish(shown: Shown, answer: string, d: GraderOutput, sure = false): Graded {
  const points = pointsOf(shown);
  const evidence = points.map((p, i) => (d.covered[i] && !avoids(p) ? quoteIn(answer, d.evidence[i] ?? "") : ""));
  const covered = points.map((p, i) => !!d.covered[i] && (avoids(p) || !!evidence[i]));
  const rating = !answer.trim() ? 1 : ratingOf(points, covered, d.false_claim, sure);
  // The model answer asked as a point of its own (no rubric, or one of only "Avoids…" points) comes first.
  const extra = points.length - shown.rubric.length;
  return { rating, gaps: d.gaps, feedback: d.feedback, false_claim: d.false_claim, covered: covered.slice(extra), evidence: evidence.slice(extra) };
}

/** Folds case, curly quotes and runs of whitespace, keeping a map back to the original offsets. */
function fold(s: string): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    // One character can lower to two (İ): each keeps the offset it came from.
    for (let c of s[i]!.toLowerCase().replace(/[‘’]/, "'").replace(/[“”]/, '"')) {
      if (/\s/.test(c)) {
        if (text.endsWith(" ")) continue;
        c = " ";
      }
      text += c;
      at.push(i);
    }
  }
  return { text, at };
}

/** The words of `answer` that `quote` copies, as `answer` spells them, or "" when it doesn't copy any:
 *  the grader's quote may differ in case, quotes or spacing, never in words (D141). */
export function quoteIn(answer: string, quote: string): string {
  const q = fold(quote.replace(/^(?:\s|…|\.\.\.)+|(?:\s|…|\.\.\.)+$/g, "")).text;
  if (!q) return "";
  const a = fold(answer);
  const i = a.text.indexOf(q);
  if (i >= 0) return answer.slice(a.at[i], a.at[i + q.length - 1]! + 1);
  return nearQuote(answer, q);
}

/** The run of his words a quote copies with his typos mended (the grader tends to quote "forgetting" where he
 *  typed "forgeting"): as many words, in order, each within a slip or two of the quote's (one from 4 letters,
 *  two from 8, none in a shorter word or a number), so credit for a right answer isn't lost to his spelling.
 *  Other words are still no quote. */
function nearQuote(answer: string, q: string): string {
  const words = [...answer.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)];
  const want = q.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
  if (!want.length || want.length > words.length) return "";
  const near = (w: string, t: string) => {
    if (w === t) return true;
    const n = t.length;
    const allowed = /\d/.test(t) ? 0 : n >= 8 ? 2 : n >= 4 ? 1 : 0;
    return allowed > 0 && edits(w, t, allowed) <= allowed;
  };
  for (let i = 0; i + want.length <= words.length; i++) {
    if (want.every((t, j) => near(words[i + j]![0].toLowerCase(), t))) {
      const last = words[i + want.length - 1]!;
      return answer.slice(words[i]!.index, last.index! + last[0].length);
    }
  }
  return "";
}

/** Edits between two words, stopping once past `max`. */
function edits(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/** What the grader sees of a card: the question, its model answer and rubric. */
export interface Shown { kind: string; question: string; model_answer: string; rubric: string[] }

/** One grading run on what the card shows (the eval calls this with its golden cards). `sure`: he tapped
 *  Sure before checking, which is what makes all points Easy. */
export async function gradeShown(lib: Library, shown: Shown, answer: string, sure = false) {
  const points = pointsOf(shown);
  const r = await runAgent(lib, {
    prompt: "grade",
    cwd: lib.root,
    schema: GraderOutput,
    input: { kind: shown.kind, question: shown.question, model_answer: shown.model_answer, points, answer },
    check: (d) =>
      d.covered.length !== points.length ? `covered needs exactly ${points.length} entries, one per point`
        : d.evidence.length !== points.length ? `evidence needs exactly ${points.length} entries, one per point ("" where not covered)`
        : null,
  });
  return { ...r, data: finish(shown, answer, r.data, sure) };
}

/** What the grader is shown for a card, or for the variant he was shown (D66): its key points. */
export function shownFor(lib: Library, cardRef: string, variantRef?: string): Shown & { card: string } {
  const card = findCard(lib, cardRef);
  const v = variantRef ? findVariant(lib, card.meta.id, variantRef) : null;
  return v ? { card: card.meta.id, kind: "prompt", question: v.question, model_answer: v.answer, rubric: v.rubric }
    : { card: card.meta.id, kind: card.meta.kind, question: card.question, model_answer: card.answer, rubric: card.rubric };
}

// Proposes a rating; never logs it (D21). `confidence` is his tap before checking (3 is Sure).
export async function gradeAnswer(lib: Library, cardRef: string, answer: string, variantRef?: string, confidence?: number) {
  const { card, ...shown } = shownFor(lib, cardRef, variantRef);
  const { data, ai } = await gradeShown(lib, shown, answer, confidence === 3);
  return { card, ...data, ai };
}
