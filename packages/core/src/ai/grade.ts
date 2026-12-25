import { z } from "zod";
import { findCard } from "../cards.ts";
import type { Library } from "../library.ts";
import { checkShown, findVariant } from "../remix.ts";
import { runAgent } from "./adapter.ts";

export const GradeOutput = z.strictObject({
  rating: z.number().int().min(1).max(4),
  gaps: z.array(z.string()),
  feedback: z.string(),
  covered: z.array(z.boolean()), // one per rubric point, in order (D59); empty without a rubric
  evidence: z.array(z.string()), // one per rubric point: his words that state it, "" when not covered (D141)
});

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

/** One grading run on what the card shows (the eval calls this with its golden cards). */
export function gradeShown(lib: Library, shown: Shown, answer: string) {
  return runAgent(lib, {
    prompt: "grade",
    cwd: lib.root,
    schema: GradeOutput,
    input: { ...shown, answer },
    check: (d) =>
      d.covered.length !== shown.rubric.length ? `covered needs exactly ${shown.rubric.length} entries, one per rubric point`
        : d.evidence.length !== shown.rubric.length ? `evidence needs exactly ${shown.rubric.length} entries, one per rubric point ("" where not covered)`
        : null,
  });
}

/** What the grader is shown for a card, or for the variant he was shown (D66): its key points. */
export function shownFor(lib: Library, cardRef: string, variantRef?: string, expected?: string): Shown & { card: string } {
  const card = findCard(lib, cardRef);
  const v = variantRef ? findVariant(lib, card.meta.id, variantRef) : null;
  checkShown(expected, card, v);
  return v ? { card: card.meta.id, kind: "prompt", question: v.question, model_answer: v.answer, rubric: v.rubric }
    : { card: card.meta.id, kind: card.meta.kind, question: card.question, model_answer: card.answer, rubric: card.rubric };
}

// Proposes a rating; never logs it (D21).
export async function gradeAnswer(lib: Library, cardRef: string, answer: string, variantRef?: string, expected?: string) {
  const { card, ...shown } = shownFor(lib, cardRef, variantRef, expected);
  const { data, ai } = await gradeShown(lib, shown, answer);
  // Only words he wrote, for a point marked covered: a quote it can't find in his answer is dropped.
  const evidence = shown.rubric.map((_, i) => (data.covered[i] ? quoteIn(answer, data.evidence[i] ?? "") : ""));
  return { card, ...data, evidence, ai };
}
