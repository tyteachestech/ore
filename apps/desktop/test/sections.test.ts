import { expect, test } from "bun:test";
import { sectionStep } from "../src/sections";


test("a step between sections goes to the next start, back to this one's, and from its first seconds to the one before", () => {
  const list = [{ t: 60, title: "A" }, { t: 120, title: "B" }];
  expect(sectionStep(list, 10, 1)).toBe(60);
  expect(sectionStep(list, 130, 1)).toBeUndefined();
  expect(sectionStep(list, 100, -1)).toBe(60);
  expect(sectionStep(list, 61, -1)).toBe(0);
  expect(sectionStep(list, 121, -1)).toBe(60);
  expect(sectionStep([], 20, -1)).toBe(0);
});
