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

// A unit is served as one block: all concepts of a topic (confusables
// adjacent), all definitions from one source item, or a single item.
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
  for (const unit of units.values()) if (unit.length > 1) unit.sort(compare);
  const sortedUnits = [...units.values()].sort((a, b) => compare(a[0]!, b[0]!));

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
  // Back to front, so an earlier slot isn't moved by a later insert; within a slot, most urgent first (D22).
  const placed = [...retries].sort(compare).map((e) => ({ e, i: at(e) }));
  for (const i of [...new Set(placed.map((p) => p.i))].sort((a, b) => b - a)) out.splice(i, 0, ...placed.filter((p) => p.i === i).map((p) => p.e));
  return out;
}

// Only definitions and concepts can form a block. Facts and procedures each
// stand alone, so a large backlog of those needs no map entry per exercise.
function singleUnits(ordered: QueueEntry[]) {
  const size = new Map<string, number>();
  for (const e of ordered) {
    const key = blockKey(e);
    if (key) size.set(key, (size.get(key) ?? 0) + 1);
  }
  return (e: QueueEntry) => {
    const key = blockKey(e);
    return !key || size.get(key) === 1;
  };
}

/** How far down the queue the opening card may come from. */
const WIN_WINDOW = 10;

// D176: a session opens on a card he will likely recall. Most urgent first puts the hardest cards of a
// backlog back to back at the start, which is what makes people stop (Kang, Daniels & Schweitzer 2022).
// So the likeliest recall among the first ten comes first; the rest keep their order, and nothing about
// any card's schedule changes (D22). A card served in a block (confusables, one source's definitions)
// stays in its block.
export function winFirst(ordered: QueueEntry[]): QueueEntry[] {
  const single = singleUnits(ordered);
  let best = -1;
  ordered.slice(0, WIN_WINDOW).forEach((e, i) => {
    if (single(e) && (best < 0 || e.retrievability > ordered[best]!.retrievability)) best = i;
  });
  if (best <= 0 || ordered[best]!.retrievability <= ordered[0]!.retrievability) return ordered;
  return [ordered[best]!, ...ordered.slice(0, best), ...ordered.slice(best + 1)];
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
  const single = ordered.map(singleUnits(ordered));
  const miss = (e: QueueEntry) => e.retrievability < LIKELY_MISS;
  // The likely recalls that may move, in queue order: `win` walks them once, so the whole pass is linear.
  const wins = ordered.flatMap((e, i) => (single[i] && !miss(e) ? [i] : []));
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
