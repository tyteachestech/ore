// The checklist grader's own code (grade@5, held in PR #659), copied from its branch at
// origin/claude/project-thread-hwhrl2 (26dc4e5) so the race runs it as written: the rating made by code from the
// grader's yes/no marks, and the guard that drops a yes it can't back with his own words. If #659 merges,
// import these from src/ai instead and delete this file.
import { z } from "zod";


export const optional = (p: string) => /^optionally\b/i.test(p.trim());
export const avoids = (p: string) => /^avoids?\b/i.test(p.trim());

/** The rating the marks earn, made by code, the same way every time (never by the grader): anything false,
 *  or none of the required points, is Again; some is Hard; all is Good, and Easy when he had said Sure
 *  before checking. "Optionally…" points never count against him. Hard counts as recalled in FSRS, so a
 *  false belief has to be Again to come back soon. */
export function ratingOf(points: string[], covered: boolean[], falseClaim: string, sure = false): 1 | 2 | 3 | 4 {
  if (falseClaim.trim()) return 1;
  // An "Avoids…" point is a line not to cross, not knowledge: avoiding it earns nothing, crossing it costs Good.
  const ideas = points.map((_, i) => i).filter((i) => !avoids(points[i]!));
  const required = ideas.filter((i) => !optional(points[i]!));
  const counted = required.length ? required : ideas;
  const got = counted.filter((i) => covered[i]).length;
  if (counted.length && got === 0) return 1;
  const crossed = points.some((p, i) => avoids(p) && !covered[i]);
  return got < counted.length || crossed ? 2 : sure ? 4 : 3;
}

/** The points the grader is asked about: the rubric, with the model answer first when the rubric names no
 *  knowledge of its own (none, or only "Avoids…" points: avoiding something is no answer). */
export function pointsOf(shown: { model_answer: string; rubric: string[] }): string[] {
  return shown.rubric.some((p) => !avoids(p)) ? shown.rubric : [shown.model_answer, ...shown.rubric];
}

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

/** What the grader sees of an exercise: the question, its model answer and rubric. */
export interface Shown { kind: string; question: string; model_answer: string; rubric: string[] }
