import { expect, test } from "bun:test";
import { addSnippet } from "../../../packages/core/src/ingest/index.ts";
import { listQuestions } from "../../../packages/core/src/questions.ts";
import { tempLibrary } from "../../../packages/core/test/helpers.ts";
import { questionText, typedQuestion } from "../src/Questions";

// F-new-long-typed-question
test("a saved long typed question is routed to its answer form", async () => {
  const lib = await tempLibrary();
  const text = "Past exam: If consumer preferences are U(x,y)=min{x,y}, why does purchasing only good x fail to raise utility?";
  await addSnippet(lib, { text, intent: "question" });
  const [question] = listQuestions(lib);
  expect(typedQuestion(question!)).toBe(true);
});

test("a question's one line: a highlight's passage reads without its Markdown, a typed question stays as typed", () => {
  expect(questionText({ exact: "Retrieval is **the** [learning event](https://example.test/a),\nnot a measurement", typed: false })).toBe("Retrieval is the learning event, not a measurement");
  expect(questionText({ exact: "What do __init__ and *args do?", typed: true })).toBe("What do __init__ and *args do?");
  expect(questionText({ exact: "The hippocampus *replays* the day", typed: false, note: " Why replay? " })).toBe("Why replay?");
});
