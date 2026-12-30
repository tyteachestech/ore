import { useEffect, useState, useSyncExternalStore } from "react";
import { askAhead, orAhead } from "./ahead";
import { planOf } from "./Forge";
import { loadPath } from "./home-path";
import type { ReviewSettings } from "../../../packages/cli/src/answers";
import { ore, PHONE, type Try } from "./ore";
import { pickArgs } from "./review-session";
import { kept, load, save, useDay, useLibraryChanges } from "./util";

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

/** Whether Ore may ask about his plans at all: Settings › Review › Ask about your plans. No if it can't be read. */
export function asksPlans(checkingIn?: () => boolean) {
  // Only the check-in can take the picker's read. Ten minutes may be open underneath it.
  // Leaving Review wakes the library. Don't retry a now stale read for a check-in he left.
  const read: Promise<{ review: ReviewSettings }> = checkingIn && !PHONE
    ? orAhead((...args) => checkingIn() ? ore(...args) : Promise.reject(), ["settings"])
    : ore("settings");
  return read.then((d) => d?.review?.ask_plans !== false, () => false);
}
/** The same for a screen: no until it is read. */
export function useAsksPlans(): boolean {
  const [enabled, setEnabled] = useState(false);
  const changes = useLibraryChanges();
  useEffect(() => {
    let live = true;
    void asksPlans().then((yes) => { if (live) setEnabled(yes); });
    return () => { live = false; };
  }, [changes]);
  return enabled;
}

/** `askable`, drawn again when a question is asked anywhere in the app. */
export function useAskable(t: Pick<Try, "id" | "uses" | "done_at"> | undefined): boolean {
  useDay();
  useSyncExternalStore(listen, () => version);
  return !!t && askable(t);
}

/** Tries whose plan the end of a review asked for from memory, said or skipped, for as long as each then rests. */
const planAsked = kept<true>("ore.try-plan-asked", REST_DAYS * 86_400_000);
export const markPlanAsked = (id: string) => planAsked.set(id, true);
/** The plan to ask about first, one rule for every place that asks: the one on today's path, so Home and Review speak of the
 *  same plan, then the one he has left alone longest. */
export const firstAsked = (tries: Try[]): Try | undefined => {
  const todays = loadPath(dayOf(Date.now())).plan;
  return tries.find((t) => t.id === todays) ?? [...tries].sort((a, b) => a.ts.localeCompare(b.ts))[0];
};
/** The one to ask for now (D476): new, or not used for REST_DAYS. */
export const planToSay = (tries: Try[]): Try | undefined =>
  firstAsked(tries.filter((t) => planOf(t) && !resting(t) && !planAsked.get(t.id)));

/** Review's check-in comes once a day (D324). */
const CHECKED_IN = "ore.try-checkin";
export const checkedIn = () => load(CHECKED_IN) === dayOf(Date.now());
export const checkIn = () => save(CHECKED_IN, dayOf(Date.now()));

const plans = (pick: string[] | null) => ["tries", "--now", ...pickArgs(pick)];
/** What he is trying now, asked for as What to review opens: the check-in holds the first exercise until it knows. */
export const plansAhead = (pick: string[] | null) => void (checkedIn() || askAhead(...plans(pick)));
/** The plans in `pick`; none if they can't be read, which must not hold up a review. */
export const plansFor = (pick: string[] | null) => orAhead<Try[]>(ore, plans(pick)).catch(() => []);
