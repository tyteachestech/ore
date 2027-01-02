import { logNames, readAnnotations, type Annotation } from "./annotations.ts";
import { hasMark, markStatus } from "./marks.ts";
import { useCount } from "./tries.ts";
import { dirname, join } from "node:path";
import { withIndex, withReviewIndex, type CardRow, type LibraryIndex } from "./db.ts";
import { errorLine } from "./fsutil.ts";
import { readItemDir } from "./items.ts";
import type { Library } from "./library.ts";
import { readReviews, type reviewHistory, type Review } from "./reviews.ts";
import { readSessions } from "./sessions.ts";
import { archivedOnly, loadSkills, unfiled, type Skill } from "./skills.ts";
import { localDay, reviewDay } from "./ids.ts";
import { firstAnswers } from "./then-now.ts";
import { loadParams, merged, nextState, zoneOf } from "./scheduler.ts";
import { activeMs as active, medians, orderedDue, selectDue, selectDueFrom, type QueueOptions } from "./study.ts";

// Home's Today and Skills (D58, D60, D62): the daily goal, what is due, and skill strength.

export const SOLID_DAYS = 21; // a solid memory: a live card with FSRS stability of 21 days or more

const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00`).getDay());

/** Level from solid memories: 5 for level 1, 20 for 2, 45 for 3, 80 for 4, … */
export const level = (solid: number) => Math.floor(Math.sqrt(solid / 5));
export const nextLevelAt = (solid: number) => 5 * (level(solid) + 1) ** 2;

/** A recall on a new case: a remixed version (D66) he passed. */
export const passedVariant = (r: Pick<Review, "variant" | "rating">) => !!r.variant && r.rating >= 3;

export type GemGrade = "cut" | "mended" | "polished";
/** One card's gem history from its reviews in time order, the one rule every screen reads: `solid` after the
 *  last review, `cutOnce` ever solid, `fell` from solid at least once, `wonBack` solid again after a fall,
 *  `applied` a remix passed. */
export function gemPast(reviews: Pick<Review, "variant" | "rating" | "state_after">[]): { solid: boolean; cutOnce: boolean; fell: boolean; wonBack: boolean; applied: boolean } {
  const p = { solid: false, cutOnce: false, fell: false, wonBack: false, applied: false };
  for (const r of reviews) {
    const after = r.state_after.stability >= SOLID_DAYS;
    if (p.solid && !after) p.fell = true;
    if (after && p.fell) p.wonBack = true;
    if (after) p.cutOnce = true;
    p.solid = after;
    if (passedVariant(r)) p.applied = true;
  }
  return p;
}

export interface SkillShown {
  explained: number;
  applied: number;
  used: number;
  habit: number;
  history: { date: string; total: number }[];
}

/** First proof of each kind, including retired exercises. Reviews arrive in time order. Only the first answer to an
 *  exercise in a day can prove anything: a retry comes minutes after he saw the answer. */
export function shown(cards: Pick<CardRow, "id" | "kind" | "skills">[], reviews: Pick<Review, "card" | "ts" | "rating" | "variant" | "tz">[], skill: string, tries: Annotation[] = [], onProof?: (review: Pick<Review, "card" | "ts" | "rating" | "variant">, kind: "explained" | "applied") => void): SkillShown {
  const mine = new Map(cards.filter((c) => c.skills.includes(skill)).map((c) => [c.id, c.kind]));
  const first = new Map<string, string>(), explained = new Set<string>(), applied = new Set<string>();
  const days = new Map<string, number>();
  for (const r of firstAnswers(reviews.filter((r) => mine.has(r.card)))) {
    const day = reviewDay(r);
    let gain = 0;
    if (mine.get(r.card) === "prompt" && r.rating >= 3 && first.has(r.card) && first.get(r.card)! < day && !explained.has(r.card)) {
      explained.add(r.card);
      onProof?.(r, "explained");
      gain++;
    }
    if (passedVariant(r) && !applied.has(r.card)) {
      applied.add(r.card);
      onProof?.(r, "applied");
      gain++;
    }
    if (!first.has(r.card)) first.set(r.card, day);
    if (gain) days.set(day, (days.get(day) ?? 0) + gain);
  }
  let total = 0;
  return { explained: explained.size, applied: applied.size, used: tries.filter((t) => useCount(t) > 0).length,
    habit: tries.filter((t) => markStatus(t, "apply") === "done").length,
    history: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, gain]) => ({ date, total: total += gain })) };
}

/** Read each source's marks once, including archived sources. */
export function shownTries(index: LibraryIndex, only?: string): Map<string, Annotation[]> {
  const groups = new Map<string, Annotation[]>();
  for (const item of index.items()) {
    if (!item.skills.length || (only && !item.skills.includes(only))) continue; // filed nowhere: under no skill to show
    const dir = dirname(join(index.lib.root, item.path));
    let tries: Annotation[];
    // A log that can't be read now (still in iCloud, no permission) leaves out its own tries, never the whole of Home.
    try { tries = logNames(dir, "apply") ? readAnnotations({ dir }).filter((a) => hasMark(a, "apply")) : []; }
    catch { continue; }
    if (!tries.length) continue;
    for (const skill of item.skills) {
      const group = groups.get(skill) ?? [];
      group.push(...tries);
      groups.set(skill, group);
    }
  }
  return groups;
}

/** A skill's strength (D62, D63). `solid`: live cards with stability of 21 days or more. `growing`:
 *  live, not solid yet. `ready`: growing cards that turn solid if he recalls them (Good) at their
 *  next review (now, for one already overdue), the near goal beside the level (D90); `ready_today`: those due by the end of today. `new`: drafts not reviewed yet. `win_back`: once solid, now below.
 *  `level` comes from the most solid memories the skill ever had (`peak`), so it never drops.
 *  `explain`: his solid Explain cards, the latest to turn solid first.
 *  Gem grades (D197), each solid gem counted once: `polished` he has passed on a new case (a remix, D66);
 *  `mended` he missed after it was solid and won back, and has not polished. `depth`: how long his live
 *  memories now last, in days, added up (FSRS stability), the number that moves every session. */
export interface Strength {
  solid: number;
  growing: number;
  ready: number;
  ready_today: number;
  new: number;
  win_back: number;
  mended: number;
  polished: number;
  depth: number;
  peak: number;
  level: number;
  next_level_at: number;
  explain: { id: string; question: string }[];
}

/** The reviews as the merged logs replay them (`merged`), at each card's retention in the index. */
export const mergedReviews = (cards: CardRow[], reviews: Review[], w?: number[]): Review[] => {
  const retention = new Map(cards.map((c) => [c.id, c.retention]));
  return merged(reviews, (card) => retention.get(card), w);
};

const isSolid = (c: CardRow) => (c.fsrs?.stability ?? 0) >= SOLID_DAYS;

/** `reviews` as `mergedReviews` gives them: a review's saved state is where its own device stood. */
function skillStanding(cards: CardRow[], reviews: Review[], skill: string, earnedPeak = 0) {
  const mine = cards.filter((c) => c.state !== "retired" && c.skills.includes(skill));
  // The peak counts retired exercises too: a level, once earned, never drops (D63).
  const ids = new Set(cards.filter((c) => c.skills.includes(skill)).map((c) => c.id));
  const stab = new Map<string, number>();
  const solidAt = new Map<string, string>();
  const wasSolid = new Set<string>();
  const fell = new Set<string>();
  const applied = new Set<string>();
  let solidNow = 0;
  let peak = 0;
  for (const r of reviews) {
    if (!ids.has(r.card)) continue;
    const before = (stab.get(r.card) ?? 0) >= SOLID_DAYS;
    const after = r.state_after.stability >= SOLID_DAYS;
    stab.set(r.card, r.state_after.stability);
    if (after && !before) solidAt.set(r.card, r.ts);
    if (after) wasSolid.add(r.card);
    if (before && !after) fell.add(r.card);
    if (passedVariant(r)) applied.add(r.card);
    solidNow += Number(after) - Number(before);
    peak = Math.max(peak, solidNow);
  }
  const live = mine.filter((c) => c.state === "live");
  const solid = live.filter(isSolid);
  const top = Math.max(earnedPeak, peak, solid.length);
  return { mine, live, solid, top, wasSolid, fell, applied, solidAt };
}

export function strength(cards: CardRow[], reviews: Review[], skill: string, w?: number[], now = new Date(), earnedPeak = 0): Strength {
  const { mine, live, solid, top, wasSolid, fell, applied, solidAt } = skillStanding(cards, reviews, skill, earnedPeak);
  const next = (c: CardRow) => new Date(Math.max(Date.parse(c.fsrs!.due), now.getTime()));
  const ready = live.filter((c) => c.fsrs && !isSolid(c) && nextState(c.fsrs, next(c), 3, c.retention, w, zoneOf(next(c))).stability >= SOLID_DAYS);
  const tonight = new Date(now);
  tonight.setHours(24, 0, 0, 0);
  return {
    solid: solid.length,
    growing: live.length - solid.length,
    ready: ready.length,
    ready_today: ready.filter((c) => new Date(c.fsrs!.due) < tonight).length,
    new: mine.filter((c) => c.state === "draft").length,
    win_back: live.filter((c) => !isSolid(c) && wasSolid.has(c.id)).length,
    mended: solid.filter((c) => fell.has(c.id) && !applied.has(c.id)).length,
    polished: solid.filter((c) => applied.has(c.id)).length,
    depth: Math.round(live.reduce((n, c) => n + (c.fsrs?.stability ?? 0), 0)),
    peak: top,
    level: level(top),
    next_level_at: nextLevelAt(top),
    explain: solid
      .filter((c) => c.kind === "prompt")
      .sort((a, b) => (solidAt.get(b.id) ?? "").localeCompare(solidAt.get(a.id) ?? ""))
      .map((c) => ({ id: c.id, question: c.question })),
  };
}

/** short: he reviewed that day but fell short of the goal, so showing up still shows (D362). */
export type DayStatus = "met" | "short" | "open" | "off";

export interface Today {
  goal_minutes: number;
  weekdays_only: boolean;
  new_per_day: number;
  /** Today counts toward the goal (false on a weekend with weekdays_only). */
  counts: boolean;
  active_ms: number;
  goal_ms: number;
  /** Goal reached, or he reviewed today and nothing is left (D60). */
  met: boolean;
  caught_up: boolean;
  due: number;
  /** Of `due`, the cards filed under no skill: What to review's "No skill" row (D204). */
  no_skill_due: number;
  new_today: number;
  /** New cards held back by the daily limits (D65): "caught up" must not hide them. */
  new_waiting: number;
  /** Cards he has, live or draft: none means a first day, not "caught up". */
  exercises: number;
  estimate_ms: number;
  /** Today's slice (D65): the most urgent cards that fit what is left of the goal. */
  slice_ms: number;
  /** D67: the cue in "After <plan>, I review." ("" for none) and the reminder time ("" off). */
  plan: string;
  reminder: string;
  /** Monday to Sunday of this week. */
  week: { date: string; status: DayStatus; active_ms: number }[];
  days_met: number;
  /** Back after a gap (D365): he has reviewed before, not today, and not on the two days before
   *  today that count (weekends are skipped under weekdays only), and something is due. */
  away: boolean;
  /** Hide the backlog until the first session after fourteen days away ends. */
  returning?: boolean;
  skills: ({ skill: string; due: number } & Omit<Strength, "explain"> & { shown: SkillShown })[];
  /** Labels from the same read as the counts, for What to review at launch. */
  review_skills?: Pick<Skill, "id" | "name" | "priority" | "icon" | "color">[];
  /** Sources whose doc.md can't be read (files-10): they drop out of every list, so Home names them. */
  unreadable: { dir: string; error: string }[];
}

function dayInputs(index: LibraryIndex, now: Date, { reviews, undone }: ReturnType<typeof reviewHistory>, start = false) {
  const receipts = readSessions(index.lib);
  return { reviews, undone, receipts, selected: selectDue(index, now, reviews, receipts, { start }), w: loadParams(index.lib) };
}

export function today(lib: Library, now = new Date()): Today {
  return withReviewIndex(lib, undefined, (index, history) => summarize(index, now, dayInputs(index, now, history)));
}

/** A session starts with the whole day's progress even if he picked one skill or one source.
 *  Use one clock, one index check and the same ratings for both. A later refresh checks again. */
export function reviewOpening(lib: Library, now: Date, opts: QueueOptions) {
  return withReviewIndex(lib, undefined, (index, history) => {
    const day = dayInputs(index, now, history, opts.start);
    const selection = opts.skills || opts.item || opts.early || opts.newLimit === false
      ? selectDueFrom(day.selected, opts)
      : day.selected;
    const queue = orderedDue(selection, day.reviews, opts, day.w);
    // As with the separate reads, failure of the optional summary should not hide a valid queue.
    // A missing rating or exercise fails the shared check above.
    let today: ReturnType<typeof openingProgress> | null = null;
    try { today = openingProgress(day); } catch {}
    return { today, queue };
  });
}

type DayInputs = ReturnType<typeof dayInputs>;

function progress({ reviews, selected, w }: DayInputs) {
  const s = selected.settings;
  const goal = s.goal_minutes * 60_000;
  const byDay = new Map<string, Review[]>();
  for (const r of reviews) {
    const d = localDay(r.ts);
    const list = byDay.get(d);
    if (list) list.push(r);
    else byDay.set(d, [r]);
  }
  const counts = (day: string) => !(s.weekdays_only && isWeekend(day));
  const { cards, due, retries, drafts, today: day } = selected;
  const queue = [...due, ...retries, ...drafts];
  const done = byDay.get(day) ?? [];
  const caughtUp = queue.length === 0;
  const activeMs = active(done);
  const met = counts(day) && (activeMs >= goal || (done.length > 0 && caughtUp));

  const history = mergedReviews(cards, reviews, w);
  const totals = {
    goal_minutes: s.goal_minutes, goal_ms: goal, counts: counts(day), active_ms: activeMs, met,
    ...({ returning: selected.returning } as Pick<Today, "returning">), due: queue.length, new_per_day: s.new_per_day,
    new_waiting: cards.filter((c) => c.state !== "retired" && !c.fsrs && !archivedOnly(c.skills, selected.skills)).length - drafts.length,
    exercises: cards.filter((c) => c.state !== "retired").length,
  };
  return { totals, s, day, byDay, counts, queue, history, w };
}

/** The session needs the starting level for its end screen. Forecasts wait for that screen. */
function openingProgress(inputs: DayInputs) {
  const { totals, history } = progress(inputs);
  const skills = inputs.selected.skills.map((k) => {
    const { solid, top } = skillStanding(inputs.selected.cards, history, k.id, k.earned_peak);
    return { skill: k.id, solid: solid.length, peak: top, level: level(top) };
  });
  return { ...totals, skills };
}

function summarize(index: LibraryIndex, now: Date, inputs: DayInputs): Today {
  const { selected: { cards, skills: skillList, newToday }, reviews, undone, receipts } = inputs;
  const { totals, s, byDay, counts, day, queue, history, w } = progress(inputs);
  const { met, goal_ms: goal } = totals;
  // A receipt records what its window saw at the end. Undo can remove a rating that another window
  // relied on, so only receipts that still agree with the day's review log carry historical credit.
  const caughtUpDays = new Set<string>();
  for (const r of receipts) {
    if (r.type !== "end" || !r.caught_up) continue;
    const day = localDay(r.ts);
    // A rating taken back after the receipt revokes it, unless the card was rated again since (a redo, or a
    // retry): then the queue the receipt saw empty is empty again. Across midnight too: the window is time, not day.
    const revoked = undone.some((u) => u.reviewAt <= r.ts && r.ts <= u.undoneAt && !reviews.some((x) => x.card === u.card && x.ts > u.undoneAt && localDay(x.ts) === day));
    if (!revoked) caughtUpDays.add(day);
  }
  const metOn = (day: string) => counts(day) && (active(byDay.get(day) ?? []) >= goal || ((byDay.get(day)?.length ?? 0) > 0 && caughtUpDays.has(day)));

  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const date = localDay(d);
    const status: DayStatus = !counts(date) ? "off" : (date === day ? met : metOn(date)) ? "met" : (byDay.get(date)?.length ?? 0) > 0 ? "short" : "open";
    return { date, status, active_ms: active(byDay.get(date) ?? []) };
  });
  const daysMet = new Set([...byDay.keys()].filter((d) => d !== day && metOn(d)));
  if (met) daysMet.add(day);

  // The two days before today that count toward the goal, newest first.
  const before: string[] = [];
  for (const d = new Date(now); before.length < 2; ) {
    d.setDate(d.getDate() - 1);
    if (counts(localDay(d))) before.push(localDay(d));
  }
  // No review since the day before the older of the two: one on a day off in between still ends the gap. A line
  // dated ahead of today (a clock set wrong, then right) is not a review he just made.
  const last = [...byDay.keys()].filter((d) => d <= day).sort().at(-1);
  const away = !!last && last < before[1]! && queue.length > 0;

  const med = medians(reviews, new Map(cards.map((c) => [c.id, c.kind])));
  const estimate = queue.reduce((t, e) => t + med[e.kind], 0);
  const bySkill = new Map<string, CardRow[]>(), reviewGroups = new Map<string, Review[]>();
  const cardSkills = new Map(cards.map((c) => [c.id, c.skills]));
  for (const c of cards) for (const id of c.skills) { const group = bySkill.get(id) ?? []; group.push(c); bySkill.set(id, group); }
  for (const r of history) for (const id of cardSkills.get(r.card) ?? []) { const group = reviewGroups.get(id) ?? []; group.push(r); reviewGroups.set(id, group); }
  const tries = shownTries(index);
  const skills = skillList.map((k) => {
    const { explain: _, ...st } = strength(bySkill.get(k.id) ?? [], reviewGroups.get(k.id) ?? [], k.id, w, now, k.earned_peak);
    return { shown: shown(bySkill.get(k.id) ?? [], reviewGroups.get(k.id) ?? [], k.id, tries.get(k.id)), skill: k.id, due: k.archived ? 0 : queue.filter((e) => e.skills.includes(k.id)).length, ...st };
  });
  return {
    ...s,
    ...totals,
    caught_up: queue.length === 0,
    no_skill_due: queue.filter((e) => unfiled(e.skills, skillList)).length,
    new_today: newToday,
    estimate_ms: estimate,
    slice_ms: Math.max(0, Math.min(estimate, goal - totals.active_ms)),
    week,
    days_met: daysMet.size,
    away,
    skills,
    review_skills: skillList.filter((_, i) => skills[i]!.due > 0)
      .map(({ id, name, priority, icon, color }) => ({ id, name, priority, icon, color })),
    unreadable: unreadable(index),
  };
}

/** Read again for the reason: a folder that reads now lost its row to another with the same id, which doctor names. */
function unreadable(index: LibraryIndex): Today["unreadable"] {
  return index.unindexedDocs().flatMap((doc) => {
    try {
      readItemDir(dirname(doc));
      return [];
    } catch (e) {
      return [{ dir: dirname(doc), error: errorLine(e) }];
    }
  });
}

/** A skill's strength from the library (for `ore stats --skill`). */
export function skillStrength(lib: Library, skill: string, now = new Date(), open?: LibraryIndex): Strength {
  return withIndex(lib, open, (index) => {
    const cards = index.cards();
    const w = loadParams(lib);
    return strength(cards, mergedReviews(cards, readReviews(lib), w), skill, w, now, loadSkills(lib).skills.find((s) => s.id === skill)?.earned_peak);
  });
}

/** Solid memories of a skill at the end of each of the last `weeks` weeks, oldest first (D62's growth line). */
export function skillGrowth(lib: Library, skill: string, now = new Date(), weeks = 12, open?: LibraryIndex): { week_end: string; solid: number }[] {
  return withIndex(lib, open, (index) => {
    const cards = index.cards();
    return growth(cards, mergedReviews(cards, readReviews(lib), loadParams(lib)), skill, now, weeks);
  });
}

/** The growth line can use the same merged history as strength, excluding retired exercises. */
export function growth(cards: CardRow[], history: Review[], skill: string, now: Date, weeks = 12) {
  const ids = new Set(cards.filter((c) => c.state !== "retired" && c.skills.includes(skill)).map((c) => c.id));
  const reviews = history.filter((r) => ids.has(r.card));
  return Array.from({ length: weeks }, (_, i) => {
    // Back by calendar weeks, not 7 × 864e5 ms: a week holding a clock change is an hour short or long (F1229).
    const end = new Date(now);
    end.setDate(end.getDate() - (weeks - 1 - i) * 7);
    const last = new Map<string, Review>();
    for (const r of reviews) if (new Date(r.ts) <= end) last.set(r.card, r);
    return { week_end: localDay(end), solid: [...last.values()].filter((r) => r.state_after.stability >= SOLID_DAYS).length };
  });
}

/** The day's one reminder (D67): only when a time is set, today counts, the goal is not met yet and
 *  cards are waiting. Worded like Home, with his plan as the title. */
export function reminderNote(lib: Library, now = new Date()): { notify: boolean; title: string; body: string } {
  const t = today(lib, now);
  return {
    notify: !!t.reminder && t.counts && !t.met && t.due > 0,
    title: t.plan ? `After ${t.plan}, I review.` : "A short review, if you like",
    body: `About ${Math.max(1, Math.round(t.slice_ms / 60_000))} min, the most useful ones first.`,
  };
}
