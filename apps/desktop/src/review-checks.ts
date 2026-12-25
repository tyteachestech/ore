import { exactOnly, factMatches, secondTry } from "./fact-check";
import type { Grade } from "./ore";
import { errorText } from "./util";

type Fact = { typed: string; expected: string; tried: boolean; show: boolean; firstRead?: Grade | null };

// Core's checkShown refused this particular attempt. Retrying the same question cannot fix it.
export const changedExercise = (why?: string | null) => !!why?.includes("This exercise changed elsewhere.");

/** Attempts and pending feedback belong to one showing, including when Later brings back
 *  the same exercise. A late reply must never finish a newer check or change its suggestion. */
export function reviewChecks(reading: (busy: boolean) => void, limit = 12_000) {
  let turn = 0, grading = 0;
  let firstTry = "";
  let pending: (() => void) | undefined;

  function cancelFact() {
    if (!pending) return;
    pending();
    pending = undefined;
    reading(false);
  }

  async function fact({ typed, expected, tried, show, firstRead }: Fact, check?: () => Promise<Grade | null>) {
    if (pending) return;
    // Show answer restores the first words if he cleared the box. Only those words keep their grade.
    const same = tried && (typed === firstTry || (show && !typed.trim()));
    const ask = check && typed.trim() && !same && !factMatches(typed, expected) && !exactOnly(expected);
    let read = same ? firstRead ?? null : null;
    let error: string | undefined;
    if (ask) {
      let cancel!: () => void;
      const stopped = new Promise<undefined>((resolve) => { cancel = () => resolve(undefined); });
      pending = cancel;
      const timer = setTimeout(cancel, limit);
      reading(true);
      try {
        const g = await Promise.race([check(), stopped]);
        if (g && typeof g.rating === "number") read = g;
      } catch (e) {
        // No verdict. Show both answers and let the learner rate recall (D388).
        const why = errorText(e);
        if (changedExercise(why)) error = why;
      } finally {
        clearTimeout(timer);
      }
      if (pending !== cancel) return;
      pending = undefined;
      reading(false);
    }
    // Only a graded miss or an exact exercise warrants another try (D372, D388).
    const retry = !show && !tried && (read ? read.rating < 3 : exactOnly(expected)) && secondTry(typed, expected);
    if (retry) firstTry = typed;
    return { retry, read, asked: !!ask, error };
  }

  async function explain(points: number, check: () => Promise<Grade>) {
    const at = ++grading;
    try {
      const grade = await check();
      if (at !== grading) return;
      if (!Array.isArray(grade.covered) || grade.covered.length !== points || grade.covered.some((m) => typeof m !== "boolean"))
        return { error: "Couldn’t check this one: the marks didn’t match the key points." };
      return { grade };
    } catch (e) {
      if (at !== grading) return;
      const why = errorText(e);
      if (changedExercise(why)) return { error: why };
      return { error: e instanceof TypeError || e instanceof SyntaxError ? "Couldn’t check this one: got an unexpected reply." : `Couldn’t check this one. ${why}${/[.!?]$/.test(why) ? "" : "."}` };
    }
  }

  return {
    fact, explain, cancelFact,
    get firstTry() { return firstTry; },
    get turn() { return turn; },
    restore(typed: string) { firstTry = typed; },
    edited() { grading++; },
    reset() {
      turn++;
      grading++;
      firstTry = "";
      cancelFact();
    },
  };
}

type Feedback = {
  kind: "card" | "prompt"; answer: string; expected: string; rubric: string[]; read: Grade | null; tried: boolean;
  grade: Grade | null; failed: boolean; inHead: boolean; marks: (boolean | undefined)[] | null; remark: boolean; cued: number;
};

/** A suggestion only. The learner's choice goes to the scheduler (D21). */
export function suggestedRating(feedback: Feedback): number | undefined {
  const rating = fromMarks(feedback);
  return feedback.cued && rating ? Math.min(rating, 2) : rating;
}

// Optional details keep their individual marks and evidence but never lower
// the rating (grade.md). Use the same subset in the warning and spoken total.
export function requiredMarks(rubric: string[], marks: (boolean | undefined)[]) {
  return marks.filter((_, i) => !/^\s*optionally\b/i.test(rubric[i] ?? ""));
}

function fromMarks({ kind, answer, expected, rubric, read, tried, grade, failed, inHead, marks, remark }: Feedback) {
  if (kind === "card") {
    if (!answer.trim()) return 1;
    if (factMatches(answer, expected) || (read?.rating ?? 0) >= 3) return tried ? 2 : 3;
    return read?.rating;
  }
  const manual = inHead || failed;
  if (!manual && !answer.trim()) return 1;
  if (!marks || (manual ? remark : !grade)) return undefined;

  const points = requiredMarks(rubric, marks);
  if (!manual && grade) {
    const covered = requiredMarks(rubric, grade.covered);
    if (points.every((m, i) => m === covered[i])) return grade.rating;
  }
  if (points.every(m => m === undefined)) return undefined;
  const got = points.filter(Boolean).length;
  if (got < points.length) return got ? 2 : 1;
  return manual ? 3 : Math.max(3, grade?.rating ?? 3);
}
