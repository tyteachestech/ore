import { expect, test } from "bun:test";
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
