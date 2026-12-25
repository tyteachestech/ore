import { useSyncExternalStore } from "react";
import { ore, type Try } from "./ore";
import { pickArgs } from "./review-session";

/** "Did you try it?" is asked about one try at most once a day, wherever it comes up (Review's check-in, D324, or
 *  Ten minutes' Your try, D442), and not in the days after he wrote how it went (F2301: in the learning-week
 *  rehearsal it was asked twice one morning, and again two days after his write-up). Tyler's yes, 2026-12-22 (D456). */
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

/** Review's check-in comes once a day (D324). */
const CHECKED_IN = "ore.try-checkin";
export function checkedIn(): boolean {
  try {
    return localStorage.getItem(CHECKED_IN) === dayOf(Date.now());
  } catch {
    return false;
  }
}
export function checkIn() {
  try {
    localStorage.setItem(CHECKED_IN, dayOf(Date.now()));
  } catch {
    // Asked again next session: no harm.
  }
}

/** What he is trying now, asked for as What to review opens: the check-in holds the first exercise until it knows,
 *  which on a big library was a quarter of the wait. Used once, for the pick it was read for, while it is fresh. */
let ahead: { pick: string; at: number; plans: Promise<Try[]> } | null = null;
const readPlans = (pick: string[] | null) => ore<Try[]>("tries", "--now", ...pickArgs(pick)).catch(() => []);
export function plansAhead(pick: string[] | null) {
  if (!checkedIn()) ahead = { pick: JSON.stringify(pick), at: Date.now(), plans: readPlans(pick) };
}
/** The plans in `pick`; none if they can't be read, which must not hold up a review. */
export function plansFor(pick: string[] | null): Promise<Try[]> {
  const had = ahead;
  ahead = null;
  return had?.pick === JSON.stringify(pick) && Date.now() - had.at < 60_000 ? had.plans : readPlans(pick);
}
