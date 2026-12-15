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
