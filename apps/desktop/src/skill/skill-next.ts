// What a skill's overview puts first, and which parts of the note it asks for. No drawing here: SkillHome.tsx has that.
import type { NotePart } from "../../../../packages/core/src/note-parts";
import { lastRead, type CardFull, type Item, type PartRecall } from "../ore";
import { latestRecalls } from "../ten-minutes";

/** The one to read on: the source he is in, the one he read last on either device (as Home leads with), else the top of his list. */
export const readOn = (toread: Item[]): Item | undefined =>
  toread.filter((i) => i.status === "reading").sort((a, b) => lastRead(b).localeCompare(lastRead(a)))[0] ?? toread[0];

/** A part of the note with words under it, its place among the note's parts, and its latest recall. */
export type Part = { p: NotePart; i: number; r?: PartRecall };

/** How many parts the page draws. */
const SHOWN = 6;
/** The parts to say from memory: never recalled first, then the longest ago. `shown`: the first six, in the note's own
 *  order; `worth`: the first of them. One recalled since he opened the page (`since`) keeps its place there, so he sees it
 *  fill, and is never asked for again at once. */
export function partsToRecall(parts: NotePart[], recalls: PartRecall[], since: number): { shown: Part[]; worth?: Part } {
  const last = latestRecalls(parts, recalls);
  const all: Part[] = parts.map((p, i) => ({ p, i, r: last[i] })).filter((x) => x.p.lines.length > 0);
  const justNow = (x: Part) => !!x.r && Date.parse(x.r.at) >= since;
  const at = (x: Part) => (x.r && !justNow(x) ? Date.parse(x.r.at) : 0);
  const old = [...all].sort((a, b) => at(a) - at(b) || a.i - b.i);
  const six = new Set(old.slice(0, SHOWN));
  return { shown: all.filter((x) => six.has(x)), worth: old.find((x) => !justNow(x)) };
}

/** The exercise due first. */
export type Opening = Pick<CardFull, "id" | "question" | "kind" | "variant" | "figure_file">;
/** Whether it can be answered on the overview, which draws it as one run of words: not one with a picture, a table, code
 *  or lines of its own, which only Review shows. */
export const answerable = (o: Opening) => !o.figure_file && !/\n|!\[|<img/i.test(o.question.trim());
export type Lead =
  | { kind: "review"; first: Opening }
  | { kind: "read"; item: Item }
  | { kind: "recall"; part: Part }
  | { kind: "failed" }
  | { kind: "add" };
/** The one thing to do first: what is due, else the source he is in, else a part of the note to say from memory, else
 *  the next source. */
export function leadOf({ first, toread, worth, failed }: { first: Opening | null; toread: Item[]; worth?: Part; failed: boolean }): Lead {
  const now = readOn(toread);
  if (first) return { kind: "review", first };
  if (now?.status === "reading") return { kind: "read", item: now };
  if (worth) return { kind: "recall", part: worth };
  if (now) return { kind: "read", item: now };
  return { kind: failed ? "failed" : "add" };
}

const WAYS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
type Box = { left: number; top: number; width: number; height: number };
/** The nearest box an arrow key goes to: the page is a grid of things, not one list. -1 with none that way. */
export function nearestThatWay(key: string, from: number, boxes: Box[]): number {
  const way = WAYS[key];
  if (!way || !boxes[from]) return -1;
  const mid = (b: Box) => [b.left + b.width / 2, b.top + b.height / 2] as const;
  const [x, y] = mid(boxes[from]);
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    const [a, c] = mid(b);
    const on = (a - x) * way[0] + (c - y) * way[1], off = Math.abs((a - x) * way[1]) + Math.abs((c - y) * way[0]);
    if (on > 8 && on + off * 2 < least) (least = on + off * 2, best = i);
  });
  return best;
}
