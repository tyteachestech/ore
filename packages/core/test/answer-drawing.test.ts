import { expect, test } from "bun:test";
import { AnswerDrawingSchema, type AnswerDrawing } from "../src/index.ts";

test("an answer drawing keeps the pen, shapes, plain label, subpixel points and canvas edges", () => {
  const drawing: AnswerDrawing = {
    v: 1,
    marks: [
      { kind: "pen", points: [[0, 0], [0.25, 15.5], [560, 272]] },
      { kind: "box", a: [560, 0], b: [0, 272] },
      { kind: "arrow", a: [45, 78], b: [2, 3] },
      { kind: "label", at: [2, 3], text: "2 < x ≤ 5 · 水" },
    ],
  };
  expect(AnswerDrawingSchema.parse(drawing)).toEqual(drawing);
});

const dot = { kind: "pen", points: [[0, 0]] };
const scene = (...marks: unknown[]) => ({ v: 1, marks });

test("a drawing refuses empty or off-canvas marks, other versions, links, files and extra fields", () => {
  const bad = [
    { v: 2, marks: [dot] }, scene(), { ...scene(dot), files: [] },
    scene({ kind: "pen", points: [] }), scene({ kind: "image", src: "file:///example" }),
    scene({ ...dot, href: "https://example.org" }), scene({ kind: "label", text: "A", at: [0, 0], html: "<i>A</i>" }),
    scene({ kind: "arrow", a: [0, 0], b: [560.01, 272] }), scene({ kind: "box", a: [0, 0], b: [2, -1] }),
    ...[[0, 273], [-1, 0], [NaN, 0], [0, Infinity], [1, 2, 3], ["1", 2]].map((p) => scene({ kind: "pen", points: [p] })),
  ];
  expect(bad.filter((s) => AnswerDrawingSchema.safeParse(s).success)).toEqual([]);
  expect(scene(dot)).toEqual(AnswerDrawingSchema.parse(scene(dot)));
});

const label = (text: string) => ({ kind: "label", at: [0, 0], text });

test("drawing labels are short plain text, with no HTML, embedded links or control characters", () => {
  for (const text of ["", " \t ", "a\0b", "🌊".repeat(161), "<img src=x>", "A <b>key</b>", "https://example.net", "[label](note.md)", "file:///notes.txt"]) {
    expect(AnswerDrawingSchema.safeParse(scene(label(text))).success).toBe(false);
  }
  const full = scene(label("🌊".repeat(160)));
  expect(full).toEqual(AnswerDrawingSchema.parse(full));
});

test("the whole drawing has a mark, point and compact JSON byte limit, with no truncation", () => {
  const stroke = (n: number) => ({ kind: "pen", points: Array(n).fill([23, 42]) });
  const full = scene(stroke(8189), { kind: "box", a: [0, 0], b: [1, 1] }, label("x"));
  expect(full).toEqual(AnswerDrawingSchema.parse(full));
  expect(AnswerDrawingSchema.safeParse(scene(stroke(4096), stroke(4096), dot)).success).toBe(false);
  expect(AnswerDrawingSchema.safeParse(scene(...Array(256).fill(dot))).success).toBe(true);
  expect(AnswerDrawingSchema.safeParse(scene(...Array(257).fill(dot))).success).toBe(false);
  const oversized = scene(...Array(225).fill(label("🌊".repeat(150))));
  expect(JSON.stringify(oversized).length).toBeLessThan(128 * 1024);
  expect(AnswerDrawingSchema.safeParse(oversized).success).toBe(false);
});
