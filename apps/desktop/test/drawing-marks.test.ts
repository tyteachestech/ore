import { expect, test } from "bun:test";
import { ANSWER_DRAWING_LIMITS as limits } from "../../../packages/core/src/answer-drawing";
import { topAt, type Pt } from "../src/draw/model";
import { DrawingStroke, checkedDrawing, drawingElement, drawingLabel, drawingPoint, type Mark } from "../src/drawing-marks";

const pen: Mark = { kind: "pen", points: [[26, 22]] };
const box: Mark = { kind: "box", a: [20, 15], b: [200, 100] };

test("a tap leaves an erasable dot, tiny moves coalesce and a long pen stroke stays within the sheet", () => {
  const s = new DrawingStroke("Pen", []);
  for (const p of [[26.01, 21.99], [26, 22], [26.1, 22.05]] as Pt[]) s.add(drawingPoint(...p));
  expect(s.marks()).toEqual([pen]);
  expect(topAt(s.scene(), [26, 22], 1)?.type).toBe("freedraw");
  s.add(drawingPoint(563.1, -2));
  s.add(drawingPoint(32.76, 219.34));
  expect(s.marks()).toEqual([{ kind: "pen", points: [[26, 22], [558, 2], [33, 219.5]] }]);
  expect(checkedDrawing(s.marks())).toEqual({ value: { v: 1, marks: s.marks() } });
});

test("each drag adds a single arrow or box. Preserve direction, ignore taps and keep prior work immutable", () => {
  const old = [pen];
  for (const tool of ["Box", "Arrow"] as const) {
    const s = new DrawingStroke(tool, old);
    s.add([210, 162]);
    s.add([210, 163]);
    expect(s.marks()).toBe(old);
    s.add([38, 62]);
    expect(s.marks()).toEqual([pen, { kind: tool === "Box" ? "box" : "arrow", a: [210, 162], b: [38, 62] }]);
    const last = s.scene().at(-1);
    expect(last?.type).toBe(tool === "Box" ? "rectangle" : "arrow");
    if (tool === "Box") expect(last).toMatchObject({ x: 38, y: 62, width: 172, height: 100 });
    expect(old).toEqual([pen]);
  }
});

test("the eraser hits the topmost mark once, covers large jumps, and returns undefined for an empty drawing", () => {
  const both = [box, pen];
  const tap = new DrawingStroke("Eraser", both);
  tap.add([26, 22]);
  expect(tap.marks()).toEqual([box]);
  expect(both).toEqual([box, pen]);
  const sweep = new DrawingStroke("Eraser", [pen]);
  sweep.add([5, 22]);
  sweep.add([120, 22]);
  expect(checkedDrawing(sweep.marks())).toEqual({ value: undefined });
});

test("a long unbroken label fits at the edge without cutting a Unicode character", () => {
  const value = "😀".repeat(limits.label);
  const label: Mark = { kind: "label", text: value, at: [559, 271] };
  const el = drawingElement(label);
  expect(el.text!.replaceAll("\n", "")).toBe(value);
  expect(el.text!.split("\n").every((s) => !/[\p{Cs}]/u.test(s))).toBe(true);
  expect(el.x).toBeGreaterThanOrEqual(0);
  expect(el.y).toBeGreaterThanOrEqual(0);
  expect(el.x + el.width).toBeLessThanOrEqual(limits.width);
  expect(el.y + el.height).toBeLessThanOrEqual(limits.height);
  expect(checkedDrawing([label])).toEqual({ value: { v: 1, marks: [label] } });
  for (const text of [value + "x", "https://example.test", "<b>label</b>"]) {
    expect(checkedDrawing([pen, { ...label, text }])).toHaveProperty("error");
  }
});

test("a compact pair on canvas may still use the full width of both letters in WebKit SVG", () => {
  const value = "t".repeat(160);
  const label = drawingLabel([560, 272], value, (s) => s.length === 1 ? 7.45 : s.length * 6.21);
  const lines = label.text!.split("\n");
  expect(lines.join("")).toBe(value);
  const svgWidth = Math.max(...lines.map((s) => s.length * 7.45));
  expect(label.x + svgWidth).toBeLessThanOrEqual(limits.width);
  expect(label.width).toBeGreaterThanOrEqual(svgWidth);
});

test("a rejected stroke never commits the prefix that happened to fit", () => {
  const old: Mark[] = [{ kind: "pen", points: Array.from({ length: limits.points - 1 }, () => [1, 2]) }];
  const s = new DrawingStroke("Pen", old);
  s.add([40, 44]);
  expect(checkedDrawing(s.marks())).toHaveProperty("value");
  s.add([60, 54]);
  expect(checkedDrawing(s.marks())).toHaveProperty("error");
  expect(checkedDrawing(old)).toHaveProperty("value");
  expect(checkedDrawing([...Array.from({ length: limits.marks }, () => box), pen])).toHaveProperty("error");
  const large: Mark = { kind: "label", at: [4, 4], text: "😀".repeat(limits.label) };
  expect(checkedDrawing(Array.from({ length: 220 }, () => large))).toHaveProperty("error");
});
