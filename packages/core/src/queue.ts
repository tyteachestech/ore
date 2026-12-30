import { PRIORITY_WEIGHT, type Priority } from "./skills.ts";
import type { CardKind, CardState, ContentType } from "./cards.ts";

// Inputs for one candidate review item. Built from the index; kept plain so
// ordering is testable on its own.
export interface QueueEntry {
  id: string;
  kind: CardKind;
  state: CardState;
  content_type: ContentType;
  item: string;
  skills: string[];
  topics: string[];
  priority: Priority;
  question: string;
  due: string | null; // null: never reviewed
  retrievability: number; // 0 when never reviewed
  relearn: boolean; // missed earlier today, not yet re-asked
}

const NO_TOPIC = "(none)";
const primaryTopic = (e: QueueEntry) => e.topics[0] ?? NO_TOPIC;
export const score = (e: QueueEntry) => PRIORITY_WEIGHT[e.priority] * (1 - e.retrievability);

// Higher score first; under ties higher priority (P1 < P2 lexically), then
// earlier due, then id for stability.
function compare(a: QueueEntry, b: QueueEntry): number {
  return score(b) - score(a) || a.priority.localeCompare(b.priority) || (a.due ?? "").localeCompare(b.due ?? "") || a.id.localeCompare(b.id);
}

/** How many concepts of a topic come side by side before another topic's turn. For now: three, enough to tell
 *  confusables apart (D24). All of them at once made a session after days away one paper long. */
const SIDE_BY_SIDE = 3;

/** Puts the next new exercise after `out`: the first of `left`, or after that many of its topic the next of another.
 *  With no other topic left, after that many of its source the next of another source (D469). */
export function addNew(out: QueueEntry[], left: QueueEntry[]): void {
  const run = out.slice(-SIDE_BY_SIDE);
  const full = (of: (e: QueueEntry) => string) => run.length === SIDE_BY_SIDE && run.every((e) => of(e) === of(left[0]!));
  const other = (of: (e: QueueEntry) => string) => left.findIndex((e) => of(e) !== of(left[0]!));
  const source = (e: QueueEntry) => e.item;
  let next = full(primaryTopic) ? other(primaryTopic) : 0;
  if (next < 0 && full(source)) next = other(source);
  out.push(...left.splice(Math.max(0, next), 1));
}

// What a block is made of: concepts of a topic (confusables adjacent, three
// at a time), all definitions from one source item, or a single item.
function blockKey(e: QueueEntry): string | undefined {
  if (e.content_type === "definition") return `def:${e.item}`;
  if (e.content_type === "concept") return `concept:${primaryTopic(e)}`;
}

function orderGroup(entries: QueueEntry[]): QueueEntry[] {
  const units = new Map<string, QueueEntry[]>();
  for (const e of entries) {
    const k = blockKey(e) ?? `one:${e.id}`;
    const u = units.get(k);
    if (u) u.push(e);
    else units.set(k, [e]);
  }
  const sortedUnits = [...units.values()].flatMap((unit) => {
    unit.sort(compare);
    const size = unit[0]!.content_type === "concept" ? SIDE_BY_SIDE : unit.length;
    return Array.from({ length: Math.ceil(unit.length / size) }, (_, i) => unit.slice(i * size, (i + 1) * size));
  }).sort((a, b) => compare(a[0]!, b[0]!));

  // Round-robin over topics: each turn serves the next unit of each topic.
  const byTopic = new Map<string, QueueEntry[][]>();
  for (const u of sortedUnits) {
    const t = primaryTopic(u[0]!);
    const lane = byTopic.get(t);
    if (lane) lane.push(u);
    else byTopic.set(t, [u]);
  }
  // Retire each topic on its last turn. One long topic used to revisit every
  // exhausted topic for every remaining exercise.
  const out: QueueEntry[] = [];
  for (let round = 0; byTopic.size; round++) {
    for (const [topic, lane] of byTopic) {
      out.push(...lane[round]!);
      if (round + 1 === lane.length) byTopic.delete(topic);
    }
  }
  return out;
}

// SPEC §3: everything due interleaved by topic; today's relearn passes last.
export function orderQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...orderGroup(entries.filter((e) => !e.relearn)), ...entries.filter((e) => e.relearn).sort(compare)];
}

/** How many exercises come between a miss and its retry: enough that the retry is a recall, not a read-back. The
 *  session's own retry uses the same gap (`AGAIN_GAP`, apps/desktop/src/ore.ts; a test holds them equal). */
export const RELEARN_GAP = 3;

/** Today's owed retries put back near the front, ahead of new material when there is enough due (daily-session.md rule 4, "a card missed today
 *  comes back today"; Tyler 2026-11-28, amends D144): a short session that ended on a miss left its retry behind every
 *  new exercise, so across a day of bursts on the phone it never came back. Each comes after up to three reviews in
 *  all since its miss, counting the ones he has done since in any session. `reviews` in time order. */
export function placeRetries(queue: QueueEntry[], retries: QueueEntry[], reviews: readonly { card: string }[]): QueueEntry[] {
  const out = [...queue];
  const recent = reviews.slice(-RELEARN_GAP);
  // The gap counts whatever comes between; due reviews fill it first, and new ones (every fifth place, D144) come
  // after it, so with enough due the retry is ahead of new material, and with too few the new fill the gap.
  const at = (e: QueueEntry) => {
    const miss = recent.findLastIndex((r) => r.card === e.id);
    const between = miss < 0 ? RELEARN_GAP : recent.length - miss - 1;
    return Math.min(RELEARN_GAP - between, out.length);
  };
  // Front to back, each place counting the retries already put before it: three misses in a row each wait three
  // reviews, not three, four and five. Within a slot, most urgent first (D22).
  const placed = [...retries].sort(compare).map((e) => ({ e, i: at(e) }));
  let next = 0;
  for (const i of [...new Set(placed.map((p) => p.i))].sort((a, b) => a - b)) {
    const slot = placed.filter((p) => p.i === i).map((p) => p.e);
    next = Math.max(i, next);
    out.splice(next, 0, ...slot);
    next += slot.length;
  }
  return out;
}

const sameBlock = (a?: QueueEntry, b?: QueueEntry) => !!a && !!b && !!blockKey(a) && blockKey(a) === blockKey(b);

/** How far down the queue the opening card may come from. */
const WIN_WINDOW = 10;

// D176: a session opens on a card he will likely recall. Most urgent first puts the hardest cards of a
// backlog back to back at the start, which is what makes people stop (Kang, Daniels & Schweitzer 2022).
// So the likeliest recall among the first ten comes first; the rest keep their order, and nothing about
// any card's schedule changes (D22). A card served in a block (confusables, one source's definitions)
// stays in its block, which comes with it: left where it was, most of a library of papers could not be put
// first, and a session opened on the exercise he always misses.
export function winFirst(ordered: QueueEntry[]): QueueEntry[] {
  let best = 0;
  ordered.slice(0, WIN_WINDOW).forEach((e, i) => {
    if (e.retrievability > ordered[best]!.retrievability) best = i;
  });
  if (!best) return ordered;
  let from = best, to = best + 1;
  while (sameBlock(ordered[from - 1], ordered[best])) from--;
  while (sameBlock(ordered[best], ordered[to])) to++;
  // Of a topic's concepts with nothing left between them, its own three.
  if (ordered[best]!.content_type === "concept") {
    from = best - ((best - from) % SIDE_BY_SIDE);
    to = Math.min(from + SIDE_BY_SIDE, to);
  }
  // The same topic's block that opened the session takes the place this one leaves, so the two never run on.
  let lead = 0;
  while (lead < from && sameBlock(ordered[lead], ordered[best])) lead++;
  const block = [...ordered.slice(from, best), ...ordered.slice(best + 1, to)];
  const before = [...ordered.slice(lead, from), ...ordered.slice(0, lead)];
  // Two blocks of one topic it stood between don't run on either: the rest of its block stays there, and with none, the
  // next other exercises come between. When nothing else is left, they do.
  const parts = sameBlock(before.at(-1), ordered[to]) && !sameBlock(ordered[best], ordered[to]);
  const out = parts ? [ordered[best]!, ...before, ...block] : [ordered[best]!, ...block, ...before];
  const held: QueueEntry[][] = [];
  for (let i = to, end = to; i < ordered.length; i = end) {
    while (++end < ordered.length && sameBlock(ordered[i], ordered[end]));
    const run = ordered.slice(i, end);
    if (sameBlock(out.at(-1), run[0])) held.push(run);
    else out.push(...run, ...(held.shift() ?? []));
  }
  return [...out, ...held.flat()];
}

/** Below this chance of recall an exercise is a likely miss. For now: a coin flip. */
const LIKELY_MISS = 0.5;
/** How many likely misses may come back to back before a likely recall is brought forward. */
const MISS_RUN = 2;

// D360: never more than two likely misses in a row. Most forgotten first serves a backlog as one run of
// probable misses, and hard items in a run are what make people stop (Kang, Daniels & Schweitzer 2022;
// guidebook L246: difficulty has to be surmountable). So once two misses have come, the next exercise he
// will likely recall is brought forward to sit before the third. Order only: nothing is dropped or held
// back, no schedule changes (D22). A block (confusables, one source's definitions, D24) is never split,
// moved or interrupted, so a block of misses can run longer than two; when no likely recall is left the
// misses run on. `already`: the misses he has just made in a row (today's last ratings), so a fetch
// mid-session, the quick quiz's or `/ore`'s next batch, carries the run on instead of starting it at none.
export function pace(ordered: QueueEntry[], already = 0): QueueEntry[] {
  const single = ordered.map((e, i) => !sameBlock(ordered[i - 1], e) && !sameBlock(e, ordered[i + 1]));
  const miss = (e: QueueEntry) => e.retrievability < LIKELY_MISS;
  // The likely recalls that may move, in queue order: `win` walks them once, so the whole pass is linear. One that
  // keeps two blocks of a topic apart stays.
  const wins = ordered.flatMap((e, i) => (single[i] && !miss(e) && !sameBlock(ordered[i - 1], ordered[i + 1]) ? [i] : []));
  const taken = new Set<number>();
  const out: QueueEntry[] = [];
  let run = already, win = 0;
  for (let i = 0; i < ordered.length; i++) {
    if (taken.has(i)) continue;
    const next = ordered[i]!;
    if (run >= MISS_RUN && single[i] && miss(next)) {
      while (win < wins.length && wins[win]! < i) win++;
      if (win < wins.length) {
        const at = wins[win++]!;
        taken.add(at);
        out.push(ordered[at]!);
        run = 0;
      }
    }
    out.push(next);
    run = miss(next) ? run + 1 : 0;
  }
  return taken.size ? out : ordered;
}

/** The eight he most likely recalls: a short opening after a break. Order only; no schedule or priority changes. */
export const returnFirst = (ordered: QueueEntry[]): QueueEntry[] =>
  ordered.toSorted((a, b) => b.retrievability - a.retrievability).slice(0, 8);
