import { z } from "zod";
import { anchor, quoteSelector } from "../anchoring.ts";
import { findAnnotation, readAnnotations, reviseAnnotation, type Annotation } from "../annotations.ts";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { markText } from "../marks.ts";
import { runAgent } from "./adapter.ts";

/** How far round his mark the AI looks, and how long a passage may get, in characters: about a minute and a half of
 *  talk back, a minute on, and a minute at most. Guesses. */
export const LOOK_BACK = 1500;
export const LOOK_ON = 900;
export const POINT_MAX = 1000;
/** Captions YouTube wrote by itself have no full stops: a run longer than this is cut into pieces of about 20 words. */
const LONG = 400;

/** A transcript's time, and a list's or a quote's own mark, are no part of what was said. */
const LEAD = /^\s*(?:\[\d+(?::\d+){1,2}\]\s*|>\s*|[-*+]\s+|\d+[.)]\s+)*/;

export interface Said { start: number; end: number; marked: boolean }

/** The sentences round the passage `start`–`end` of `body`, in order, each by its place. None reaches over a heading
 *  (a chapter is where a point ends), code, a table, or another highlight of his (`taken`). */
export function saidAround(body: string, start: number, end: number, taken: { start: number; end: number }[] = []): Said[] {
  const all: (Said & { wall: boolean })[] = [];
  const seg = new Intl.Segmenter(undefined, { granularity: "sentence" });
  const lo = Math.max(0, body.lastIndexOf("\n\n", Math.max(0, start - LOOK_BACK))), hi = body.indexOf("\n\n", end + LOOK_ON);
  let fence = false;
  for (const m of body.slice(lo, hi < 0 ? undefined : hi).matchAll(/\S[\s\S]*?(?=\n\s*\n|$(?![\s\S]))/g)) {
    const fences = m[0].match(/^(```|~~~)/gm)?.length ?? 0;
    const wall = fence || fences > 0 || /^(#{1,6}\s|\||!\[|<|\$\$|\[\^)/.test(m[0]);
    if (fences % 2) fence = !fence;
    const at = lo + m.index;
    for (const s of seg.segment(m[0])) {
      const pieces = s.segment.length > LONG ? [...s.segment.matchAll(/(?:\S+\s*){1,20}/g)].map((p) => ({ i: p.index, t: p[0] })) : [{ i: 0, t: s.segment }];
      for (const { i, t } of pieces) {
        const from = at + s.index + i + LEAD.exec(t)![0].length, to = at + s.index + i + t.trimEnd().length;
        if (!/[\p{L}\p{N}]/u.test(t)) continue;
        all.push({ start: from, end: to, marked: !wall && from < end && to > start, wall: wall || taken.some((x) => x.start < to && x.end > from) });
      }
    }
  }
  const first = all.findIndex((s) => s.marked), last = all.findLastIndex((s) => s.marked);
  if (first < 0) return [];
  let a = first, b = last;
  while (a > 0 && !all[a - 1]!.wall && all[a - 1]!.start >= start - LOOK_BACK) a--;
  while (b < all.length - 1 && !all[b + 1]!.wall && all[b + 1]!.end <= end + LOOK_ON) b++;
  return all.slice(a, b + 1).map(({ wall: _, ...s }) => s);
}

/** A highlight he made by ear (H while it plays) that no AI has looked at yet. Once he moves an edge it is his. */
export const wantsFullPoint = (a: Annotation) => !!a.heard && !a.widened && a.status !== "deleted" && !a.point;

const FullPoint = z.strictObject({ from: z.number().int(), to: z.number().int() });

/** Widens a highlight made by ear to the whole point, back and forward, as Snipd's Auto length does. His marks and words on
 *  it stay. Gives back the highlight as it stands: unchanged when he moved, removed or resized it meanwhile. */
export async function fullPoint(lib: Library, ref: string): Promise<Annotation> {
  const { item, annotation: a } = findAnnotation(lib, ref);
  const at = wantsFullPoint(a) ? anchor(item.body, a) : null;
  if (!at) return a;
  const others = readAnnotations(item).filter((x) => x.id !== a.id && !x.point).flatMap((x) => anchor(item.body, x) ?? []);
  const said = saidAround(item.body, at.start, at.end, others);
  if (!said.some((s) => s.marked)) return a;
  const words = (["keep", "question", "apply"] as const).map((f) => markText(a, f)).filter(Boolean).join("\n");
  const marked = said.flatMap((s, i) => (s.marked ? [i + 1] : []));
  const { data, ai } = await runAgent(lib, {
    prompt: "full-point", cwd: lib.root, schema: FullPoint,
    input: { source: item.meta.title, ...(words && { he_wrote: words }), sentences: said.map((s, i) => ({ n: i + 1, text: item.body.slice(s.start, s.end), ...(s.marked && { marked: true }) })) },
    check: ({ from, to }) => {
      if (from < 1 || to > said.length || from > to) return `from and to must be sentence numbers from 1 to ${said.length}, in order`;
      if (!marked.some((n) => n >= from && n <= to)) return "the passage must hold a marked sentence";
      if (from !== to && !(from >= marked[0]! && to <= marked.at(-1)!) && said[to - 1]!.end - said[from - 1]!.start > POINT_MAX) return "the passage is too long: take the shortest one that carries the point";
      return null;
    },
  });
  return withLock(paths.lock(lib), () => {
    const now = findAnnotation(lib, a.id);
    const b = now.annotation;
    // Removed, moved or already widened while the AI read, or the text itself was changed: what stands, stands.
    if (!wantsFullPoint(b) || b.start !== a.start || b.exact !== a.exact || now.item.body !== item.body) return b;
    return reviseAnnotation(now.item, b, { ...quoteSelector(item.body, said[data.from - 1]!.start, said[data.to - 1]!.end), widened: ai });
  });
}
