import { expect, test } from "bun:test";
import type { Item, Question, Try } from "../src/ore";
import { askedFirst, leadsOf, parts, questToday, stepOf } from "../src/quests/quest";

const q = (p: Partial<Question> = {}) => ({ id: "q", item: "own", item_title: "Own", typed: true, status: "open", answers: [], matches: [], ...p }) as unknown as Question;
const piece = (item?: string) => ({ ts: item ?? "t", text: "a piece", item }) as Question["answers"][number];
const match = (item: string) => ({ item, title: item });
const items = (...l: Partial<Item>[]) => new Map(l.map((i) => [i.id!, i as Item]));
const none = () => 0;

test("a reading he finished, put away or wrote a piece from is no lead", () => {
  const it = q({ answers: [piece("a")], matches: ["a", "b", "c", "d", "e"].map(match) });
  const lib = items({ id: "b", status: "done" }, { id: "c", status: "reading" }, { id: "d", status: "inbox", archived_at: "2026" }, { id: "e", status: "reading" });
  expect(leadsOf(it, lib, (id) => (id === "e" ? 1 : 0)).map((l) => l.item)).toEqual(["c"]);
});

test("a question asked in a source has that source as its last lead, at the passage", () => {
  expect(leadsOf(q({ typed: false, matches: [match("b")] }), items(), none)).toEqual([{ item: "b", title: "b" }, { item: "own", title: "Own", at: "q" }]);
  expect(leadsOf(q(), items(), none)).toEqual([]);
});

test("each step follows from what is there", () => {
  const lead = [{ item: "b", title: "b" }], done = q({ status: "done", answers: [piece()] });
  const t = (p: Partial<Try>) => ({ id: "q", status: "open", marks: ["question", "apply"], ...p }) as Try;
  expect(stepOf(q(), undefined, lead)).toBe("read");
  expect(stepOf(q(), undefined, [])).toBe("answer");
  expect(stepOf(done, undefined, [])).toBe("plan");
  expect(stepOf(done, t({}), [])).toBe("plan");
  expect(stepOf(done, t({ note: "Count to three" }), [])).toBe("use");
  expect(stepOf(done, t({ note: "x", uses: [{ ts: "1" }] as Try["uses"] }), [])).toBe("done");
});

test("his last words are the answer only once he has said so", () => {
  const answers = [piece("a"), piece()];
  expect(parts(q(), answers)).toEqual({ said: undefined, pieces: answers });
  expect(parts(q({ status: "done" }), answers)).toEqual({ said: answers[1]!, pieces: [answers[0]!] });
});

test("a question he worded comes before a passage only marked as one, and before a lone mark", () => {
  const passage = q({ id: "p", typed: false, exact: "The gap only shows after a delay" }), mark = q({ id: "m", typed: false, exact: "A page", note: "?" });
  const noted = q({ id: "n", typed: false, exact: "A page", note: "Why does it fade" }), typed = q({ id: "t", exact: "How long" }), other = q({ id: "o", typed: false, exact: "对儿童也成立吗？" });
  expect(askedFirst([passage, mark, noted, typed, other]).map((x) => x.id)).toEqual(["n", "t", "o", "p", "m"]);
});

test("today's quest stays through the day it is answered, then gives way", () => {
  const a = q({ id: "a", status: "done" }), b = q({ id: "b" });
  expect(questToday([a, b], { day: "1", id: "a" }, "1", () => b)).toBe(a);
  expect(questToday([a, b], { day: "1", id: "a" }, "2", () => b)).toBe(b);
  expect(questToday([a, b], { day: "1", id: "b" }, "9", () => a)).toBe(b);
  expect(questToday([a], { day: "1", id: "a" }, "2", () => undefined)).toBe(a);
  expect(questToday([], { day: "1", id: "gone" }, "1", () => undefined)).toBeUndefined();
});
