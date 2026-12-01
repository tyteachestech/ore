import { z } from "zod";
import { findCard } from "../cards.ts";
import type { Library } from "../library.ts";
import { findVariant } from "../remix.ts";
import { runAgent } from "./adapter.ts";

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

const optional = (p: string) => /^optionally\b/i.test(p.trim());
const avoids = (p: string) => /^avoids?\b/i.test(p.trim());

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

/** The points the grader is asked about: the rubric, or the model answer itself when there is none. */
const pointsOf = (shown: Shown) => (shown.rubric.length ? shown.rubric : [shown.model_answer]);

/** Turns the grader's yes/no answers into a grade: a yes it can't back with his own words is a no (an
 *  "Avoids…" point needs none), so it can't give credit without pointing at what he typed; then code rates. */
export function finish(shown: Shown, answer: string, d: GraderOutput, sure = false): Graded {
  const points = pointsOf(shown);
  const evidence = points.map((p, i) => (d.covered[i] && !avoids(p) ? quoteIn(answer, d.evidence[i] ?? "") : ""));
  const covered = points.map((p, i) => !!d.covered[i] && (avoids(p) || !!evidence[i]));
  const rating = !answer.trim() ? 1 : ratingOf(points, covered, d.false_claim, sure);
  const own = shown.rubric.length > 0;
  return { rating, gaps: d.gaps, feedback: d.feedback, false_claim: d.false_claim, covered: own ? covered : [], evidence: own ? evidence : [] };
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
  return i < 0 ? "" : answer.slice(a.at[i], a.at[i + q.length - 1]! + 1);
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
