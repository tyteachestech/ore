import { expect, test } from "bun:test";
import { sourceHeadings, headingAt } from "../src/source-headings";

test("a passage finds its own heading across code, repeated names and heading links", () => {
  const text = "Intro 🌄\n\n## A [trial](https://example.org) ##\nStart\n\n~~~~md\n### Not a heading\n~~~\n# Still code\n~~~~\nLater\n\n## A trial\nLast";
  const list = sourceHeadings(text);
  expect(list).toEqual([
    { start: text.indexOf("## A"), level: 2, title: "A trial" },
    { start: text.lastIndexOf("## A"), level: 2, title: "A trial" },
  ]);
  expect(headingAt(list, 0)).toBeUndefined();
  expect(headingAt(list, text.indexOf("Later"))).toBe(list[0]);
  expect(headingAt(list, text.lastIndexOf("## A"))).toBe(list[1]);
  expect(headingAt(list, text.length)).toBe(list[1]);
});

test("underlined headings start at the title and skip code, lists and section breaks", () => {
  const text = "## Overview\n\nMethods\n-------\n\nResults\n**and** limits\n===\n\n~~~md\nCode\n---\n~~~\n\n- Item\n---\n\n---\n\nEnd";
  const list = sourceHeadings(text);
  expect(list).toEqual([
    { start: 0, level: 2, title: "Overview" },
    { start: text.indexOf("Methods"), level: 2, title: "Methods" },
    { start: text.indexOf("Results"), level: 1, title: "Results and limits" },
  ]);
  expect(headingAt(list, text.indexOf("Methods"))).toBe(list[1]);
  expect(headingAt(list, text.indexOf("End"))).toBe(list[2]);
});

test("a code fence inside a list and a one-line code span leave later headings intact", () => {
  const text = "## Start\n\n- ```sh\n  # comment\n  ```\n\n## Next\n\n```inline```\n\nAfter\n=====\n\nEnd";
  const list = sourceHeadings(text);
  expect(list).toEqual([
    { start: 0, level: 2, title: "Start" },
    { start: text.indexOf("## Next"), level: 2, title: "Next" },
    { start: text.indexOf("After"), level: 1, title: "After" },
  ]);
  expect(headingAt(list, text.indexOf("comment"))).toBe(list[0]);
  expect(headingAt(list, text.indexOf("inline"))).toBe(list[1]);
  expect(headingAt(list, text.indexOf("End"))).toBe(list[2]);
});

test("backticks in the same line rule out a backtick fence", () => {
  const text = "```a code example```\n\n## Chapter two\n";
  expect(sourceHeadings(text)).toEqual([{ start: text.indexOf("##"), level: 2, title: "Chapter two" }]);
});

test("a quoted fence stays literal inside a code example", () => {
  const text = "## Start\n\n~~~md\n> ~~~\n# comment\n~~~\n\n## Next\nBody";
  const list = sourceHeadings(text);
  expect(list).toEqual([
    { start: 0, level: 2, title: "Start" },
    { start: text.indexOf("## Next"), level: 2, title: "Next" },
  ]);
  expect(headingAt(list, text.indexOf("comment"))).toBe(list[0]);
  expect(headingAt(list, text.indexOf("Body"))).toBe(list[1]);
});

test("an underlined heading can start with inline code", () => {
  const text = "## Overview\n\n```grep``` options\n----------------\n\nUse -i to ignore case.";
  const list = sourceHeadings(text);
  expect(headingAt(list, text.indexOf("Use"))).toEqual({ start: text.indexOf("```"), level: 2, title: "grep options" });
});

test("leaving a blockquote ends its code example before the next section", () => {
  const text = "## Start\n\n> ~~~md\n> quoted example\n\n~~~js\nlet x = 1\n~~~\n\n## Next\nBody";
  const list = sourceHeadings(text);
  expect(headingAt(list, text.indexOf("Body"))?.title).toBe("Next");
});
