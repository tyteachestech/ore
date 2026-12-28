// A try's stone and a question's disc say how far each has come (D322, skill/Marks.tsx).
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Stone } from "../src/Forge";
import { askShare, QuestionMark } from "../src/skill/Marks";

const unlit = (uses: number, waiting = false) => (/<g class="unlit">(.*?)<\/g>/.exec(renderToStaticMarkup(<Stone uses={uses} waiting={waiting} />))?.[1] ?? "").split("<path").length - 1;

test("a try's stone is lit half by the first use and whole by the second", () => {
  expect([0, 1, 2, 5].map((n) => unlit(n))).toEqual([8, 4, 0, 0]);
  expect(unlit(0, true)).toBe(0); // waiting, it is grey all over
});

test("a question's disc fills with each piece, and only his answer fills it", () => {
  const shares = [0, 1, 2, 3, 40].map(askShare);
  expect(shares[0]).toBe(0);
  for (let i = 1; i < shares.length; i++) expect(shares[i]!).toBeGreaterThan(shares[i - 1]!);
  expect(shares.at(-1)!).toBeLessThan(1);
  const open = renderToStaticMarkup(<QuestionMark q={{ status: "open", answers: [1] }} size={22} />);
  expect(open).toContain("--left:50.0%");
  expect(open).not.toContain("Answered");
  const done = renderToStaticMarkup(<QuestionMark q={{ status: "done", answers: [] }} size={22} />);
  expect(done).toContain("--left:0.0%");
  expect(done).toContain('aria-label="Answered"');
});
