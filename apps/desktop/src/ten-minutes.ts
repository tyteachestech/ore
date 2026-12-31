/** Ten minutes on one skill (D442): recall a part, read what you missed, your try, a recap. Each step is
 *  skippable and Stop or Esc ends it; it is a button on the skill page, never where the page opens. */
export type TenStep = "recall" | "read" | "try" | "recap";
export type Ten = { steps: TenStep[]; at: TenStep; part: number | null; /** The try it asked about: its step stays to come back to until he writes how it went. */ opened?: string };

/** What each step is planned to take, shown on the strip so he can pace the ten minutes. */
export const MINUTES: Record<TenStep, number> = { recall: 3, read: 4, try: 1, recap: 2 };

/** Each part's latest recall, by its place in the note. Parts of one name are told apart by the lines a recall was
 *  checked against, then by how many there were (one part can stand inside another). It counts for each it fits
 *  equally: they hold the same. One that fits none of them any more is no part's, so none is passed over as recalled. */
export function latestRecalls<R extends { part: string; at: string; lines?: string[] }>(parts: { heading: string; lines: string[] }[], recalls: readonly R[]): (R | undefined)[] {
  const out = parts.map((): R | undefined => undefined);
  for (const r of recalls) {
    const same = parts.flatMap((p, i) => (p.heading === r.part ? [{ i, fits: p.lines.filter((l) => r.lines?.includes(l)).length, off: Math.abs(p.lines.length - (r.lines?.length ?? 0)) }] : [])).sort((a, b) => b.fits - a.fits || a.off - b.off);
    const top = same[0];
    if (!top || (same.length > 1 && !top.fits)) continue;
    for (const s of same) if (s.fits === top.fits && s.off === top.off && (out[s.i]?.at ?? "") < r.at) out[s.i] = r;
  }
  return out;
}

/** The part to recall: one he has never recalled, in the note's order, else the one recalled longest ago. Only parts
 *  with lines under them: a bare heading has nothing to compare with. */
export function pickPart(parts: { heading: string; lines: string[] }[], recalls: { part: string; at: string; lines?: string[] }[]): number | null {
  const last = latestRecalls(parts, recalls);
  let best: number | null = null;
  parts.forEach((p, i) => {
    if (!p.lines.length) return;
    if (best === null || (last[i]?.at ?? "") < (last[best]?.at ?? "")) best = i;
  });
  return best;
}

/** The steps that can happen: Recall and Read only with a part, Your try only with a try in the works. Nothing to
 *  recall and nothing being tried leaves only a recap of nothing: no plan. */
export function planTen(part: number | null, hasTry: boolean): Ten | null {
  const steps: TenStep[] = [...(part !== null ? (["recall", "read"] as const) : []), ...(hasTry ? (["try"] as const) : []), "recap"];
  return steps.length > 1 ? { steps, at: steps[0]!, part } : null;
}

/** The step after `from`. Read is reached from the compare itself, so going on from Recall passes it. */
export function afterStep(ten: Ten, from: TenStep): TenStep {
  const rest = ten.steps.slice(ten.steps.indexOf(from) + 1).filter((s) => s !== "read");
  return rest[0] ?? "recap";
}
