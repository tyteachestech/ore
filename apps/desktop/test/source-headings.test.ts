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
