import { expect, test } from "bun:test";
import { addHighlight, findAnnotation, reviseAnnotation } from "../src/annotations.ts";
import { createItem } from "../src/items.ts";
import { answerQuestion, listQuestions } from "../src/questions.ts";
import { listTries, markTried, planTry, useCount } from "../src/tries.ts";
import { tempLibrary } from "./helpers.ts";
import { AnnotationSchema } from "../src/annotations.ts";
import { hasMark, marksOf, markStatus, markText, withMarks, withMarkText } from "../src/marks.ts";

test("an older answered question keeps its own words and status through marking and unmarking", () => {
  const old = AnnotationSchema.parse({
    id: "a", rev: 2, item: "i", ts: "now", intent: "research", exact: "cite", start: 0, end: 4,
    prefix: "", suffix: "", status: "done", note: "Where?",
  });
  expect(marksOf(old)).toEqual(["question"]);
  expect(markText(old, "keep")).toBe("");
  const both = withMarkText(withMarks(old, ["apply", "question", "card"]), "apply", "Look it up");
  const plain = AnnotationSchema.parse(withMarks(withMarkText(both, "keep", "My note"), []));
  expect(hasMark(plain, "keep")).toBe(true);
  expect(plain.intent).toBe("keep");
  const back = withMarks(plain, ["question", "apply", "card"]);
  expect(marksOf(back)).toEqual(["card", "question", "apply"]);
  expect(back.intent).toBe("card");
  expect(markText(back, "keep")).toBe("My note");
  expect(markText(back, "question")).toBe("Where?");
  expect(markStatus(back, "question")).toBe("done");
  expect(markText(back, "apply")).toBe("Look it up");
  expect(markStatus(back, "apply")).toBe("open");
  expect(old.marks).toBeUndefined();
});

test("a round he closes keeps the note he read as its plan, and Undo gives the try back with no plan of its own", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Practice", body: "Try retrieval.", skills: ["learning"] });
  const a = addHighlight(item, { exact: item.body.trim(), intent: "apply", note: "Pause before the demo" });
  reviseAnnotation(item, a, { marks: ["apply"], note: "Pause before the demo", plan: undefined });
  expect(listTries(lib)[0]).toMatchObject({ passage_note: "Pause before the demo", note: undefined });
  await markTried(lib, a.id, { reflection: "Worked", again: true });
  expect(findAnnotation(lib, a.id).annotation.uses).toMatchObject([{ plan: "Pause before the demo", reflection: "Worked" }]);
  await markTried(lib, a.id, { undo: true });
  expect(listTries(lib)[0]).toMatchObject({ passage_note: "Pause before the demo", note: undefined, status: "done", reflection: "Worked" });
  // A plan he wrote in the note's own words is still his plan.
  await markTried(lib, a.id, { undo: true });
  reviseAnnotation(item, findAnnotation(lib, a.id).annotation, { note: "Pause before the demo" }, "apply");
  await markTried(lib, a.id, { reflection: "Worked", again: true });
  await markTried(lib, a.id, { undo: true });
  expect(listTries(lib)[0]).toMatchObject({ note: "Pause before the demo", status: "done" });
});

test("one passage can have an answered question and an open plan, preserving answers and uses when both are hidden", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Practice", body: "Try retrieval.", skills: ["learning"] });
  const a = addHighlight(item, { exact: item.body.trim(), intent: "card", note: "My note" });
  reviseAnnotation(item, a, { marks: ["card", "question", "apply"], note: "How often?" }, "question");
  const read = () => findAnnotation(lib, a.id).annotation;
  expect(listQuestions(lib)[0]).toMatchObject({ id: a.id, note: "How often?", status: "open" });
  const { question } = await answerQuestion(lib, a.id, { text: "Daily", card: true });
  expect(question).toMatchObject({ questionText: "How often?", questionStatus: "done", note: "My note" });
  expect(listQuestions(lib)[0]).toMatchObject({ note: "How often?", status: "done" });
  expect(listTries(lib)[0]).toMatchObject({ id: a.id, status: "open", passage_note: "My note" });
  const { tried } = await planTry(lib, a.id, { plan: "Sketch", pick: true });
  expect(tried.plan).toBe("Sketch");
  await markTried(lib, a.id, { reflection: "Worked", next: "Recall" });
  expect(listTries(lib)[0]).toMatchObject({ note: "Recall", status: "open", uses: [{ plan: "Sketch", reflection: "Worked" }] });
  reviseAnnotation(item, read(), { marks: [] });
  expect(listQuestions(lib)).toEqual([]);
  expect(listTries(lib)).toEqual([]);
  await expect(answerQuestion(lib, a.id, { text: "Late" })).rejects.toThrow(/not a question/);
  await expect(markTried(lib, a.id, {})).rejects.toThrow(/not a try/);
  reviseAnnotation(item, read(), { marks: ["question", "apply"] });
  await markTried(lib, a.id, { reflection: "Useful" });
  reviseAnnotation(item, read(), { status: "open" }, "question");
  expect(listQuestions(lib)[0]).toMatchObject({ status: "open", answers: [{ text: "Daily" }], note: "How often?" });
  expect(listTries(lib)[0]).toMatchObject({ status: "done", note: "Recall", reflection: "Useful" });
  expect(useCount(read())).toBe(2);
  await markTried(lib, a.id, { undo: true });
  await markTried(lib, a.id, { undo: true });
  expect(listTries(lib)[0]).toMatchObject({ status: "done", note: "Sketch", uses: [] });
  expect(read()).toMatchObject({ note: "My note", plan: "Sketch", questionText: "How often?", status: "open" });
  reviseAnnotation(item, read(), { status: "deleted" });
  await expect(planTry(lib, a.id, { plan: "Late" })).rejects.toThrow(/not a try/);
  await expect(answerQuestion(lib, a.id, { done: true })).rejects.toThrow(/not a question/);
});

test("a question typed in a highlight's note is the question his lists show, unless the highlight is a Key point too", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Greedy", body: "Sort by cost. Take the best first." });
  const mark = (exact: string, marks: ("card" | "question")[], note: string) => reviseAnnotation(item, addHighlight(item, { exact, intent: "question" }), { marks, note });
  mark("Sort by cost.", ["question"], "Why 1/cost?");
  mark("Take the best first.", ["card", "question"], "The core of it");
  expect(listQuestions(lib).map((q) => [q.exact, q.note]).sort()).toEqual([["Sort by cost.", "Why 1/cost?"], ["Take the best first.", undefined]]);
});

test("saving a full edited highlight whose first mark is a question still writes its independent note", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Practice", body: "Try retrieval." });
  const q = addHighlight(item, { exact: item.body.trim(), intent: "question", note: "Why?" });
  const edited = withMarkText(q, "keep", "My note");
  reviseAnnotation(item, q, edited);
  expect(findAnnotation(lib, q.id).annotation).toMatchObject({ note: "My note", questionText: "Why?" });
});
