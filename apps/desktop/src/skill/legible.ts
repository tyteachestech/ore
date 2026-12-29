// A drawing's words, large enough to read at the size it is shown. The file is never changed: each time a drawing is
// placed, the words that would come out under `min` pixels are grown for that width, inside the room their box, arrow
// or gap has. Everything else (boxes, arrows, colours, places) is as it was drawn.
import { bounds, boundsOf, contains, isLinear, lineHeightOf, measureText, SANS, wrap, type Box, type El, type Els } from "../draw/model";

/** The smallest a label is drawn on screen, where its room allows. */
export const MIN_PX = 12.5;
/** What the drawing keeps free round itself (draw/export.ts). */
const EDGE = 16;

const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const words = (e: El) => e.originalText || e.text || "";
/** Whether every word fits a line whole: a label is never broken inside a word to make it bigger. */
const whole = (t: string, w: number, size: number, family: number) => t.split(/\s+/).every((x) => measureText(x, size, family).width <= w);

/** The room a label has in its box, and how much of a diamond's or ellipse's corner its lines may use. */
function room(c: El, w: number, h: number): boolean {
  if (c.type === "diamond") return w / c.width + h / c.height <= 1.02;
  if (c.type === "ellipse") return (w / c.width) ** 2 + (h / c.height) ** 2 <= 0.96;
  return w <= c.width - 12 && h <= c.height - 6;
}

/** A label that would cover most of its own arrow stands over the line instead, so the arrow is still seen. */
function overLine(line: El, label: Box): number | null {
  const l = bounds(line);
  return l.w > l.h * 3 && label.w + 8 > l.w * 0.6 ? l.y + l.h / 2 - label.h - 6 : null;
}

export function legible(els: Els, scale: number, min = MIN_PX): { els: El[]; least: number } {
  const want = min / scale;
  const byId = new Map(els.map((e) => [e.id, e]));
  const page = boundsOf(els) ?? { x: 0, y: 0, w: 0, h: 0 };
  const shapes = els.filter((e) => e.type !== "text" && !isLinear(e));
  // Words already placed: the ones left alone first, then each as it is grown.
  const placed = new Map<string, Box>(els.filter((e) => e.type === "text").map((e) => [e.id, bounds(e)]));
  let least = Infinity;
  const out = els.map((e) => {
    if (e.type !== "text") return e;
    const size = e.fontSize ?? 20;
    const line = e.containerId ? byId.get(e.containerId) : undefined;
    const done = (at: El) => {
      const y = line && isLinear(line) ? overLine(line, bounds(at)) : null;
      const to = y === null ? at : { ...at, y };
      least = Math.min(least, (to.fontSize ?? 20) * scale);
      placed.set(e.id, bounds(to));
      return to;
    };
    if (size >= want || e.angle) return done(e);
    const family = e.fontFamily ?? SANS;
    const lh = lineHeightOf(e);
    const c = e.containerId ? byId.get(e.containerId) : undefined;
    const box = c && !isLinear(c) ? c : undefined;
    // A box holding others keeps its title in the strip above them.
    const inner = box ? shapes.filter((s) => s !== box && contains(bounds(box), bounds(s))) : [];
    const roof = inner.length ? Math.min(...inner.map((s) => s.y)) : 0;
    const at = bounds(e);
    const mid = { x: at.x + at.w / 2, y: at.y + at.h / 2 };
    for (let f = want; f > size; f -= 0.5) {
      const w = box ? (box.type === "diamond" ? box.width * 0.62 : box.type === "ellipse" ? box.width * 0.74 : box.width - 12) : Infinity;
      const text = box ? wrap(words(e), w, f, family) : (e.text ?? "");
      if (box && !whole(words(e), w, f, family)) continue;
      const m = measureText(text, f, family, lh);
      if (box && inner.length ? !(m.width <= box.width - 12 && m.height <= roof - box.y - 8) : box && !room(box, m.width, m.height)) continue;
      const left = (!c && e.textAlign !== "center") || (!!box && e.textAlign === "left");
      // Words at the left of a box, or loose inside one, stay off its edges.
      const holds = box ? (left ? box : undefined) : !c ? shapes.find((s) => contains(bounds(s), at)) : undefined;
      if (holds && m.width > holds.width - 20) continue;
      const x0 = left ? at.x : mid.x - m.width / 2;
      const x = holds ? Math.min(Math.max(x0, holds.x + 10), holds.x + holds.width - 10 - m.width) : x0;
      const y = box && inner.length ? box.y + (roof - box.y - m.height) / 2 : mid.y - m.height / 2;
      const b = { x, y, w: m.width, h: m.height };
      if (!box) {
        if (b.x < page.x - EDGE / 2 || b.x + b.w > page.x + page.w + EDGE / 2 || b.y < page.y - EDGE / 2 || b.y + b.h > page.y + page.h + EDGE / 2) continue;
        const near = { x: b.x - 5, y: b.y - 1, w: b.w + 10, h: b.h + 2 };
        // A box it already sat in may hold it still; any other is in its way.
        if (shapes.some((s) => hit(near, bounds(s)) && !contains(bounds(s), b))) continue;
        if ([...placed].some(([id, p]) => id !== e.id && hit(near, p) && !hit(at, p))) continue;
      }
      return done({ ...e, text, fontSize: f, x, y, width: m.width, height: m.height });
    }
    return done(e);
  });
  return { els: out, least: least === Infinity ? min : least };
}
