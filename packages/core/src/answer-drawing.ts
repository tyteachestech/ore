import { z } from "zod";

/** Coordinates count in pairs, labels in Unicode code points and compact JSON in UTF-8 bytes. */
export const ANSWER_DRAWING_LIMITS = { width: 560, height: 272, bytes: 128 * 1024, marks: 256, points: 8192, label: 160 } as const;
const { width, height, label, bytes, marks, points } = ANSWER_DRAWING_LIMITS;
const markup = /<\/?[a-z][^>]*>|<!--|<!doctype|\[[^\]]*\]\s*\(|\[\[|\b(?:[a-z][\w+.-]*:\/\/|www\.|(?:mailto|javascript|data|ore):\S)/iu;
const Label = z.string().refine((s) =>
  !!s.trim() && s.length <= label * 2 && [...s].length <= label && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(s) && !markup.test(s),
  `Use a plain label of 1 to ${label} characters without links or markup.`,
);
const Point = z.tuple([z.number().min(0).max(width), z.number().min(0).max(height)]);
const Mark = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pen"), points: z.array(Point).min(1) }),
  z.strictObject({ kind: z.enum(["box", "arrow"]), a: Point, b: Point }),
  z.strictObject({ kind: z.literal("label"), at: Point, text: Label }),
]);

export const AnswerDrawingSchema = z.strictObject({ v: z.literal(1), marks: z.array(Mark).min(1).max(marks) })
  .refine((d) => d.marks.reduce((n, m) => n + (m.kind === "pen" ? m.points.length : m.kind === "label" ? 1 : 2), 0) <= points,
    `Use at most ${points} points in one drawing.`)
  .refine((d) => new TextEncoder().encode(JSON.stringify(d)).length <= bytes, "The drawing is too large to save.");
export type AnswerDrawing = z.infer<typeof AnswerDrawingSchema>;
