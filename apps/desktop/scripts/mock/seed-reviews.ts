import {
  appendReview, desiredRetention, emptyState, loadParams, loadSkills, nextState, nowIso, sourcePriority, zoneOf, type Card, type FsrsState, type Library,
} from "../../../../packages/core/src/index.ts";

export type SeedReview = { card: Card; rating: 1 | 2 | 3 | 4; now: Date };

/** Writes the lines `recordReview` would (seed-library.test.ts compares them), for exercises with no reviews yet, each one's
 *  oldest first. `recordReview` reads every review made so far each time: 11,500 of them took 3 of the stress
 *  library's 3.5 minutes. */
export function recordMany(lib: Library, reviews: SeedReview[]) {
  const { skills } = loadSkills(lib), w = loadParams(lib);
  const seen = new Map<string, { retention: number; state?: FsrsState }>();
  for (const { card: { meta }, rating, now } of reviews) {
    const at = seen.get(meta.id) ?? { retention: desiredRetention(meta.skills, skills, sourcePriority(lib, meta.item)) } as { retention: number; state?: FsrsState };
    seen.set(meta.id, at);
    const before = at.state ?? emptyState(now);
    if (before.last_review && Date.parse(before.last_review) >= now.getTime()) throw new Error(`${meta.id}: its reviews must be in time order`);
    const tz = zoneOf(now);
    const after = nextState(before, now, rating, at.retention, w, tz);
    appendReview(lib, { ts: nowIso(now), card: meta.id, confidence: 2, rating, state_before: before, state_after: after, finishing: (!at.state && meta.state === "draft") || undefined, tz });
    at.state = after;
  }
}
