import { expect, test } from "bun:test";
import { outlined, sectionName } from "../src/Outline.tsx";

test("the reading pill names the section he is in, and above the first heading never one from further down (F66)", () => {
  const book = [{ level: 2, title: "Preface" }, { level: 2, title: "Classes" }, { level: 1, title: "inside class Time:" }];
  expect(sectionName(book, 1)).toBe("Classes");
  expect(sectionName(book, -1)).toBe(""); // at the top of a book whose only top heading is on page 188
  // An article that opens with its own title as the top heading is in it from the start.
  expect(sectionName([{ level: 1, title: "Great work" }, { level: 2, title: "Curiosity" }], -1)).toBe("Great work");
  expect(sectionName([], -1)).toBe("");
});

// Month rehearsal: The Art of Public Speaking showed two entries for 31 chapters.
test("a long book's outline keeps its chapters, though they are its deepest headings, and never drops to a handful", () => {
  const h = (level: number, title: string) => ({ level, title });
  const chapter = (n: number) => [h(3, `CHAPTER ${n}. On speaking`), h(3, "QUESTIONS AND EXERCISES")];
  const book = [h(2, "The Art of Public Speaking"), ...Array.from({ length: 31 }, (_, i) => chapter(i + 1)).flat(), h(2, "APPENDICES"), h(3, "APPENDIX A")];
  expect(outlined(book).map((x) => x.title)).toEqual(["The Art of Public Speaking", ...Array.from({ length: 31 }, (_, i) => `CHAPTER ${i + 1}. On speaking`), "APPENDICES", "APPENDIX A"]);
  const unnamed = [h(2, "Part one"), ...Array.from({ length: 45 }, (_, i) => h(3, `The ${i}th talk`))];
  expect(outlined(unnamed)).toEqual(unnamed);
  // A book with chapters enough shows them without their sections.
  const sections = Array.from({ length: 12 }, (_, i) => [h(2, `Talk ${i}`), h(3, "a"), h(3, "b"), h(3, "c")]).flat();
  expect(outlined(sections)).toHaveLength(12);
});

test("a long book's outline keeps chapters numbered in Japanese, Chinese, Korean and Arabic", () => {
  const h = (level: number, title: string) => ({ level, title });
  for (const title of [(n: number) => `第${n}章 記憶`, () => "第十二章 记忆", (n: number) => `제${n}장 기억`, (n: number) => `الفصل ${n} — الذاكرة`, () => "الفصل الأول: الذاكرة"]) {
    const book = Array.from({ length: 5 }, (_, i) => [h(2, `Part ${i + 1}`), ...Array.from({ length: 8 }, (_, j) => [h(3, title(8 * i + j + 1)), h(3, "Notes")]).flat()]).flat();
    expect(outlined(book).filter((x) => x.level === 3).map((x) => x.title)).toEqual(Array.from({ length: 40 }, (_, i) => title(i + 1)));
  }
});
