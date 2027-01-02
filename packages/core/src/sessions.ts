import { explanationPair, explanationQuestion, recalledFirst } from "./then-now.ts";
export { THEN_NOW_BACK_DAYS } from "./then-now.ts";
import { returnAfter, returnRecall } from "./return.ts";
import { readFileSync, unlinkSync } from "node:fs";
import { appendJsonl, deviceLog, historyFiles, readJsonl, requireLocal, writeAtomic } from "./fsutil.ts";
import { localDay, nowIso, ulid } from "./ids.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { readReviews } from "./reviews.ts";
import { findCard } from "./cards.ts";
import { findItem } from "./items.ts";
import { findVariant } from "./remix.ts";
import { loadParams, merged, retrievability } from "./scheduler.ts";
import { desiredRetention, loadSkills, reviewSettings, sourcePriority, type Skill } from "./skills.ts";
import { ACTIVE_CAP_MS, sessionQueue } from "./study.ts";
import { shown, type GemGrade } from "./today.ts";

export interface SessionReceipt {
  type: "start" | "end";
  id: string;
  ts: string;
  reviews?: number;
  explained?: number;
  applied?: number;
  /** Last review before this return session; survives ratings and reopening. */
  return_after?: string;
  return_recall?: { recalled: number; answered: number };
  /** End receipts (D62): cards he passed this session, and those passed after fading well below their
   *  own target (see `rescuedAt`). */
  kept?: number;
  rescued?: number;
  /** Cards whose first answer this session was a miss, when any. The end screen's list (`sessionMissed`) leaves
   *  out what it can't show, so its length is no count (D462). */
  missed_count?: number;
  /** Cards that became solid memories this session (stability reached 21 days, D90), as each card's
   *  first skill, so the end screen can show one cut gem in that skill's colour. */
  cut?: string[];
  /** Per `cut` gem, its grade (D197): mended when it had been solid before and was missed since, polished when
   *  he has passed it as a remix. Absent when every one is a plain cut. */
  grades?: GemGrade[];
  /** Gems that were solid already and were polished this session (their first passed remix), as each one's first skill (D197). */
  polished?: string[];
  /** How much longer the cards he passed this session now last than before it, in whole days added up
   *  (FSRS stability); a miss takes nothing off it (D197). */
  depth_days?: number;
  /** The part of `depth_days` from exercises he answered after today's goal had closed (D246): the end
   *  screen says how much of the session was extra. Absent when none was. */
  depth_extra_days?: number;
  /** The memories kept this session by each card's first skill, most first: the end screen names them one
   *  skill at a time. Absent when none was kept. */
  kept_skills?: { skill: string; n: number }[];
  /** The skills its cards are filed under beyond each one's first: a level counts a card in every skill it has,
   *  so a level reached there is this session's too. Of the cards it kept, cut or polished; absent when none has a second skill. */
  other_skills?: string[];
  /** The longest gap, in whole days, between a card he passed this session and when he last saw it (D177):
   *  the end screen names it, so spacing's delayed gain is something he sees. */
  longest_days?: number;
  /** That exercise's question, in the words he was asked, so the mole can name it (D462). Absent for a
   *  figure exercise, whose question means nothing without its picture. */
  longest_question?: string;
  /** Nothing was left to review when the session ended (D60). A later Undo can revoke daily goal credit. */
  caught_up?: boolean;
  /** First and latest own explanations at least six months apart, at most once every four weeks. */
  then_now?: { card: string; question: string; then_ts: string; then: string; now: string };
}

/** Then and now shows at most once in this many days (D248). */
export const THEN_NOW_EVERY_DAYS = 28;

export const RESCUE_BELOW = 0.85;
/** A card is rescued when its recall chance had fallen under 85% and at least 5 points under the
 *  retention its skill aims for. Without the second part, every on-time P3 review (aimed at 0.80, D22)
 *  would count as a rescue. */
/** A session's end receipt: its counts are always written. */
export type EndReceipt = SessionReceipt & { type: "end"; reviews: number; kept: number; rescued: number };

export const rescuedAt = (target: number) => Math.min(RESCUE_BELOW, target - 0.05);

type SessionEvent = SessionReceipt | { type: "reopen"; id: string; ts: string };

function sessionEvents(lib: Library): SessionEvent[] {
  return historyFiles(paths.sessions(lib), "session")
    .flatMap((f) => readJsonl<SessionEvent>(f))
    .filter((s) => typeof s.ts === "string" && typeof s.id === "string");
}

export function readSessions(lib: Library): SessionReceipt[] {
  // End and reopen are successive states of one ending. The start still counts once.
  const latest = new Map<string, SessionEvent>();
  for (const r of sessionEvents(lib)) {
    const k = `${r.type === "reopen" ? "end" : r.type} ${r.id}`;
    const had = latest.get(k);
    if (!had || r.ts > had.ts) latest.set(k, r);
  }
  return [...latest.values()].filter((r): r is SessionReceipt => r.type !== "reopen").sort((a, b) => a.ts.localeCompare(b.ts));
}

/** Keep successive end/reopen writes ordered even within one clock tick (or after a clock correction). */
function nextEndingTime(lib: Library, id: string, now: Date): string {
  const last = sessionEvents(lib).filter((r) => r.id === id && r.type !== "start").reduce((at, r) => Math.max(at, Date.parse(r.ts) || 0), 0);
  return nowIso(new Date(Math.max(now.getTime(), last + 1)));
}

/** Opens an ended session again, so a rating taken back on the end screen (⌘Z) returns him to that
 *  session's cards; its next end writes a new receipt that replaces the first. */
export function reopenSession(lib: Library, id: string): Promise<void> {
  return withLock(paths.lock(lib), () => {
    if (!readSessions(lib).some((r) => r.type === "start" && r.id === id)) throw new Error(`no session ${id}`);
    const ids = openSessionIds(lib);
    const ts = nextEndingTime(lib, id, new Date());
    appendJsonl(deviceLog(paths.sessionLog(lib, new Date(ts))), { type: "reopen", id, ts });
    // Another window's session open meanwhile (the quick quiz) stays the default; the app names its own.
    if (!ids.includes(id)) writeAtomic(paths.openSession(lib), [id, ...ids].join("\n"));
  });
}

// The sessions open now live in .ore/session, one id a line, the last started last: a review given no session
// attaches to that one. Two windows can each have one open (the main window and the quick quiz, D76), so the
// app names its own by id, and the quick quiz (a `stack` start) ending leaves the main window's open beneath it
// (its relearn passes past midnight, Codex deep scan 3). Read without the lock (a review asks which session it belongs to),
// so the file may go between a check and the read: an end in another window, or the one before it, removing it
// (CI, a review that opened on "ENOENT … .ore/session"). Gone is the same as none.
// Only an id whose start receipt is in the logs is open: a restore from the library's history (D5) can take the
// receipt back while the gitignored marker still names it (history recovery pass, restore-03).
export function openSessionIds(lib: Library, receipts?: SessionReceipt[]): string[] {
  let ids: string[];
  try {
    ids = readFileSync(paths.openSession(lib), "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  if (!ids.length) return ids;
  // A crash after the end receipt can leave its marker behind. The log wins, even when a
  // clock correction put the end before its start. A reopen removes the end from readSessions.
  const log = receipts ?? readSessions(lib);
  const started = new Set(log.filter((r) => r.type === "start").map((r) => r.id));
  for (const r of log) if (r.type === "end") started.delete(r.id);
  return ids.filter((id) => started.has(id));
}

export function openSessionId(lib: Library): string | null {
  return openSessionIds(lib).at(-1) ?? null;
}

// Starting, ending and reopening read and write .ore/session under the library lock, so one window's
// end never removes the pointer another window's start has just written.
// A plain start (the main window, the phone, /ore) replaces the list, so a session left open by ⌘Q or a crash goes
// at the next start. `stack` (the quick quiz, D76) keeps the sessions open beneath it, so the main window's stays open.
export function startSession(lib: Library, now = new Date(), opts: { stack?: boolean } = {}): Promise<SessionReceipt> {
  return withLock(paths.lock(lib), () => {
    requireLocal(paths.sessions(lib));
    const stack = opts.stack ? openSessionIds(lib) : [];
    const return_after = returnAfter(readReviews(lib), readSessions(lib), now);
    const r: SessionReceipt = { ...(return_after ? { return_after } : {}), type: "start", id: ulid(now.getTime()), ts: nowIso(now) };
    appendJsonl(deviceLog(paths.sessionLog(lib, now)), r);
    writeAtomic(paths.openSession(lib), [...stack, r.id].join("\n"));
    return r;
  });
}

/** The first session end with reviews this week (Monday on, local time): where calibration shows, at most weekly (D69). */
export function firstEndThisWeek(lib: Library, now = new Date()): boolean {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return readSessions(lib).filter((s) => s.type === "end" && (s.reviews ?? 0) > 0 && Date.parse(s.ts) >= monday.getTime() && Date.parse(s.ts) <= now.getTime()).length === 1;
}

/** The most one exercise adds to a session's depth (D246). Uncapped, one Good on an old exercise outweighed
 *  twenty young ones and an Easy paid more than a Good, so the sum followed the library's age and how
 *  generous his ratings were. Capped, it follows how many memories the session made stronger. */
export const DEPTH_CAP_DAYS = 30;

/** Ends session `id` (the last one opened by default), taking only its own id out of the open file. */
export function endSession(lib: Library, now = new Date(), caughtUp: boolean | "check" = false, which?: string): Promise<EndReceipt> {
  return withLock(paths.lock(lib), () => {
    // A rating or Undo from another window cannot slip between checking the queue and writing the receipt.
    const checked = caughtUp === "check" ? sessionQueue(lib, now) : { caughtUp, items: undefined };
    return receipt(lib, now, checked.caughtUp, which ?? openSessionId(lib), checked.items);
  });
}

/** What he missed in a session (D373): each exercise whose first answer in it was Again, in the
 *  order he met them, with its answer, for the end screen to show once more. A relearn pass he then got right
 *  leaves it here: it was still a miss today. Read from the log, so a rating taken back is gone from it; an
 *  exercise whose file is gone since is left out, and so is a figure exercise. */
export function sessionMissed(lib: Library, id: string): { card: string; question: string; answer: string; item?: string; source?: string; at?: string }[] {
  const first = new Map<string, { rating: number; variant?: string }>();
  for (const x of readReviews(lib)) if (x.session === id && !first.has(x.card)) first.set(x.card, x);
  return [...first].flatMap(([card, { rating, variant }]) => {
    if (rating !== 1) return [];
    try {
      const c = findCard(lib, card);
      // A figure exercise (D166) asks about a part of a picture: without the picture its row says nothing.
      if (c.meta.figure) return [];
      // A remix (D66) in the words he saw; the original's if that version is gone since.
      let shown: { question: string; answer: string } = c;
      if (variant) try { shown = findVariant(lib, card, variant); } catch {}
      let source: string | undefined; // its title, the link the list shows; none for a source that is gone
      if (c.meta.item) try { source = findItem(lib, c.meta.item).meta.title; } catch {}
      return [{ card, question: shown.question, answer: shown.answer, item: c.meta.item, ...(source ? { source } : {}), ...(c.meta.annotation ? { at: c.meta.annotation } : {}) }];
    } catch {
      return [];
    }
  });
}

/** When each exercise reviewed in session `id` comes back, and its first skill, soonest first: the end screen puts them on
 *  the days ahead. A retired or deleted one comes back no more, so it has no day. */
export function sessionAhead(lib: Library, id: string): { due: string; skill: string }[] {
  const all = readReviews(lib), own = new Set(all.filter((x) => x.session === id).map((x) => x.card));
  // As the queue has it: reviews another device sent since, some made earlier, move the day.
  const last = new Map<string, string>();
  for (const x of merged(all.filter((x) => own.has(x.card)), retentions(lib, loadSkills(lib).skills), loadParams(lib))) last.set(x.card, x.state_after.due);
  return [...last].flatMap(([card, due]) => {
    try {
      const { state, skills } = findCard(lib, card).meta;
      return state === "retired" ? [] : [{ due, skill: skills[0] ?? "" }];
    } catch {
      return [];
    }
  }).sort((x, y) => Date.parse(x.due) - Date.parse(y.due));
}

/** The target recall of an exercise, undefined for one whose file is gone. */
function retentions(lib: Library, skills: Skill[], items?: ReturnType<typeof sessionQueue>["items"]): (card: string) => number | undefined {
  const known = new Map<string, number | undefined>();
  return (card) => {
    if (known.has(card)) return known.get(card);
    let k: number | undefined;
    try {
      const { skills: own, item } = findCard(lib, card).meta;
      k = desiredRetention(own, skills, items ? items.get(item)?.priority : sourcePriority(lib, item));
    } catch {
      k = undefined;
    }
    known.set(card, k);
    return k;
  };
}

function receipt(lib: Library, now: Date, caughtUp: boolean, id: string | null, items?: ReturnType<typeof sessionQueue>["items"]): EndReceipt {
  if (!id) throw new Error("no open session (ore session start)");
  if (!readSessions(lib).some((r) => r.type === "start" && r.id === id)) throw new Error(`no session ${id}`);
  const w = loadParams(lib);
  const skills = loadSkills(lib).skills;
  const retention = retentions(lib, skills, items);
  const target = (card: string) => retention(card) ?? 0.9; // a card file gone since: the default target
  // Its gems read the merged history (`merged`), as Home's do.
  const all = merged(readReviews(lib), retention, w);
  const own = all.filter((x) => x.session === id);
  // A card counts once, by its first answer this session; a relearn pass doesn't make it kept.
  const first = new Map([...own].reverse().map((x) => [x.card, x]));
  const kept = [...first.values()].filter((x) => x.rating > 1);
  // More than a day late, too: one missed yesterday has nearly faded by its day, and he had it right yesterday.
  const rescued = kept.filter((x) => x.state_before.reps > 0 && Date.parse(x.ts) - Date.parse(x.state_before.due) > 864e5 && retrievability(x.state_before, new Date(x.ts), 0.9, w) < rescuedAt(target(x.card)));
  // Solid before its first answer this session, or not; solid after its last one.
  const last = new Map(own.map((x) => [x.card, x]));
  const skillsOf = (card: string) => {
    try {
      return findCard(lib, card).meta.skills;
    } catch {
      return [];
    }
  };
  const skillOf = (card: string) => skillsOf(card)[0] ?? "";
  const proofCards = [...first.keys()].flatMap((id) => {
    try { const c = findCard(lib, id); return [{ id, kind: c.meta.kind, skills: ["session"] }]; }
    catch { return []; }
  });
  const ownReviews = new Set(own);
  const proofs = { explained: 0, applied: 0 };
  shown(proofCards, all, "session", [], (r, kind) => { if (ownReviews.has(r as (typeof all)[number])) proofs[kind]++; });
  const gain = (x: (typeof kept)[number]) => Math.min(DEPTH_CAP_DAYS, Math.max(0, last.get(x.card)!.state_after.stability - x.state_before.stability));
  const depth = Math.round(kept.reduce((n, x) => n + gain(x), 0));
  // Past the goal (D246): answered once its day's active time had already reached it, each local day
  // of a session that runs past midnight on its own. An off day has no goal.
  const settings = reviewSettings(lib);
  const days = new Set(own.map((x) => localDay(x.ts)));
  const pastGoal = new Set<string>();
  const active = new Map<string, number>();
  for (const x of all) {
    const day = localDay(x.ts);
    if (!days.has(day)) continue;
    const off = settings.weekdays_only && [0, 6].includes(new Date(`${day}T12:00:00`).getDay());
    const so = active.get(day) ?? 0;
    if (!off && so >= settings.goal_minutes * 60_000) pastGoal.add(x.ts + x.card);
    active.set(day, so + Math.min(x.elapsed_ms ?? 0, ACTIVE_CAP_MS));
  }
  const extra = Math.round(kept.filter((x) => pastGoal.has(x.ts + x.card)).reduce((n, x) => n + gain(x), 0));
  // A comparison stays rare on the end screen; it remains available on the skill. Only for one he recalled at its
  // first answer: a retry minutes after a miss, in this session or the one before, is no recall after months.
  const pairShown = readSessions(lib).some((r) => r.type === "end" && r.id !== id && r.then_now && +now - Date.parse(r.ts) < THEN_NOW_EVERY_DAYS * 864e5);
  const recalled = recalledFirst(all);
  const thenNow = pairShown ? undefined : explanationPair(all, (r) => explanationQuestion(lib, r), new Set(kept.filter((x) => recalled.has(x))));
  let longest = 0, longestOf: (typeof kept)[number] | undefined;
  for (const x of kept) {
    if (!(x.state_before.reps > 0 && x.state_before.last_review)) continue;
    const gap = Math.floor((Date.parse(x.ts) - Date.parse(x.state_before.last_review)) / 864e5);
    if (gap > longest) (longest = gap), (longestOf = x);
  }
  let longestQuestion: string | undefined;
  if (longestOf) {
    try {
      const c = findCard(lib, longestOf.card);
      if (!c.meta.figure) longestQuestion = longestOf.variant ? findVariant(lib, longestOf.card, longestOf.variant).question : c.question;
    } catch {
      // its file is gone since: the gap is still true, with nothing to name
    }
  }
  const bySkill = new Map<string, number>();
  for (const x of kept) {
    const skill = skillOf(x.card);
    bySkill.set(skill, (bySkill.get(skill) ?? 0) + 1);
  }
  const keptSkills = [...bySkill].map(([skill, n]) => ({ skill, n })).sort((x, y) => y.n - x.n);
  const fed = kept.map((x) => x.card);
  const firsts = new Set(fed.map(skillOf));
  const others = [...new Set(fed.flatMap(skillsOf))].filter((k) => !firsts.has(k)).sort();
  const return_after = readSessions(lib).find((r) => r.id === id && r.type === "start")?.return_after;
  const r: EndReceipt = { ...(return_after ? { return_after, return_recall: returnRecall(all, id, return_after) } : {}), type: "end", id, ts: nextEndingTime(lib, id, now), ...(thenNow ? { then_now: thenNow } : {}), reviews: own.length, kept: kept.length, rescued: rescued.length, ...(first.size > kept.length ? { missed_count: first.size - kept.length } : {}), ...proofs, ...(depth > 0 ? { depth_days: depth } : {}), ...(extra > 0 ? { depth_extra_days: extra } : {}), ...(longest > 0 ? { longest_days: longest, ...(longestQuestion ? { longest_question: longestQuestion } : {}) } : {}), ...(keptSkills.length ? { kept_skills: keptSkills } : {}), ...(others.length ? { other_skills: others } : {}), ...(caughtUp ? { caught_up: true } : {}) };
  const ids = openSessionIds(lib);
  appendJsonl(deviceLog(paths.sessionLog(lib, new Date(r.ts))), r);
  if (ids.includes(id)) {
    const rest = ids.filter((x) => x !== id);
    if (rest.length) writeAtomic(paths.openSession(lib), rest.join("\n"));
    else unlinkSync(paths.openSession(lib));
  }
  return r;
}
