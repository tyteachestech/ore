import { expect, test } from "bun:test";
import "./fixtures/stub";
import { noteParts } from "../../../packages/core/src/note-parts";
import { citesOf, wordsOf } from "../src/skill/Margin";
import { whole } from "../src/skill/TriesView";

const NOTE = "## A\n\n```sh\n# install it\nbun i\n```\n\n- From [A book](ore:item/AAA).\n\n## B\n\n![Loop](attachments/loop.excalidraw)\n\n- What B says ([B](ore:item/BBB)).\n#tagged line\n";

test("a comment in a code block starts no part: a drawing opens beside its own part's words, and each source is under its part", () => {
  const parts = noteParts(NOTE);
  expect(parts.map((p) => p.heading)).toEqual(["A", "B"]);
  expect(wordsOf(NOTE, 1).map((w) => w.text)).toEqual(["What B says (B).", "#tagged line"]);
  expect(wordsOf(NOTE, 0).map((w) => w.text)).toEqual(["From A book."]);
  expect(citesOf(NOTE, parts)).toEqual([["AAA"], ["BBB"]]);
});

test("a try's plan keeps one When, typed again or not", () => {
  expect(whole("I open my inbox", "When", "When I sit down")).toBe("When I open my inbox");
  expect(whole("When I open my inbox", "When", "When I sit down")).toBe("When I open my inbox");
  expect(whole("Sunday", "When", "Saturday")).toBe("Sunday");
});
