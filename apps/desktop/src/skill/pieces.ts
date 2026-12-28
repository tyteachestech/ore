// A drawing in the order it is read: its boxes one at a time, each with what it holds and where its arrows go. The
// walk steps through these, VoiceOver reads them, and a drawing made from memory is compared by them.
import { bounds, boundsOf, contains, isLinear, isShape, type Box, type El, type Els } from "../draw/model";

export type Piece = {
  id: string;
  name: string;
  /** What sits inside it, by name. */
  holds: string[];
  /** Where its arrows go: the words on the arrow, and the piece it reaches. */
  to: { say: string; name: string }[];
  /** Every element that belongs to it, its arrows out included. */
  els: string[];
  box: Box;
  /** The pieces its arrows reach, and the box round it and them: what to look at when it is in hand. */
  reach: string[];
  view: Box;
};

const say = (e: El | undefined) => (e?.originalText || e?.text || "").replace(/\s+/g, " ").trim();
const area = (e: El) => e.width * e.height;

export function piecesOf(els: Els): Piece[] {
  const label = new Map(els.filter((e) => e.type === "text" && e.containerId).map((e) => [e.containerId!, e]));
  const shapes = els.filter((e) => isShape(e));
  /** The smallest box round `e`, if one holds it. */
  const parent = (e: El) => shapes.filter((s) => s !== e && area(s) > area(e) && contains(bounds(s), bounds(e))).sort((a, b) => area(a) - area(b))[0];
  const top = (e: El): El => { const p = parent(e); return p ? top(p) : e; };
  const loose = els.filter((e) => e.type === "text" && !e.containerId && say(e));
  const links = els.filter((e) => isLinear(e) && e.startBinding?.elementId && e.endBinding?.elementId);
  const byId = new Map(els.map((e) => [e.id, e]));
  const nodes = shapes.filter((s) => !parent(s));

  if (!links.length) {
    // Rows of a chart, top to bottom: what stands on one line is one piece, named by its first words.
    const all = [...nodes, ...loose.filter((t) => !parent(t))].sort((a, b) => bounds(a).y - bounds(b).y);
    const rows: { els: El[]; box: Box }[] = [];
    for (const e of all) {
      const b = bounds(e);
      const row = rows.find((r) => b.y < r.box.y + r.box.h && r.box.y < b.y + b.h);
      if (!row) rows.push({ els: [e], box: b });
      else {
        row.els.push(e);
        row.box = boundsOf(row.els)!;
      }
    }
    // Two rows that a taller element joined later are one.
    return rows
      .filter((r) => r.els.some((e) => isShape(e)) || rows.every((x) => !x.els.some((e) => isShape(e))))
      .map((r) => {
        const over = r.els.sort((a, b) => a.x - b.x || a.y - b.y);
        const names = over.map((e) => (e.type === "text" ? say(e) : say(label.get(e.id)))).filter(Boolean);
        return { id: over[0]!.id, name: names[0] ?? "Untitled", holds: names.slice(1), to: [], els: over.flatMap((e) => [e.id, ...(label.has(e.id) ? [label.get(e.id)!.id] : [])]), box: r.box, reach: [], view: r.box };
      });
  }

  const of = new Map<string, string>();
  for (const s of shapes) of.set(s.id, top(s).id);
  for (const t of loose) of.set(t.id, parent(t) ? top(t).id : t.id);
  const out = new Map<string, { to: string; e: El }[]>();
  const waits = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]));
  for (const l of links) {
    const a = of.get(l.startBinding!.elementId), b = of.get(l.endBinding!.elementId);
    if (!a || !b) continue;
    out.set(a, [...(out.get(a) ?? []), { to: b, e: l }]);
    if (a !== b) waits.get(b)?.add(a);
  }
  // Read in the arrows' direction, left to right and top to bottom where they leave a choice; a loop starts at its left.
  const by = (a: El, b: El) => bounds(a).x - bounds(b).x || bounds(a).y - bounds(b).y;
  const left = [...nodes].sort(by);
  const order: El[] = [];
  while (left.length) {
    const ready = left.find((n) => ![...(waits.get(n.id) ?? [])].some((w) => left.some((x) => x.id === w))) ?? left[0]!;
    order.push(ready);
    left.splice(left.indexOf(ready), 1);
  }
  const named = (id: string) => say(label.get(id)) || say(byId.get(id));
  const inside = (n: El) => els.filter((e) => e !== n && !isLinear(e) && !(e.type === "text" && e.containerId) && of.get(e.id) === n.id);
  const pieces = order.filter((n) => named(n.id) || inside(n).length).map((n): Piece => {
    const kids = inside(n);
    const arrows = out.get(n.id) ?? [];
    const own = [n, ...kids];
    const withWords = [...own.map((e) => e.id), ...arrows.map((a) => a.e.id)].flatMap((id) => [id, ...(label.has(id) ? [label.get(id)!.id] : [])]);
    return {
      id: n.id,
      name: named(n.id) || "Untitled",
      holds: kids.map((k) => named(k.id)).filter(Boolean),
      to: arrows.filter((a) => a.to !== n.id).map((a) => ({ say: say(label.get(a.e.id)), name: named(a.to) })).filter((a) => a.name),
      els: withWords,
      box: bounds(n),
      reach: arrows.map((a) => a.to),
      view: boundsOf([n, ...arrows.flatMap((a) => byId.get(a.to) ?? [])]) ?? bounds(n),
    };
  });
  return pieces;
}

/** The drawing in a sentence or two, for VoiceOver on the note itself. */
export const spoken = (ps: Piece[]): string =>
  ps.map((p) => [p.name, p.holds.length ? `holds ${p.holds.join(", ")}` : "", ...p.to.map((t) => `${t.say ? `${t.say}, ` : ""}leads to ${t.name}`)].filter(Boolean).join("; ")).join(". ");

/** What a person could have drawn: each box's words, inner boxes too, one of each name. Words outside any box (a legend,
 *  a caption) only count in a drawing that has no named boxes. */
export function namesIn(els: Els): { id: string; name: string }[] {
  const shape = new Set(els.filter(isShape).map((e) => e.id));
  const texts = els.filter((e) => e.type === "text" && say(e) && (!e.containerId || shape.has(e.containerId)));
  const boxed = texts.filter((e) => e.containerId);
  const seen = new Set<string>();
  return (boxed.length ? boxed : texts).map((e) => ({ id: e.containerId ?? e.id, name: say(e) })).filter((x) => !seen.has(x.name) && !!seen.add(x.name));
}

const STOP = new Set("a an the of to in on it is are they them their i my we what one and or with do does by at for this that".split(" "));
const stems = (t: string) => t.toLowerCase().replace(/['’]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));

/** Which of the drawing's words came back: a box counts when half its main words are in one of his. */
export function cameBack(theirs: { id: string; name: string }[], mine: string[]): Set<string> {
  const his = mine.map((m) => new Set(stems(m)));
  return new Set(theirs.filter(({ name }) => {
    const need = stems(name);
    // Half its words, and two of them when it has two: "four slots" is not "one slot free".
    return need.length > 0 && his.some((h) => {
      const hits = need.filter((w) => h.has(w)).length;
      return hits >= Math.min(2, need.length) && hits / need.length >= 0.5;
    });
  }).map((t) => t.id));
}
