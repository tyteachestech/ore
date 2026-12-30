import type { Annotation, AnnotationStatus, Intent } from "./annotations.ts";

/** A later choice makes this Undo inapplicable. The command bridge carries the message as text. */
export const PICK_CHANGED = "This choice changed. Check the latest plan.";
export const USE_CHANGED = "This use changed since you saved it, so it stays.";
export const ANSWER_CHANGED = "This part of your answer was changed or removed since, so it stays as it is.";
/** `ore annotate --if-note`. */
export const NOTE_CHANGED = "The words on this highlight were changed since, so they stay as they are.";
export const PLAN_CHANGED = "This plan changed. Check the latest version before saving.";

export const MARKS = ["card", "question", "apply"] as const;
export type Mark = typeof MARKS[number];
export type MarkField = "keep" | "question" | "apply";

type Marked = Pick<Annotation, "intent" | "marks">;

/** Before independent marks, one intent carried the whole highlight. Plain has no marks. */
export function marksOf(a: Marked): Mark[] {
  return a.marks ?? (a.intent === "keep" ? [] : [a.intent]);
}

export function hasMark(a: Marked, kind: Intent): boolean {
  const marks = marksOf(a);
  return kind === "keep" ? !marks.length : marks.includes(kind);
}

/** On old rows the note doubled as the question or plan. Never copy it into two fields. */
export function markText(a: Marked & Pick<Annotation, "note" | "questionText" | "plan">, kind: MarkField): string {
  if (!a.marks) {
    const field = a.intent === "card" ? "keep" : a.intent;
    return field === kind ? a.note ?? "" : "";
  }
  return (kind === "keep" ? a.note : kind === "question" ? a.questionText : a.plan) ?? "";
}

type Words = Marked & Pick<Annotation, "note" | "questionText" | "plan">;
/** What he typed in the note of a passage marked Question or Try it counts as its question or plan, unless it is a Key point too. */
const markOrNote = (a: Words, kind: "question" | "apply"): string =>
  markText(a, kind).trim() || (hasMark(a, "card") ? "" : a.note?.trim() ?? "");
export const askedText = (a: Words): string => markOrNote(a, "question");
export const plannedText = (a: Words): string => markOrNote(a, "apply");

/** What he means to do with a passage marked Try it, wherever a try is named or sent to the AI: his plan, and his note
 *  on it while the plan has no When of its own: it may only say when ("Friday, when I start the deck"). A Key point's
 *  note is about the point. */
export function triedText(a: Words & Pick<Annotation, "when">): string {
  const plan = markText(a, "apply").trim();
  const note = hasMark(a, "card") || (plan && a.when) ? "" : markText(a, "keep").trim();
  return [...new Set([plan, note])].filter(Boolean).join(" · ");
}

export function markStatus(a: Marked & Pick<Annotation, "status" | "questionStatus" | "tryStatus">, kind: "question" | "apply"): AnnotationStatus {
  if (a.status === "deleted") return "deleted";
  if (!a.marks) return a.intent === kind ? a.status : "open";
  return (kind === "question" ? a.questionStatus : a.tryStatus) ?? "open";
}

/** Lift the old fields on first edit. The scalar intent and status describe the first mark to older readers. */
export function withMarks<T extends Annotation>(a: T, selected: readonly Mark[]): T {
  const marks = MARKS.filter((kind) => selected.includes(kind));
  const intent = marks[0] ?? "keep";
  const questionStatus = a.questionStatus ?? (a.intent === "question" && a.status === "done" ? "done" : "open");
  const tryStatus = a.tryStatus ?? (a.intent === "apply" && a.status === "done" ? "done" : "open");
  return {
    ...a, marks, intent, questionStatus, tryStatus,
    status: a.status === "deleted" ? "deleted" : intent === "question" ? questionStatus : intent === "apply" ? tryStatus : "open",
    note: markText(a, "keep") || undefined,
    questionText: markText(a, "question") || undefined,
    plan: markText(a, "apply") || undefined,
  };
}

export function withMarkText<T extends Annotation>(a: T, kind: MarkField, text: string): T {
  const field = kind === "keep" ? "note" : kind === "question" ? "questionText" : "plan";
  return { ...withMarks(a, marksOf(a)), [field]: text || undefined };
}

/** For the Questions and Forge views only. Writers always use the full highlight from findAnnotation. */
export function markView(a: Annotation, kind: "question" | "apply"): Annotation {
  return { ...a, note: (kind === "question" ? askedText(a) : markText(a, kind)) || undefined, status: markStatus(a, kind) };
}

/** Search and Ask share these words, in this order, so a citation's offsets agree.
 * A hidden field stays in the log but leaves both the index and the tutor's input. */
export function visibleWords(a: Annotation): string {
  return [
    markText(a, "keep"),
    hasMark(a, "question") && markText(a, "question"),
    hasMark(a, "apply") && markText(a, "apply"),
  ].filter(Boolean).join("\n\n");
}
