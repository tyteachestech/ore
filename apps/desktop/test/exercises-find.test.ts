import { expect, test } from "bun:test";
import { matching } from "../src/Exercises";
import { byName, sorted } from "../src/Skills";
import { zoomTo } from "../src/FigureZoom";
import type { Skill } from "../src/ore";

test("an exercise is found by words of its question, its answer and its source, all of them together", () => {
  const cards = [{ question: "What is Spacing?", answer: "Review later", item: "a" }, { question: "What is recall?", answer: "Spacing helps", item: "b" }];
  const found = (find: string) => matching(cards, find, (i) => (i === "a" ? "Ebbinghaus" : "Karpicke")).map((c) => c.item);
  expect(found("")).toEqual(["a", "b"]);
  expect(found("SPACING")).toEqual(["a", "b"]);
  expect(found("spacing karp")).toEqual(["b"]);
  expect(found("nothing")).toEqual([]);
});

test("skills A to Z go as Finder orders names: case aside, 2 before 10", () => {
  const skills = ["Part 10", "writing", "AI", "Part 2"].map((name) => ({ id: name, name }) as Skill);
  expect(sorted(skills).map((s) => s.name)).toEqual(["AI", "Part 2", "Part 10", "writing"]);
  expect([byName(skills), byName(sorted(skills))]).toEqual([false, true]);
});

test("a figure zooms about the pointer, no smaller than it opened and never off the window", () => {
  const size = { w: 800, h: 600 }, win = { w: 1000, h: 800 }, open = { k: 1, x: 0, y: 0 };
  const near = zoomTo(open, 4, { x: 100, y: -50 }, size, win);
  expect(near).toEqual({ k: 4, x: -300, y: 150 });
  expect(zoomTo(near, 0.2, { x: 0, y: 0 }, size, win)).toEqual(open);
  expect(zoomTo(open, 2, { x: 9000, y: 0 }, size, win).x).toBe(-324);
});
