import { visibleWords } from "./marks.ts";
import { dirname, join } from "node:path";
import { annotationRevs } from "./annotations.ts";
import { findCard, type Card } from "./cards.ts";
import { withIndex, withReviewIndex, type CardRow, type LibraryIndex } from "./db.ts";
import { deviceLog, latestRevs, readJsonl } from "./fsutil.ts";
import { itemDirs, type AiStamp } from "./items.ts";
import { localDay, nowIso } from "./ids.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { orderQueue, pace, placeRetries, winFirst, type QueueEntry } from "./queue.ts";
import { checkShown, findVariant } from "./remix.ts";
import { appendReview, appendUndo, hasTypedAnswer, lineId, questionHash, readReviews, reviewTimes, ReviewSchema, type FsrsState, type Review } from "./reviews.ts";
import { emptyState, loadParams, merged, nextState, replay, retrievability, zoneOf } from "./scheduler.ts";
import { NO_SKILL } from "./no-skill.ts";
import { openSessionId, openSessionIds, readSessions, type SessionReceipt } from "./sessions.ts";
import { archivedOnly, cardPriority, unfiled, desiredRetention, loadSkills, reviewSettings, sourcePriority } from "./skills.ts";
import { retentionMetric } from "./stats.ts";
import { gemPast, growth, mergedReviews, SOLID_DAYS, strength } from "./today.ts";

export interface ReviewInput {
  rating: 1 | 2 | 3 | 4;
  confidence?: number;
  drawing?: Review["drawing"];
  answer?: string;
  ai_rating?: number;
  /** Who suggested `ai_rating` (the stamp `ore grade` returned): all AI output records it. */
  ai?: AiStamp;
  elapsed_ms?: number;
  finishing?: boolean;
  session?: string;
  /** The remixed version shown (D66); its review updates the card's one schedule. */
  variant?: string;
  /** The exercise returned with this attempt. A CLI caller may rate directly by id. */
  shown?: string;
  /** Answered in his head and self-marked (D68). */
  in_head?: boolean;
  /** How many hints he took before answering, 1 or 2; 0 or none for no hint (D358). */
  cued?: number;
  /** His first Check of a typed Fact did not match and he was given a second try (D372). */
  retried?: boolean;
  now?: Date;
}

export interface ReviewResult {
  card: string;
  /** The logged review's time, which names it for `undoReview`. */
  ts: string;
  rating: number;
  due_next: string;
  state_after: FsrsState;
  finishing: boolean;
  session: string | null;
}

// Log one review. A draft's first review is its finishing step (D20): the
// card goes live. FSRS state before the review is replayed from the log.
/** Where a card stands before a review at `now`: its retention and params, its prior reviews, the state
 *  they replay to, and the moment to rate it at. A review synced from a device whose clock ran ahead can
 *  be dated after now: the review is logged now, and FSRS counts the time since that one as none, rather
 *  than refusing time that runs backwards. Shared by the review itself and the timeline's lookahead. */
function stateBefore(lib: Library, card: ReturnType<typeof findCard>, now: Date) {
  const retention = desiredRetention(card.meta.skills, loadSkills(lib).skills, sourcePriority(lib, card.meta.item));
  const w = loadParams(lib);
  const prior = readReviews(lib).filter((r) => r.card === card.meta.id);
  const before = replay(prior, retention, w) ?? emptyState(now);
  const last = before.last_review ? new Date(before.last_review) : now;
  return { retention, w, prior, before, at: last > now ? last : now };
}

export async function recordReview(lib: Library, cardRef: string, input: ReviewInput): Promise<ReviewResult> {
  return withLock(paths.lock(lib), () => {
    const card = findCard(lib, cardRef);
    if (card.meta.state === "retired") throw new Error(`card ${card.meta.id} is retired: \`ore card restore ${card.meta.id}\` puts it back in review`);
    if (input.cued && input.cued !== 1 && input.cued !== 2) throw new Error("--cued is 1 or 2");
    const variant = input.variant ? findVariant(lib, card.meta.id, input.variant) : undefined;
    checkShown(input.shown, card, variant);
    // A time this card already has a review at (taken back or not, here or synced) moves on a millisecond:
    // an undo names its review by card and time, so two reviews sharing one would stand or fall together.
    let now = input.now ?? new Date();
    const taken = reviewTimes(lib, card.meta.id);
    while (taken.has(nowIso(now))) now = new Date(now.getTime() + 1);
    const { retention, w, prior, before, at } = stateBefore(lib, card, now);
    const tz = zoneOf(now);
    const after = nextState(before, at, input.rating, retention, w, tz);
    // A draft's first review finishes it; it counts as live from then on (the index reads that from the
    // log), so the card file is only written when its text changes.
    const finishing = card.meta.state === "draft" && prior.length === 0;
    const session = input.session ?? openSessionId(lib) ?? undefined;
    const review: Review = {
      ts: nowIso(now),
      card: card.meta.id,
      session,
      confidence: input.confidence,
      drawing: input.drawing,
      answer: input.answer,
      ai_rating: input.ai_rating,
      ai: input.ai_rating !== undefined || input.drawing ? input.ai : undefined,
      rating: input.rating,
      elapsed_ms: input.elapsed_ms,
      state_before: before,
      state_after: after,
      finishing: finishing || undefined,
      variant: variant?.id,
      question_hash: input.drawing || input.answer?.trim() ? questionHash(variant?.question ?? card.question) : undefined,
      in_head: input.in_head || undefined,
      cued: input.cued || undefined,
      retried: input.retried || undefined,
      tz,
    };
    // A review dated after now (a clock that ran ahead) comes after this one when the log is replayed, as the
    // index does: the state saved is that replay, so the two never disagree (Codex sweep 4). Doctor names that review.
    if (at > now) review.state_after = replay([...prior, review], retention, w) ?? after;
    appendReview(lib, review);
    const saved = review.state_after;
    return { card: card.meta.id, ts: review.ts, rating: input.rating, due_next: saved.due, state_after: saved, finishing, session: session ?? null };
  });
}

// Take back a mis-tapped rating: the card's latest review only, so replay stays true. The log gets an
// undo record rather than losing the line; a draft whose finishing review is taken back is a draft again.
// A review dated after now (another device's clock ahead) was not given since, so it doesn't stand in the way.
export async function undoReview(lib: Library, cardRef: string, ts: string, now = new Date()): Promise<void> {
  return withLock(paths.lock(lib), () => {
    const card = findCard(lib, cardRef);
    const own = readReviews(lib).filter((r) => r.card === card.meta.id);
    const since = own.filter((r) => r.ts > ts && Date.parse(r.ts) <= now.getTime());
    let at = own.filter((r) => r.ts === ts);
    // In his words: the app shows this after "Couldn't undo “Rating”" (a log restored from the history drops ratings).
    if (!at.length) throw new Error("that rating is no longer in the library");
    if (since.length) throw new Error("it was rated again after that");
    // Another device rated it in the same millisecond, offline (Codex deep scan 3): the one taken back is the one
    // given here, in this device's own log, and the other stands.
    if (at.length > 1) {
      const mine = new Set(readJsonl<Review>(deviceLog(paths.reviewLog(lib, new Date(ts)))).map((r) => JSON.stringify(r)));
      at = at.filter((r) => mine.has(JSON.stringify(r)));
      if (at.length !== 1) throw new Error(`${card.meta.id} has two reviews at ${ts} from other devices; neither was given here`);
    }
    appendUndo(lib, { ts: nowIso(now), card: card.meta.id, undo: ts, of: lineId(at[0]!) });
  });
}


/** New exercises he met on `day`: drafts whose first review in the merged logs is a finishing one that day. A draft
 *  finished on two devices offline counts once, and on the day it was first finished (D65). */
export function firstSeenToday(reviews: Review[], day: string): number {
  const first = new Map<string, Review>();
  for (const r of reviews) if (!first.has(r.card)) first.set(r.card, r);
  return [...first.values()].filter((r) => r.finishing && localDay(r.ts) === day).length;
}

export const ACTIVE_CAP_MS = 3 * 60_000; // one card adds at most 3 minutes of active time
const DEFAULT_MS = { card: 20_000, prompt: 90_000 }; // per card until 50 reviews of that kind
/** Active review time of these reviews (D60). */
export const activeMs = (rs: Review[]) => rs.reduce((t, r) => t + Math.min(r.elapsed_ms ?? 0, ACTIVE_CAP_MS), 0);

/** Typical time for one card of a kind: the median of his last 200 reviews of it, once there are 50. */
export function medianMs(rs: Review[], kind: "card" | "prompt", kinds: Map<string, string>): number {
  const xs = rs.filter((r) => kinds.get(r.card) === kind && r.elapsed_ms).slice(-200).map((r) => Math.min(r.elapsed_ms!, ACTIVE_CAP_MS)).sort((a, b) => a - b);
  return xs.length >= 50 ? xs[Math.floor(xs.length / 2)]! : DEFAULT_MS[kind];
}

/** `medianMs` for both kinds at once, for loops over the queue. */
export const medians = (rs: Review[], kinds: Map<string, string>): Record<"card" | "prompt", number> => ({ card: medianMs(rs, "card", kinds), prompt: medianMs(rs, "prompt", kinds) });

export interface QueueOptions {
  /** Only cards filed under one of these skills (D80's pick), or under none with NO_SKILL (D204); all when absent. */
  skills?: string[];
  /** Only one source's cards ("Review this source"), its unseen drafts included; with `skills`, both must hold. */
  item?: string;
  /** With an item or skills, queue only their future reviews, soonest due first (Practise anyway, F910, F1140). */
  early?: boolean;
  /** Apply the new-card limits (D60, D65, D144): at most `new_per_day`, and none drafted today. On by default. */
  newLimit?: boolean;
  /** A session's first fetch: its first card is a likely recall (D176). A fetch mid-session keeps the first card where the order has it.
   *  Either way no more than two likely misses come in a row (D360). */
  start?: boolean;
}

/** One card in this many is new while due cards last (D144). */
const NEW_EVERY = 5;
/** A source finished this long ago or less still counts as just read (D279). */
const RECENT_MS = 7 * 864e5;

// Home needs the same exercises as Review, including today's choice of drafts, but no
// recall predictions or ordering. Keep the original rows so Home can reuse them for strength.
export function selectDue(index: LibraryIndex, now: Date, reviews: Review[], receipts: SessionReceipt[], opts: QueueOptions = {}) {
  return selectDueFrom(dueInputs(index, now, reviews, receipts), opts);
}

function dueInputs(index: LibraryIndex, now: Date, reviews: Review[], receipts: SessionReceipt[]) {
  const lib = index.lib;
  const file = loadSkills(lib);
  const items = new Map(index.items().map((i) => [i.id, i]));
  const today = localDay(now);
  // Relearn passes are owed for misses today, or since an open session began if that was earlier (a
  // session running past midnight, even while the quick quiz has one open too).
  const openIds = new Set(openSessionIds(lib, receipts));
  const began = receipts.find((s) => s.type === "start" && openIds.has(s.id))?.ts;
  const ownToday = new Map<string, Review[]>();
  for (const r of reviews) {
    if (localDay(r.ts) !== today && !(began && r.ts >= began)) continue;
    const own = ownToday.get(r.card);
    if (own) own.push(r);
    else ownToday.set(r.card, [r]);
  }
  return {
    now, today, ownToday, items, cards: index.cards(), skills: file.skills,
    settings: reviewSettings(lib, file), newToday: firstSeenToday(reviews, today),
  };
}

/** A skill or source can include exercises excluded from the day. Reapply its rules
 *  to the same inputs, including archived skills and drafts held back by the limit. */
export function selectDueFrom(inputs: ReturnType<typeof dueInputs>, opts: QueueOptions) {
  const { now, today, ownToday, items, cards, skills, settings, newToday } = inputs;
  const limit = opts.newLimit !== false;
  const newLeft = limit ? Math.max(0, settings.new_per_day - newToday) : Infinity;
  const picked = opts.skills && new Set(opts.skills);

  const due: CardRow[] = [], retries: CardRow[] = [];
  const unseen: { card: CardRow; finishedAt: string; tier: number }[] = [];
  for (const c of cards) {
    if (c.state === "retired") continue;
    if (opts.item && c.item !== opts.item) continue;
    if (picked && !c.skills.some((s) => picked.has(s)) && !(picked.has(NO_SKILL) && unfiled(c.skills, skills))) continue;
    // An archived skill's cards wait out of review (D173), unless he picks the skill by name.
    if (!picked && !opts.item && archivedOnly(c.skills, skills)) continue;
    // A miss today owes one relearn pass (D21) until he answers the card again, in this session or a
    // later one today: the session ending as the goal closes (D65), or Esc then ⌘R, doesn't drop it.
    const own = ownToday.get(c.id);
    const relearn = own?.length === 1 && own[0]!.rating === 1;
    const ready = !c.fsrs || Date.parse(c.fsrs.due) <= now.getTime();
    if (opts.early ? ready || relearn : !ready && !relearn) continue;
    if (relearn) retries.push(c);
    else if (c.fsrs) due.push(c);
    else if (newLeft && (!limit || localDay(c.created) !== today)) {
      unseen.push({ card: c, finishedAt: items.get(c.item)?.finished_at ?? "", tier: c.from_notes ? 0 : c.annotation ? 1 : 2 });
    }
  }
  // D176: his own work first (a card from his notes, then one from his highlight, then the AI's
  // prequestion cards), freshest finished source first within each (D60).
  unseen.sort((a, b) => a.tier - b.tier || b.finishedAt.localeCompare(a.finishedAt) || a.card.id.localeCompare(b.card.id));
  // D279: what he finished this week takes up to half of today's new places first, freshest
  // first, so it's reviewed while fresh, not queued behind a backlog of older drafts; his own work fills the rest.
  const recent = unseen
    .filter((u) => u.finishedAt && now.getTime() - Date.parse(u.finishedAt) <= RECENT_MS)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt) || a.tier - b.tier || a.card.id.localeCompare(b.card.id));
  const room = new Set(recent.slice(0, Math.ceil(newLeft / 2)));
  const drafts = [...room, ...unseen.filter((u) => !room.has(u))].slice(0, newLeft).map((u) => u.card);
  return { ...inputs, due, retries, drafts };
}

/** Reuse the source priorities and exercise kinds for the receipt and weekly confidence bars. */
export function sessionQueue(lib: Library, now: Date) {
  return withReviewIndex(lib, undefined, (index, { reviews }) => {
    const { due, retries, drafts, items, cards } = selectDue(index, now, reviews, readSessions(lib));
    return { caughtUp: !due.length && !retries.length && !drafts.length, items, cards, reviews };
  });
}

export function isCaughtUp(lib: Library, now: Date): boolean {
  return sessionQueue(lib, now).caughtUp;
}

// Order the selected exercises, opening on a likely recall (D176), spacing likely
// misses (D360) and putting today's retries near the front (placeRetries).
export function dueQueue(lib: Library, now = new Date(), opts: QueueOptions = {}, open?: LibraryIndex): QueueEntry[] {
  if (opts.early && !opts.item && !opts.skills?.length) return [];
  return withReviewIndex(lib, open, (index, { reviews }) => {
    return orderedDue(selectDue(index, now, reviews, readSessions(lib), opts), reviews, opts, loadParams(lib));
  });
}

/** Order an existing selection. Starting Review can use the one Today just counted. */
export function orderedDue(selected: ReturnType<typeof selectDue>, reviews: Review[], opts: QueueOptions, w: number[] | undefined): QueueEntry[] {
  const { skills, items, due, retries, drafts, ownToday, now } = selected;
  const entry = (c: CardRow, relearn = false): QueueEntry => ({
    id: c.id,
    kind: c.kind,
    state: c.state,
    content_type: c.content_type,
    item: c.item,
    skills: c.skills,
    topics: c.topics,
    priority: cardPriority(c.skills, skills, items.get(c.item)?.priority),
    question: c.question,
    due: c.fsrs?.due ?? null,
    retrievability: retrievability(c.fsrs, now, c.retention, w),
    relearn,
  });
  const entries = due.map((c) => entry(c));
  if (opts.early) return entries.sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!) || a.id.localeCompare(b.id));

  const ordered = orderQueue(entries);
  // The misses he has just made in a row count toward D360's two, so a fetch after them opens on a likely recall.
  const mine = [...ownToday.values()].flat().sort((a, b) => a.ts.localeCompare(b.ts));
  let missed = 0;
  while (missed < mine.length && mine[mine.length - 1 - missed]!.rating === 1) missed++;
  const live = pace(opts.start ? winFirst(ordered) : ordered, missed);
  // New exercises get every fifth place while due exercises last (D144).
  const out: QueueEntry[] = [];
  let next = 0;
  for (const e of live) {
    out.push(e);
    if (out.length % NEW_EVERY === NEW_EVERY - 1 && next < drafts.length) out.push(entry(drafts[next++]!));
  }
  while (next < drafts.length) out.push(entry(drafts[next++]!));
  return retries.length ? placeRetries(out, retries.map((c) => entry(c, true)), reviews) : out;
}

export interface SkillStats {
  skill: string;
  name: string;
  priority: string;
  items_read: number;
  items_live: number;
  cards_live: number;
  reviews: number;
  retention: number | null;
  retention_n: number;
  // D34.8: items drafted from his own words (My notes, or a highlight with a note) vs from a highlight without one.
  retention_own_words: number | null;
  retention_own_words_n: number;
  retention_no_note: number | null;
  retention_no_note_n: number;
  session_starts: number;
}

// Latest note of every annotation in these source folders, deleted ones included (their cards stay).
function annotationNotes(dirs: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const dir of dirs) for (const a of latestRevs(annotationRevs(dir))) out.set(a.id, visibleWords(a).trim());
  return out;
}

export function libraryStats(lib: Library, open?: LibraryIndex): { skills: SkillStats[]; total: Omit<SkillStats, "name" | "priority"> } {
  const s = stats(lib, open);
  return { skills: s.skills, total: s.total! };
}

/** One skill's row, or none for an id that isn't a skill (`ore stats --skill`, which a skill page reads each time it
 *  opens): only its own exercises, reviews and sources' highlight logs are read, not every skill's and the total. */
export const skillStats = (lib: Library, skill: string, open?: LibraryIndex): SkillStats | undefined => stats(lib, open, skill).skills[0];

/** All three parts of a skill page come from the same read, including ratings made just before it opened. */
export function skillReport(lib: Library, skill: string, now = new Date(), open?: LibraryIndex) {
  const { skills: [row], cards, reviews, w, peak } = stats(lib, open, skill);
  if (!row) return;
  return {
    ...row,
    strength: strength(cards, reviews, skill, w, now, peak),
    growth: growth(cards, reviews, skill, now),
  };
}

function stats(lib: Library, open: LibraryIndex | undefined, only?: string) {
  return withIndex(lib, open, (index) => {
    const items = index.items();
    const all = index.cards();
    const cards = only ? all.filter((c) => c.skills.includes(only)) : all;
    // Retention reads each review's state before it as the merged logs replay it: a device that hadn't seen
    // another's reviews yet saved its own (Codex deep scan 3).
    const w = loadParams(lib);
    const reviews = mergedReviews(all, readReviews(lib), w);
    const starts = new Set(readSessions(lib).filter((s) => s.type === "start").map((s) => s.id));
    const skillsOf = new Map(cards.map((c) => [c.id, c.skills]));
    const noted = new Set(cards.filter((c) => !c.from_notes && c.annotation).map((c) => c.item));
    const notes = annotationNotes(only ? items.filter((i) => noted.has(i.id)).map((i) => dirname(join(lib.root, i.path))) : itemDirs(lib));
    const ownWords = (c: CardRow) => c.from_notes || (!!c.annotation && !!notes.get(c.annotation));
    const noNote = (c: CardRow) => !c.from_notes && !!c.annotation && notes.get(c.annotation) === "";
    const own = new Set(cards.filter(ownWords).map((c) => c.id));
    const bare = new Set(cards.filter(noNote).map((c) => c.id));

    const compute = (has: (skills: string[]) => boolean) => {
      const live = cards.filter((c) => c.state === "live" && has(c.skills));
      const rs = reviews.filter((r) => has(skillsOf.get(r.card) ?? []));
      const m = retentionMetric(rs);
      const mo = retentionMetric(rs.filter((r) => own.has(r.card)));
      const mb = retentionMetric(rs.filter((r) => bare.has(r.card)));
      return {
        items_read: items.filter((i) => i.status === "done" && has(i.skills)).length,
        items_live: new Set(live.map((c) => c.item)).size,
        cards_live: live.length,
        reviews: rs.length,
        retention: m.retention,
        retention_n: m.n,
        retention_own_words: mo.retention,
        retention_own_words_n: mo.n,
        retention_no_note: mb.retention,
        retention_no_note_n: mb.n,
        session_starts: new Set(rs.flatMap((r) => (r.session && starts.has(r.session) ? [r.session] : []))).size,
      };
    };
    const selected = loadSkills(lib).skills.filter((s) => !only || s.id === only);
    const skills = selected.map((s) => ({ skill: s.id, name: s.name, priority: s.priority, ...compute((xs) => xs.includes(s.id)) }));
    const total = only ? undefined : { skill: "all", ...compute(() => true), session_starts: starts.size };
    return { skills, total, cards, reviews, w, peak: selected[0]?.earned_peak };
  });
}

/** A card's reviews in time and where each rating would put the next one (D149): the dates the review
 *  screen draws as a line of dots, so he sees the gaps widen while recall holds. Read from the log,
 *  nothing new stored. `now` for tests. */
/** What a card's gem looks like (D236): `empty` never reviewed, `rough` growing, `ready` one Good review from
 *  cut, `cut` solid, `dull` cut once and missed since. `seam`: it has been missed and won back (a gold rim it
 *  keeps); `polished`: passed on a new case (D197). */
export type CardGem = { kind: "empty" | "rough" | "ready" | "cut" | "dull"; seam?: boolean; polished?: boolean };
type Rating = 1 | 2 | 3 | 4;

/** Replay accepts older lines. Only offer a complete, readable answer, identified by
 *  the original line (parsing can drop unknown fields or reorder keys). */
function savedAnswer(r: Review) {
  if (r.drawing === undefined && !hasTypedAnswer(r)) return;
  const saved = ReviewSchema.safeParse(r).data;
  if (!saved) return;
  return { card: saved.card, ts: saved.ts, line: lineId(r), rating: saved.rating as Rating,
    ...(saved.answer !== undefined && { answer: saved.answer }), ...(saved.drawing && { drawing: saved.drawing }) };
}

// Two devices can rate the same exercise in the same millisecond.
function liveReview(lib: Library, card: string, ts: string, line?: string) {
  const at = readReviews(lib).filter((r) => r.card === card && r.ts === ts && (line === undefined || lineId(r) === line));
  if (at.length > 1) throw new Error("Two reviews have that time. Select the exact review with --line.");
  return at[0];
}

// Edits keep their IDs. Only show wording the selected review can verify, never
// the current exercise in place of a missing remix or an older question.
function pastQuestion(lib: Library, r: Review) {
  if (!r.question_hash) return;
  try {
    if (r.variant !== undefined) {
      const v = findVariant(lib, r.card, r.variant);
      if (v.card === r.card && v.id === r.variant && questionHash(v.question) === r.question_hash) return v.question;
    } else {
      const c = findCard(lib, r.card);
      if (c.meta.id === r.card && questionHash(c.question) === r.question_hash) return c.question;
    }
  } catch {
    // The file may be gone. The saved answer still belongs to this review.
  }
}

/** A dot always identifies one exact attempt, even after another device takes a rating back. */
export function reviewAnswer(lib: Library, card: string, ts: string, line: string) {
  const review = line && liveReview(lib, card, ts, line);
  const attempt = review && savedAnswer(review);
  if (!review || !attempt) throw new Error("No readable answer for that review.");
  const question = pastQuestion(lib, review);
  return { ...attempt, ...(question && { question }) };
}

export function reviewDrawing(lib: Library, card: string, ts: string, line?: string) {
  const review = liveReview(lib, card, ts, line);
  const attempt = review && savedAnswer(review);
  if (!attempt?.drawing) throw new Error("No readable drawing for that review.");
  return { ...attempt, drawing: attempt.drawing };
}

/** A card's reviews, where each rating would put the next one (D149), and its gem: as it is now and as each
 *  rating would leave it, with the days of memory (FSRS stability) that rating adds. */
export function cardHistory(lib: Library, cardRef: string | Card, now = new Date()): { reviews: { ts: string; rating: Rating; text?: string; drawing?: string }[]; next: Record<Rating, string>; gem: CardGem & { after: Record<Rating, CardGem & { days: number }> } } {
  const card = typeof cardRef === "string" ? findCard(lib, cardRef) : cardRef;
  const { retention, w, prior, before, at } = stateBefore(lib, card, now);
  const after = (rating: Rating) => nextState(before, at, rating, retention, w, zoneOf(now));
  const solid = (stability: number) => stability >= SOLID_DAYS;
  const was = prior.length ? before.stability : 0;
  // Its past by the one rule (`gemPast`), read from the log; where it stands now is the schedule's own state.
  // The two can differ after the schedule is re-fitted, so "missed since" needs both to say it isn't solid.
  const past = gemPast(merged(prior, () => retention, w));
  const polished = past.applied || undefined;
  const near = (state: FsrsState, when: Date) => solid(nextState(state, when, 3, retention, w, zoneOf(when)).stability);
  // The rim is gold once it has fallen and been cut again; a first miss has none yet.
  const today = (): CardGem => {
    if (!prior.length) return { kind: "empty" };
    if (solid(was)) return { kind: "cut", ...(past.fell ? { seam: true } : {}), ...(polished ? { polished } : {}) };
    if (past.cutOnce && !past.solid) return { kind: "dull", ...(past.wonBack ? { seam: true } : {}) };
    // Nearly cut means what the Good on offer says: one given now, not on the day it falls due.
    return { kind: near(before, at) ? "ready" : "rough" };
  };
  const then = (rating: Rating) => {
    const a = after(rating);
    const days = Math.max(0, Math.round(a.stability - was));
    if (solid(a.stability)) return { kind: "cut" as const, ...(past.fell ? { seam: true } : {}), ...(polished ? { polished } : {}), days };
    if (past.cutOnce || solid(was)) return { kind: "dull" as const, ...(past.wonBack ? { seam: true } : {}), days };
    return { kind: near(a, new Date(a.due)) ? ("ready" as const) : ("rough" as const), days };
  };
  return {
    reviews: prior.map((r) => {
      const attempt = savedAnswer(r);
      const marker = attempt?.drawing ? { drawing: attempt.line } : attempt && { text: attempt.line };
      return { ts: r.ts, rating: r.rating as Rating, ...marker };
    }),
    next: { 1: after(1).due, 2: after(2).due, 3: after(3).due, 4: after(4).due },
    gem: { ...today(), after: { 1: then(1), 2: then(2), 3: then(3), 4: then(4) } },
  };
}
