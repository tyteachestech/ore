import { describe, expect, test } from "bun:test";
import { courseAuthor, lessonsOf, nextLesson, searchFields, searchFieldsOf, type Item } from "../src/ore";
import { rankScore } from "../src/match";

const lesson = (id: string, part: number, status: Item["status"], course = "c1"): Item => ({
  id, type: "youtube", title: id, dir: "", captured_at: "2026-10-28T00:00:00Z", status, skills: ["ai"], course: { id: course, title: "AI Fluency", part },
}) as unknown as Item;
const source = (id: string, status: Item["status"]): Item => ({ id, type: "article", title: id, dir: "", captured_at: "2026-10-28T00:00:00Z", status, skills: [] }) as unknown as Item;

describe("courses in lists (D79)", () => {
  test("lessons sort by part, and the next one is the first not done", () => {
    const items = [lesson("c", 3, "inbox"), lesson("a", 1, "done"), lesson("b", 2, "reading"), lesson("x", 1, "inbox", "c2")];
    expect(lessonsOf(items, "c1").map((l) => l.id)).toEqual(["a", "b", "c"]);
    expect(nextLesson(lessonsOf(items, "c1"))?.id).toBe("b");
    expect(nextLesson([lesson("a", 1, "done")])).toBeNull();
  });

  test("a course has an author only when its lessons share one: a playlist of six speakers is no one speaker's", () => {
    const by = (author?: string) => ({ ...lesson("a", 1, "inbox"), author });
    expect(courseAuthor([by("Chimamanda Ngozi Adichie"), by("Andrew Stanton")])).toBeUndefined();
    expect(courseAuthor([by(), by("3Blue1Brown"), by("3Blue1Brown")])).toBe("3Blue1Brown");
    expect(courseAuthor([by()])).toBeUndefined();
  });

  test("a lesson he is in the middle of comes before an earlier one he only looked at (month rehearsal, course M39)", () => {
    const at = (l: Item, opened_at: string) => ({ ...l, opened_at });
    const looked = at(lesson("c", 3, "reading"), "2026-11-20T19:00:00Z");
    const course = [lesson("a", 1, "done"), at(lesson("b", 2, "done"), "2026-11-22T19:00:00Z"), looked, at(lesson("d", 4, "reading"), "2026-11-20T19:05:00Z"), lesson("e", 5, "inbox")];
    expect(nextLesson(course)?.id).toBe("d");
    // Once that one is done, the one he left is next, before the ones never opened.
    expect(nextLesson(course.map((l) => (l.id === "d" ? { ...l, status: "done" } : l)))?.id).toBe("c");
  });

  test("filtering the list by a course's title finds its lessons (⌘F), as ⌘K does", () => {
    const finds = (i: Item, q: string) => rankScore(searchFields(i), q) > 0;
    expect(finds(lesson("Lesson 3: Prompts", 3, "inbox"), "ai fluency")).toBe(true);
    expect(finds(lesson("Lesson 3: Prompts", 3, "inbox"), "prompts")).toBe(true);
    expect(finds(source("Other", "inbox"), "ai fluency")).toBe(false);
  });

  test("a site is searched by its name, not its .com, which every web page shares", () => {
    const page = source("Other", "inbox");
    expect(rankScore(searchFields(page, "nytimes.com"), "nytimes")).toBeGreaterThan(0);
    expect(rankScore(searchFields(page, "nytimes.com"), "com")).toBe(0);
  });

  test("a list, ⌘K and the phone search a source by its site and its skills' names, from one helper", () => {
    const page = { ...source("Other", "inbox"), url: "https://www.nytimes.com/a", skills: ["s1", "gone"] };
    const fields = searchFieldsOf([page], [{ id: "s1", name: "Memory" }])(page);
    expect(fields).toContain("nytimes");
    expect(fields).toContain("Memory");
    expect(fields).toContain("gone");
  });
});
