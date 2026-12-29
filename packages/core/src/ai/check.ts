import { z } from "zod";
import { locate, quoteSelector } from "../anchoring.ts";
import { readAnnotations, sentenceAt } from "../annotations.ts";
import { LINK_LINE, passageText, readTo, recordLines, stopsPartway } from "../text-map.ts";
import { findItem, updateItemMeta, updatePrequestion, type AiStamp, type Evidence, type Item, type KeyPoint, type Prequestion } from "../items.ts";
import type { Library } from "../library.ts";
import { runAgent } from "./adapter.ts";
import { queryTerms } from "./ask.ts";

export const KeyPointsOutput = z.strictObject({
  questions: z.array(
    z.strictObject({
      n: z.number().int(),
      points: z.array(z.strictObject({ text: z.string().min(1), evidence: z.array(z.string().min(1)).min(1).max(3) })).min(2).max(4),
    }),
  ),
});

/** `asked`: whether the question itself asks for the point, judged by a reader who didn't write it. */
export const CheckOutput = z.strictObject({ asked: z.array(z.boolean()), covered: z.array(z.boolean()) });

/** Each quote located in the body and stored as a selector; quotes that do not anchor are dropped
 *  (D56), as are repeats. */
export function anchorEvidence(body: string, quotes: (string | { quote: string; start: number })[]): Evidence[] {
  const out: Evidence[] = [];
  for (const q of quotes) {
    const at = typeof q === "string" ? locate(body, q) : locate(body, q.quote, q.start);
    if (at && !out.some((e) => e.start === at.start)) out.push(quoteSelector(body, at.start, at.end));
  }
  return out;
}

/** The passages prequestion `n`'s key points were found in (D56), found again in the text as it is now: what an
 *  exercise drafted from that prequestion quotes after the answer and opens in the source. Without them Review had
 *  no quote to show and Open in source went to wherever he last was (real-use round 7). */
export const prequestionEvidence = (item: { body: string; meta: { prequestions?: { points?: { evidence: Evidence[] }[] }[] } }, n: number): Evidence[] =>
  anchorEvidence(item.body, (item.meta.prequestions?.[n - 1]?.points ?? []).flatMap((k) => k.evidence.map((e) => ({ quote: e.exact, start: e.start }))));

/** `evidence` with the passage sharing the most words with an exercise's question and answer first, the others in
 *  their order: a prequestion's exercise carries every passage of its key points, and Review opens on the first (F2571). */
export function bestFirst(evidence: Evidence[], text: string): Evidence[] {
  const terms = queryTerms(text);
  const shared = (e: Evidence) => queryTerms(e.exact).filter((w) => terms.some((t) => w.startsWith(t))).length;
  const best = Math.max(0, ...evidence.map(shared));
  const top = evidence.find((e) => shared(e) === best);
  return top ? [top, ...evidence.filter((e) => e !== top)] : evidence;
}

// D56: the key points of every prequestion that has none yet, each with the passages that support
// it. Runs when the quiz opens, while Tyler writes his free recall.
export async function writeKeyPoints(lib: Library, ref: string) {
  const item = findItem(lib, ref);
  const qs = item.meta.prequestions ?? [];
  if (!qs.length) throw new Error(`item ${item.meta.id} has no prequestions (ore enrich ${item.meta.id})`);
  const todo = qs.map((p, i) => ({ n: i + 1, q: p.q, has: !!p.points })).filter((p) => !p.has);
  if (!todo.length) return { item: item.meta.id, prequestions: qs, skipped: "every prequestion has key points" };
  const want = todo.map((p) => p.n);
  const { data, ai } = await runAgent(lib, {
    prompt: "key-points",
    cwd: lib.root,
    files: [item.docPath],
    schema: KeyPointsOutput,
    input: { item: { id: item.meta.id, title: item.meta.title, type: item.meta.type }, prequestions: todo.map(({ n, q }) => ({ n, q })) },
    check: (d) => {
      const got = d.questions.map((q) => q.n).sort((a, b) => a - b);
      return got.join() === want.join() ? null : `questions[].n must be exactly ${want.join(", ")}; got ${got.join(", ") || "none"}`;
    },
  });
  // Each answer is for the question it was asked about, by number and by its text: the prequestions
  // may have been re-enriched or reordered while the AI ran, so a number alone could land on another.
  const asked = new Map(todo.map((p) => [p.n, p.q]));
  const byQ = new Map(todo.map((p) => [p.q, p.n]));
  const byN = new Map(data.questions.map((q) => [q.n, q.points.map((p): KeyPoint => ({ text: p.text, evidence: anchorEvidence(item.body, p.evidence) }))]));
  const meta = await updateItemMeta(lib, item.meta.id, (m) => ({
    ...m,
    prequestions: (m.prequestions ?? []).map((p, i) => {
      if (p.points) return p;
      const n = asked.get(i + 1) === p.q ? i + 1 : byQ.get(p.q);
      const points = n === undefined ? undefined : byN.get(n);
      return points ? { ...p, points, points_ai: ai } : p;
    }),
  }));
  return { item: meta.id, prequestions: meta.prequestions ?? [], ai };
}

// D56: which key points his closed-book answer covers. Proposed by AI; his flips (setCovered) win. A point the question
// never asked for and he didn't say is no miss of his: it goes, as long as one is left.
export async function checkPrequestion(lib: Library, ref: string, n: number) {
  const item = findItem(lib, ref);
  const p = item.meta.prequestions?.[n - 1];
  if (!p) throw new Error(`prequestion ${n} out of range (1-${item.meta.prequestions?.length ?? 0})`);
  if (!p.after) throw new Error(`record an answer first (ore prequestion ${item.meta.id} ${n} --after)`);
  if (!p.points?.length) throw new Error(`prequestion ${n} has no key points yet (ore key-points ${item.meta.id})`);
  const points = p.points;
  const after = p.after;
  const { data, ai } = await runAgent(lib, {
    prompt: "check",
    cwd: lib.root,
    schema: CheckOutput,
    input: { question: p.q, key_points: points.map((k) => k.text), answer: after },
    check: (d) => (d.asked.length === points.length && d.covered.length === points.length ? null : `asked and covered must each have exactly ${points.length} entries, one per key point`),
  });
  const all = points.map((_, i) => i);
  const fair = all.filter((i) => data.asked[i] || data.covered[i]);
  const kept = fair.length ? fair : all;
  const before = JSON.stringify(p.check ?? null);
  return updatePrequestion(lib, item.meta.id, n, (cur) => {
    if (cur.after !== after) throw new Error("the answer changed while checking; check again");
    if (cur.q !== p.q || JSON.stringify(cur.points?.map((k) => k.text)) !== JSON.stringify(points.map((k) => k.text))) throw new Error("the question or key points changed while checking; check again");
    // His own marks, set while this check ran, win over its late reply (D56).
    if (cur.check?.edited && JSON.stringify(cur.check) !== before) return cur;
    return { ...cur, points: kept.map((i) => cur.points![i]!), check: { covered: kept.map((i) => data.covered[i]!), ai } };
  });
}

/** His own marks after the AI check: one boolean per key point. */
export async function setCovered(lib: Library, ref: string, n: number, covered: boolean[]) {
  return updatePrequestion(lib, ref, n, (p) => {
    if (!p.check) throw new Error(`prequestion ${n} has not been checked yet`);
    if (covered.length !== (p.points?.length ?? 0)) throw new Error(`give one mark per key point (${p.points?.length ?? 0})`);
    return { ...p, check: { ...p.check, covered, edited: true } };
  });
}

const LeaveOutOutput = z.strictObject({ drop: z.array(z.number().int().positive()) });

/** D100: what a finish covers. `reached` (a body offset) drops prequestions whose every key-point passage
 *  lies past it; `leaveOut`, his own words, has the AI drop the ones it rules out (`ai: false` only saves them).
 *  Each call starts over, so finishing again after reading further brings questions back. */
export async function scopeFinish(lib: Library, ref: string, opts: { reached?: number; leaveOut?: string; ai?: boolean }) {
  const item = findItem(lib, ref);
  const qs = item.meta.prequestions ?? [];
  const reached = stoppedAt(item, opts.reached);
  const past = (p: (typeof qs)[number]) => {
    const ev = (p.points ?? []).flatMap((k) => k.evidence);
    return reached !== undefined && ev.length > 0 && ev.every((e) => e.start >= reached);
  };
  const text = opts.leaveOut?.trim() || undefined;
  const open = qs.map((p, i) => ({ n: i + 1, q: p.q })).filter((_, i) => !past(qs[i]!));
  let drop = new Set<number>();
  let ai: AiStamp | undefined;
  if (text && open.length && opts.ai !== false) {
    const want = new Set(open.map((p) => p.n));
    const r = await runAgent(lib, {
      prompt: "leave-out",
      cwd: lib.root,
      schema: LeaveOutOutput,
      input: { item: { title: item.meta.title, type: item.meta.type }, leave_out: text, prequestions: open },
      check: (d) => (d.drop.every((n) => want.has(n)) ? null : `drop may only hold numbers from prequestions (${[...want].join(", ")})`),
    });
    drop = new Set(r.data.drop);
    ai = r.ai;
  }
  const meta = await updateItemMeta(lib, item.meta.id, (m) => ({
    ...m,
    reached,
    leave_out: text ? { text, ai } : undefined,
    prequestions: (m.prequestions ?? []).map((p, i) => {
      const { skipped: _, ...rest } = p;
      const skipped = past(p) ? ("past" as const) : drop.has(i + 1) ? ("left_out" as const) : undefined;
      return skipped ? { ...rest, skipped } : rest;
    }),
  }));
  return { item: meta.id, reached: meta.reached ?? null, leave_out: meta.leave_out ?? null, prequestions: meta.prequestions ?? [] };
}

/** Where he stopped, or undefined when he read it all. */
function stoppedAt(item: Item, reached: number | undefined): number | undefined {
  if (reached === undefined) return undefined;
  const at = readTo(item.body, reached, readAnnotations(item));
  return stopsPartway(item.body, at) ? at : undefined;
}

/** Whether a partway finish's drafting may go without question `p`: he asked to leave something out, or no passage of
 *  its key points is known to lie before where he stopped. */
export function mayLeaveOut(item: Item, p: Prequestion): boolean {
  const reached = stoppedAt(item, item.meta.reached);
  return !!item.meta.leave_out || (reached !== undefined && !p.points?.some((k) => k.evidence.some((e) => e.start < reached)));
}

/** What the AI is told about a partway finish (D100), or null when it covers the whole source. Where he stopped is
 *  the last sentence he read, with the one before when it had only begun or is a scrap ("1f)." after "FIG. "). */
export function finishScope(item: Item): { stopped_after: string | null; leave_out: string | null } | null {
  const reached = stoppedAt(item, item.meta.reached);
  const leave_out = item.meta.leave_out?.text ?? null;
  if (reached === undefined) return leave_out ? { stopped_after: null, leave_out } : null;
  // A heading at his place opens what he has not read, and a picture, a link alone or a reference names no place.
  const lines = item.body.slice(0, reached).split("\n");
  const record = recordLines(item.body);
  while (lines.length > 1 && (record[lines.length - 1] || /^#{1,6}\s/.test(lines.at(-1)!) || LINK_LINE.test(lines.at(-1)!) || !passageText(lines.at(-1)!))) lines.pop();
  const read = lines.join("\n").length;
  const sentence = (back: number) => sentenceAt(item.body, Math.max(0, read - back));
  return { stopped_after: passageText(item.body.slice(sentence(20).start, sentence(1).end)), leave_out };
}
