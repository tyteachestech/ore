import { useSyncExternalStore } from "react";
import type { Try } from "./ore";

/** "Did you try it?" is asked about one try at most once a day, wherever it comes up (Review's check-in, D324, or
 *  Ten minutes' Your try, D442), and not in the days after he wrote how it went (F2285: in the learning-week
 *  rehearsal it was asked twice one morning, and again two days after his write-up). Tyler's yes, 2026-12-22 (D-new-try-asked). */
const ASKED = "ore.try-asked";
/** Days a try rests after he wrote how it went: a try is a thing done over days, so asking the next morning nags.
 *  A guess for now; reopen if tries he is using go unasked for too long. */
export const REST_DAYS = 3;

const dayOf = (ts: string | number) => new Date(ts).toLocaleDateString("sv");

/** He wrote how it went (a use, or "it's mine", which marks it done) less than REST_DAYS ago. */
export function resting(t: Pick<Try, "uses" | "done_at">, now = Date.now()): boolean {
  const last = (t.uses ?? []).reduce((m, u) => (u.ts > m ? u.ts : m), t.done_at ?? "");
  return !!last && now - Date.parse(last) < REST_DAYS * 86_400_000;
}

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(ASKED) ?? "null") as { day?: string; ids?: string[] } | null;
    return v?.day === dayOf(Date.now()) && Array.isArray(v.ids) ? v.ids : [];
  } catch {
    return [];
  }
}

export const askedToday = (id: string) => read().includes(id);

// A screen that shows Ten minutes follows a question asked elsewhere meanwhile (Review's check-in over the skill page).
const heard = new Set<() => void>();
let version = 0;
const listen = (f: () => void) => (heard.add(f), () => void heard.delete(f));

/** Count a question that reached the screen. */
export function markAsked(id: string) {
  try {
    const ids = read();
    if (!ids.includes(id)) localStorage.setItem(ASKED, JSON.stringify({ day: dayOf(Date.now()), ids: [...ids, id] }));
    version++;
    for (const f of heard) f();
  } catch {
    // Asked again later today: no harm.
  }
}

/** Worth asking about now: not asked today, and not just written up. */
export const askable = (t: Pick<Try, "id" | "uses" | "done_at">, now = Date.now()) => !askedToday(t.id) && !resting(t, now);

/** `askable`, drawn again when a question is asked anywhere in the app. */
export function useAskable(t: Pick<Try, "id" | "uses" | "done_at"> | undefined): boolean {
  useSyncExternalStore(listen, () => version);
  return !!t && askable(t);
}
