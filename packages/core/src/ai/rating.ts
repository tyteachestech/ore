// The rating the grader's marks earn (D-new-grade-checklist). Pure, so Review re-rates his own marks the
// same way (apps/desktop/src/Review.tsx) and the grade can't say one thing while his marks say another.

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
