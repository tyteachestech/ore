import { expect, test } from "bun:test";
import { readLength } from "../src/items.ts";

const p = Array.from({ length: 10 }, () => "I have kept a list of what I tried for a year.").join("\n\n");
const refs = [1999, 2004, 2011, 2016].map((y) => `Reyes, A. (${y}). Ropes and knots. Quarry Press.`).join("\n\n");

test("a paper's references are not words left to read, and a chapter called References is", () => {
  const paper = readLength(`${p}\n\n## References\n\n${refs}\n`);
  expect(paper.ends).toBeCloseTo(120 / paper.words, 2);
  expect(readLength(`${p}\n\n## References\n\n${p}\n`).ends).toBeUndefined();
  expect(readLength(`${p}\n\n## References\n\n${refs}\n\n## Chapter 2\n\n${p}${p}${p}\n`).ends).toBeUndefined();
});
test("notes and a book's folded pages are not words left to read", () => {
  expect(readLength(`${p}\n\n[^1]: A long note on ropes.\n[^2]: Another.\n`).words).toBe(120);
  expect(readLength(`Copyright page\n\n<!-- end of front matter -->\n\n${p}\n\n<!-- back matter -->\n\nAlso by\n`).words).toBe(120);
});
