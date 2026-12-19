/** Ten minutes on one skill (D-new-ten-minutes): recall a part, read what you missed, your try, a recap. Each step is
 *  skippable and Stop or Esc ends it; it is a button on the skill page, never where the page opens. */
export type TenStep = "recall" | "read" | "try" | "recap";
export type Ten = { steps: TenStep[]; at: TenStep; part: number | null };

/** What each step is planned to take, shown on the strip so he can pace the ten minutes. */
export const MINUTES: Record<TenStep, number> = { recall: 3, read: 4, try: 1, recap: 2 };

/** The part to recall: one he has never recalled, in the note's order, else the one recalled longest ago. Only parts
 *  with lines under them: a bare heading has nothing to compare with. */
export function pickPart(parts: { heading: string; lines: string[] }[], recalls: { part: string; at: string }[]): number | null {
  const last = new Map<string, string>();
  for (const r of recalls) if ((last.get(r.part) ?? "") < r.at) last.set(r.part, r.at);
  let best: number | null = null;
  parts.forEach((p, i) => {
    if (!p.lines.length) return;
    if (best === null || (last.get(p.heading) ?? "") < (last.get(parts[best]!.heading) ?? "")) best = i;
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
