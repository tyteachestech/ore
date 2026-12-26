import { expect, test } from "bun:test";
import { lineAfter, lineKey, linesOf, type Line } from "../src/lines";
import { inListOrder, type Item } from "../src/ore";

const item = (id: string, course?: string): Item => ({
  id, type: "youtube", title: id, dir: "", captured_at: "2026-10-28T00:00:00Z", status: "inbox", skills: [], ...(course && { course: { id: course, title: "AI Fluency", part: 1 } }),
}) as unknown as Item;
const lessons = [item("l1", "c1"), item("l2", "c1")];
const course = (open: boolean): Line => ({ kind: "course", id: "c1", title: "AI Fluency", lessons, next: lessons[0]!, open });
const row = (i: Item, lesson?: boolean): Line => ({ kind: "item", item: i, ...(lesson && { lesson }) });
const open: Line[] = [row(item("a")), course(true), row(lessons[0]!, true), row(lessons[1]!, true), row(item("b"))];

test("a row that leaves the list hands the selection to the row after it", () => {
  const now = open.filter((l) => lineKey(l) !== "a");
  expect(lineKey(lineAfter(open, now, "a")!)).toBe("course:c1");
  expect(lineKey(lineAfter(open, open.filter((l) => lineKey(l) !== "l1"), "l1")!)).toBe("l2");
});

test("a selected lesson whose course is collapsed hands the selection to its course, not past it", () => {
  const shut: Line[] = [row(item("a")), course(false), row(item("b"))];
  expect(lineKey(lineAfter(open, shut, "l1")!)).toBe("course:c1");
  expect(lineKey(lineAfter(open, shut, "l2")!)).toBe("course:c1");
});

test("a course's lessons listed one by one stand in course order, in the places their touches give them (month rehearsal)", () => {
  // Added first to last, a playlist stood last lesson first on its skill's page: Read next began with lesson 6.
  const at = (id: string, captured_at: string, more: object = {}) => ({ ...item(id), captured_at, ...more }) as Item;
  const lesson = (part: number, captured_at: string, more: object = {}) => at(`l${part}`, captured_at, { course: { id: "c1", title: "Stories", part }, ...more });
  const ids = (items: Item[]) => inListOrder(items).map((i) => i.id);
  const lessons = [1, 2, 3].map((n) => lesson(n, `2026-12-24T10:0${n}:00Z`));
  expect(ids([at("old", "2026-12-01T00:00:00Z"), ...lessons, at("new", "2026-12-25T00:00:00Z")])).toEqual(["new", "l1", "l2", "l3", "old"]);
  // Another source touched between them keeps its place; a pinned lesson stays pinned.
  expect(ids([...lessons, at("x", "2026-12-24T10:01:30Z")])).toEqual(["l1", "l2", "x", "l3"]);
  expect(ids([lessons[0]!, lessons[1]!, { ...lessons[2]!, pinned_at: "2026-12-25T00:00:00Z" }])).toEqual(["l3", "l1", "l2"]);
});

test("a course he is reading stands where its open lesson was last touched, not where a finished one was", () => {
  const lesson = (part: number, more: object) => ({ ...item(`l${part}`), course: { id: "c1", title: "Stories", part }, captured_at: `2026-12-01T00:0${part}:00Z`, ...more }) as Item;
  const items = [
    lesson(1, { status: "done", opened_at: "2026-12-02T00:00:00Z" }),
    lesson(2, { status: "reading", opened_at: "2026-12-25T00:00:00Z" }),
    lesson(3, {}),
    { ...item("a"), captured_at: "2026-12-10T00:00:00Z" } as Item,
    { ...item("b"), status: "done", captured_at: "2026-12-11T00:00:00Z" } as Item,
  ];
  expect(linesOf(items, "toread").map(lineKey)).toEqual(["course:c1", "a"]);
  expect(linesOf(items, "done").map(lineKey)).toEqual(["b"]);
});
