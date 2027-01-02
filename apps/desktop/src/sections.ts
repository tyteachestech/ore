// A video's or recording's sections on its scrubber (D285): the outline's headings at the
// time their first word is spoken, so hovering the bar says where in the talk a point is.

export type Section = { t: number; title: string };

/** The outermost heading level the transcript has: a talk's chapters, not every sub-point. */
export function topLevel(levels: number[]): number {
  return levels.length ? Math.min(...levels) : 0;
}

/** Sections in time order, one per moment, the first kept when two headings share a time. */
export function byTime(list: Section[]): Section[] {
  const out: Section[] = [];
  for (const s of [...list].sort((a, b) => a.t - b.t)) if (s.title && (!out.length || s.t > out[out.length - 1]!.t)) out.push(s);
  return out;
}

/** The section playing at `t`: the last one that has started, or none before the first. */
export function sectionAt(list: Section[], t: number): string | undefined {
  let title: string | undefined;
  for (const s of list) {
    if (s.t > t) break;
    title = s.title;
  }
  return title;
}

/** Where a step between sections goes: the next one's start, or back to this one's, and from its first 3 seconds to the
 *  one before (a music player's back). Undefined past the last. */
export function sectionStep(list: Section[], t: number, by: 1 | -1): number | undefined {
  const starts = list.some((s) => s.t < 1) ? list.map((s) => s.t) : [0, ...list.map((s) => s.t)];
  return by > 0 ? starts.find((s) => s > t + 0.5) : starts.findLast((s) => s < t - 3) ?? 0;
}

/** A few pixels of leeway either side of a mark, even on a long audiobook. At the same
 *  instant the last tick is the one drawn on top. The rest of the bar still names its section. */
export function tickAt<T extends { t: number }>(ticks: T[], time: number, total: number, width: number): T | undefined {
  let nearest: T | undefined;
  let distance = 6 * total / width;
  for (const tick of ticks) {
    const d = Math.abs(time - tick.t);
    if (tick.t >= 0 && tick.t <= total && d <= distance) {
      distance = d;
      nearest = tick;
    }
  }
  return nearest;
}

/** The tip's centre along the bar, kept whole inside it. */
export function tipX(x: number, bar: number, tip: number): number {
  return Math.max(tip / 2, Math.min(x, bar - tip / 2));
}
