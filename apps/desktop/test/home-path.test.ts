import { expect, test } from "bun:test";
import { todaysPath } from "../src/home-path";
import type { Item, Question, Skill, Try } from "../src/ore";

const now = Date.parse("2026-12-29T15:00:00"), day = "2026-12-29", today = new Date(now).toISOString();
const source = (id: string, more = {}) => ({ id, title: id, type: "article", status: "reading", words: 2300, skills: ["s"], captured_at: "2026-12-01T00:00:00Z", ...more }) as unknown as Item;
const ask = (id: string, more = {}) => ({ id, item: "a", ts: "2026-12-01T00:00:00Z", status: "open", answers: [], matches: [], ...more }) as unknown as Question;
const plan = (id: string, more = {}) => ({ id, item: "a", ts: "2026-12-01T00:00:00Z", status: "open", active: true, activeSkill: "s", note: "Wait", exact: "x", ...more }) as unknown as Try;
const skills = [{ id: "s", name: "S" }] as Skill[];
const a = source("a"), b = source("b"), c = source("c", { status: "inbox" });
type In = Parameters<typeof todaysPath>[0];
const run = (more: Partial<In> = {}) => todaysPath({ items: [a, b, c], reading: [a, b], skills, questions: [], tries: [], kept: { day }, readTo: () => 0, movedAt: () => "", ready: true, now, ...more });

test("the reading is the one that may settle today's question, then one nearly read, then what he read last", () => {
  expect(run().path.read?.item.id).toBe("a");
  expect(run({ readTo: (id) => (id === "b" ? 0.8 : 0) }).path.read?.item.id).toBe("b");
  const { path } = run({ readTo: (id) => (id === "a" ? 0.8 : 0), questions: [ask("q", { matches: [{ item: "b" }] })] });
  expect([path.read?.item.id, path.ask?.fed]).toEqual(["b", true]);
  // One he never opened comes in from To read only for the question.
  expect(run({ reading: [] }).path.read).toBeUndefined();
  expect(run({ reading: [], questions: [ask("q", { matches: [{ item: "c" }] })] }).path.read?.item.id).toBe("c");
  // Already credited in the answer, it is no news to it.
  expect(run({ questions: [ask("q", { matches: [{ item: "a" }], answers: [{ item: "a", ts: "2026-12-02T00:00:00Z" }] })] }).path.ask?.fed).toBe(false);
});

test("a step he has done stays closed today and nothing takes its place; tomorrow has a new path", () => {
  const before = { questions: [ask("q1"), ask("q2")], tries: [plan("t1"), plan("t2")] };
  const { kept, path } = run(before);
  expect([path.read?.done, path.ask?.done, path.plan?.done]).toEqual([false, false, false]);
  const q = path.ask!.q.id, t = path.plan!.t.id;
  const after = {
    items: [{ ...a, status: "done" } as Item, b, c], reading: [b],
    questions: before.questions.map((x) => (x.id === q ? { ...x, answers: [{ ts: today, text: "So" }] } : x)),
    tries: before.tries.map((x) => (x.id === t ? { ...x, uses: [{ ts: today }] } : x)),
  };
  const done = run({ ...after, kept }).path;
  expect([done.read, done.ask, done.plan].map((s) => s?.done)).toEqual([true, true, true]);
  expect([done.read?.item.id, done.ask?.q.id, done.plan?.t.id]).toEqual(["a", q, t]);
  const next = run({ ...after, kept: { day } }).path;
  expect([next.read?.item.id, next.ask?.q.id !== q, next.plan?.t.id !== t]).toEqual(["b", true, true]);
});

test("ten minutes on in a long source closes it, wherever he began", () => {
  const book = source("a", { words: 230_000 });
  const at = (x: number) => ({ items: [book], reading: [book], readTo: () => x });
  const { kept } = run(at(0.5));
  expect(run({ ...at(0.505), kept }).path.read?.done).toBe(false);
  expect(run({ ...at(0.511), kept }).path.read?.done).toBe(true);
});

test("what he reads on in instead becomes the day's reading; one he read before, or one he only opened, does not", () => {
  const { kept } = run();
  const moved = (at: number) => ({ kept, movedAt: (id: string) => (id === "b" ? new Date(at).toISOString() : "") });
  expect(run(moved(now - 60_000)).path.read?.item.id).toBe("a");
  const next = run(moved(now + 60_000));
  expect(next.path.read?.item.id).toBe("b");
  expect(run({ ...moved(now + 60_000), kept: next.kept, now: now + 120_000 }).path.read?.item.id).toBe("b");
  // The reading he has finished stays closed whatever he opens next.
  expect(run({ ...moved(now + 60_000), items: [{ ...a, status: "done" } as Item, b, c], reading: [b] }).path.read).toMatchObject({ item: { id: "a" }, done: true });
});

test("what he read today in another source counts from where he began the day, and one he read to its end closes the step", () => {
  const long = source("b", { words: 23_000 });
  const at = (x: number, more = {}) => ({ items: [a, { ...long, ...more } as Item], reading: [a, long], readTo: (id: string) => (id === "b" ? x : 0) });
  const { kept } = run(at(0.1));
  expect(kept).toMatchObject({ read: "a", from: { b: 0.1 } });
  const later = { kept, movedAt: (id: string) => (id === "b" ? new Date(now + 60_000).toISOString() : "") };
  expect(run({ ...at(0.12), ...later }).path.read).toMatchObject({ item: { id: "b" }, done: false });
  expect(run({ ...at(0.4), ...later }).path.read).toMatchObject({ item: { id: "b" }, done: true });
  expect(run({ ...at(0.12, { status: "done" }), ...later, reading: [a] }).path.read).toMatchObject({ item: { id: "b" }, done: true });
});

test("a step whose source, question or plan is gone gets another; before they are read, only what was chosen shows", () => {
  const kept = { day, read: "a", ask: "gone", plan: "gone" };
  const lists = { questions: [ask("q")], tries: [plan("t")] };
  const { path } = run({ ...lists, kept, items: [{ ...a, archived_at: today } as Item, b], reading: [b] });
  expect([path.read?.item.id, path.ask?.q.id, path.plan?.t.id]).toEqual(["b", "q", "t"]);
  const early = run({ kept, ready: false }).path;
  expect([early.read?.item.id, early.ask, early.plan]).toEqual(["a", undefined, undefined]);
});
