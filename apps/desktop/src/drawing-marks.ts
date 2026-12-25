import { ANSWER_DRAWING_LIMITS as limits, AnswerDrawingSchema, type AnswerDrawing } from "../../../packages/core/src/answer-drawing";
import { fontOf } from "./draw/render";
import { DEFAULT_STYLE, linear, shape, text, topAt, type El, type Pt } from "./draw/model";

export type Mark = AnswerDrawing["marks"][number];
type Tool = "Pen" | "Arrow" | "Box" | "Eraser";
const { width, height } = limits;
const style = { ...DEFAULT_STYLE, fontSize: 19, strokeWidth: 2, roundness: { type: 3, value: 8 } };
const snap = (v: number, extent: number) => Math.max(2, Math.min(Math.round(v * 2) / 2, extent - 2));
export const drawingPoint = (x: number, y: number): Pt => [snap(x, width), snap(y, height)];

// The same whole label must fit both the response and its checked picture. Break at
// spaces where possible and between graphemes for a long, unbroken name or emoji.
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function labelMeasure() {
  const ctx = typeof document !== "undefined" && document.createElement("canvas").getContext("2d");
  if (ctx) ctx.font = `${style.fontSize}px ${fontOf(style.fontFamily)}`;
  return (s: string) => ctx ? ctx.measureText(s).width : s.length * style.fontSize * 0.55;
}

export function drawingLabel(at: Pt, value: string, measure = labelMeasure()) {
  const max = width - 24;
  const lines: string[] = [];
  // WebKit can kern a pair on the canvas but use both full advances in SVG.
  // Fit both metrics so even a run of narrow letters stays inside the board.
  let line = "", advance = 0, widest = 0;
  const flush = () => {
    lines.push(line);
    widest = Math.max(widest, advance, measure(line));
    line = "";
    advance = 0;
  };
  const append = (s: string, size: number) => {
    if (line && Math.max(advance + size, measure(line + s)) > max) flush();
    line += s;
    advance += size;
  };
  for (const word of value.split(/(\s+)/u)) {
    const parts = Array.from(graphemes.segment(word), ({ segment }) => segment);
    const size = parts.reduce((a, s) => a + measure(s), 0);
    if (Math.max(size, measure(word)) <= max) append(word, size);
    else {
      if (line) flush();
      for (const part of parts) append(part, measure(part));
    }
  }
  flush();
  const el = text(at, lines.join("\n"), style);
  el.width = Math.ceil(widest);
  el.x = Math.max(4, Math.min(at[0], width - el.width - 10));
  el.y = Math.max(3, Math.min(at[1] - el.height / 2, height - el.height - 4));
  return el;
}

/** Use Notes geometry for hit testing and rendering. Only the compact marks travel with the answer. */
export function drawingElement(m: Mark): El {
  if (m.kind === "pen") return { ...linear("line", m.points, style), type: "freedraw" };
  if (m.kind === "arrow") return linear("arrow", [m.a, m.b], style);
  if (m.kind === "label") return drawingLabel(m.at, m.text);
  const { a, b } = m;
  return shape("rectangle", { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }, style);
}

/** A single gesture is one undo step. Erase against the original scene so rubbing a mark
 *  twice in one pass never peels away the layer underneath it. */
export class DrawingStroke {
  private points: Pt[] = [];
  private removed = new Set<El>();
  constructor(private tool: Tool, private before: Mark[], private els: El[] = before.map(drawingElement)) {}

  add(p: Pt) {
    const last = this.points.at(-1);
    if (last && last[0] === p[0] && last[1] === p[1]) return;
    if (this.tool === "Eraser") {
      const from = last ?? p, dx = p[0] - from[0], dy = p[1] - from[1];
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
      for (let i = 1; i <= steps; i++) {
        const hit = topAt(this.els, [from[0] + dx * i / steps, from[1] + dy * i / steps], 9);
        if (hit) this.removed.add(hit);
      }
      this.points[0] = p;
    } else if (this.tool === "Pen") {
      // Keep the first excess point so validation rejects the entire stroke.
      if (this.points.length <= limits.points) this.points.push(p);
    } else this.points[last ? 1 : 0] = p;
  }

  private mark(): Mark | undefined {
    const a = this.points[0], b = this.points.at(-1);
    if (!a || !b || this.tool === "Eraser") return;
    if (this.tool === "Pen") return { kind: "pen", points: this.points };
    const w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
    if (w + h < 5 || (this.tool === "Box" && (!w || !h))) return;
    return { kind: this.tool === "Box" ? "box" : "arrow", a, b };
  }

  marks() {
    if (this.removed.size) return this.before.filter((_, i) => !this.removed.has(this.els[i]!));
    const mark = this.mark();
    return mark ? [...this.before, mark] : this.before;
  }

  scene() {
    if (this.removed.size) return this.els.filter((e) => !this.removed.has(e));
    const mark = this.mark();
    return mark ? [...this.els, drawingElement(mark)] : this.els;
  }
}

/** Validate once on release. Keep the caller's shared, immutable prior marks for Undo. */
export function checkedDrawing(marks: Mark[]): { value: AnswerDrawing | undefined } | { error: string } {
  if (!marks.length) return { value: undefined };
  if (marks.length > limits.marks) return { error: "This drawing is full. Erase a mark and try again." };
  const value = { v: 1, marks } as const;
  const checked = AnswerDrawingSchema.safeParse(value);
  return checked.success ? { value } : { error: checked.error.issues[0]!.message };
}
