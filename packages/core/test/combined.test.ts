import { expect, test } from "bun:test";
import { addHighlight, readAnnotations, reviseAnnotation } from "../src/annotations.ts";
import { passageText, retrieve } from "../src/ai/ask.ts";
import { cutText, restoreCut } from "../src/cut.ts";
import { withIndex } from "../src/db.ts";
import { addText } from "../src/ingest/index.ts";
import { findItem } from "../src/items.ts";
import { withMarks } from "../src/marks.ts";
import { tempLibrary } from "./helpers.ts";

async function example() {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Demo\n\nOpen on the result.\n\nShow the process next.");
  const a = addHighlight(item, { exact: "Open on the result.", intent: "card", note: "Foreshadowing" });
  const marked = reviseAnnotation(item, a, { marks: ["card", "question", "apply"], questionText: "Which audience?", plan: "Film a timelapse" });
  return { lib, item, marked };
}

test("search and Ask cite one highlight and only the active fields", async () => {
  const { lib, item, marked } = await example();
  const search = (word: string) => withIndex(lib, undefined, (idx) => idx.search(word).map((h) => h.ref));
  for (const word of ["Foreshadowing", "audience", "timelapse"]) expect(search(word)).toEqual([marked.id]);
  const hit = retrieve(lib, "timelapse").find((p) => p.ref === marked.id)!;
  expect(passageText(lib, hit).slice(hit.start, hit.end)).toBe(hit.text);
  expect(hit.text).toContain("Film a timelapse");
  reviseAnnotation(item, marked, withMarks(marked, ["card", "question"]));
  expect(search("timelapse")).toEqual([]);
  expect(search("audience")).toEqual([marked.id]);
  expect(passageText(lib, hit)).not.toContain("timelapse");
});

test("a question survives cutting and restoring its passage even with a Key point", async () => {
  const { lib, item, marked } = await example();
  const cut = await cutText(lib, item.meta.id, marked.start, marked.end);
  const highlights = () => readAnnotations(findItem(lib, item.meta.id));
  expect(highlights().map((x) => x.id)).toEqual([marked.id]);
  await restoreCut(lib, item.meta.id, cut.id);
  expect(highlights().map((x) => x.plan)).toEqual(["Film a timelapse"]);
});
