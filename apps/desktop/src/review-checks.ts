import { asWritten, exactOnly, factMatches, secondTry } from "./fact-check";
import type { Grade } from "./ore";
import { errorText } from "./util";

type Fact = { typed: string; expected: string; tried: boolean; show: boolean };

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

  async function fact({ typed, expected, tried, show }: Fact, check?: () => Promise<Grade | null>) {
    // Show answer shows it now: he judges any words the grader hasn't read.
    if (show) cancelFact();
    if (pending) return;
    // Equations and code alone must match as written. A second try with unchanged words keeps its first reading.
    const fresh = !!typed.trim() && typed !== firstTry;
    const ask = check && !show && fresh && !factMatches(typed, expected) && !asWritten(expected);
    let read: Grade | null = null;
    if (ask) {
      let cancel!: () => void;
      const stopped = new Promise<undefined>((resolve) => { cancel = () => resolve(undefined); });
      pending = cancel;
      const timer = setTimeout(cancel, limit);
      reading(true);
      try {
        const g = await Promise.race([check(), stopped]);
        if (g && typeof g.rating === "number") read = g;
      } catch {
        // No verdict. Show both answers and let the learner rate recall (D388).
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
    // `fresh`: words not read before, so an earlier reading isn't of them.
    return { retry, read, fresh };
  }

  /** Whether a grade marks the key points he was shown: another device may have changed them meanwhile. */
  const fits = (grade: Grade, points: number) => Array.isArray(grade.covered) && grade.covered.length === points && grade.covered.every((m) => typeof m === "boolean");

  async function explain(points: number, check: () => Promise<Grade>) {
    const at = ++grading;
    try {
      const grade = await check();
      if (at !== grading) return;
      if (!fits(grade, points))
        return { error: "Couldn’t check this one: the marks didn’t match the key points." };
      return { grade };
    } catch (e) {
      if (at !== grading) return;
      // The line it lands in offers "try again" itself.
      const why = errorText(e).replace(/ Try again(, or carry on without it)?\.$/, "");
      return { error: `Couldn’t check this one. ${why}${/[.!?]$/.test(why) ? "" : "."}` };
    }
  }

  return {
    fact, explain, fits, cancelFact,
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
  kind: "card" | "prompt"; answer: string; expected: string; read: Grade | null; tried: boolean;
  grade: Grade | null; failed: boolean; inHead: boolean; marks: (boolean | undefined)[] | null; remark: boolean; cued: number;
};

/** A suggestion only. The learner's choice goes to the scheduler (D21). */
export function suggestedRating(feedback: Feedback): number | undefined {
  const rating = fromMarks(feedback);
  return feedback.cued && rating ? Math.min(rating, 2) : rating;
}

function fromMarks({ kind, answer, expected, read, tried, grade, failed, inHead, marks, remark }: Feedback) {
  if (kind === "card") {
    if (!answer.trim()) return 1;
    if (factMatches(answer, expected) || (read?.rating ?? 0) >= 3) return tried ? 2 : 3;
    return read?.rating;
  }
  if (inHead || failed) {
    if (remark || !marks || marks.every((m) => m === undefined)) return undefined;
    const got = marks.filter(Boolean).length;
    return got === marks.length ? 3 : got ? 2 : 1;
  }
  if (!answer.trim()) return 1;
  if (!grade || !marks) return undefined;
  if (marks.every((m, i) => m === grade.covered[i])) return grade.rating;
  const got = marks.filter(Boolean).length;
  return got === marks.length ? Math.max(3, grade.rating) : got ? 2 : 1;
}
