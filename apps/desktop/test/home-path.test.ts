import { expect, test } from "bun:test";
import { asking, notToday, todaysPath } from "../src/home-path";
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
  // The question's own source leads even before he has opened it, ahead of any other he is in or nearly through.
  const own = run({ readTo: (id) => (id === "b" ? 0.8 : 0), questions: [ask("q", { matches: [{ item: "c" }] })] }).path;
  expect([own.read?.item.id, own.ask?.fed]).toEqual(["c", true]);
  // One whose only skill he archived waits off Home (D173).
  const away = source("d", { status: "inbox", skills: ["old"] });
  expect(run({ items: [a, b, away], skills: [...skills, { id: "old", name: "Old", archived: true } as unknown as Skill], questions: [ask("q", { matches: [{ item: "d" }] })] }).path.read?.item.id).toBe("a");
  // Of its own sources, the one he is in goes first.
  expect(run({ items: [c, a, b], questions: [ask("q", { matches: [{ item: "c" }, { item: "b" }] })] }).path.read?.item.id).toBe("b");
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
  // A look at its first page and back is no reading.
  const top = run({ ...at(0), kept });
  expect(run({ ...at(0.505), kept: top.kept }).path.read?.done).toBe(false);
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
  // One left for the Mac's quiz counts from there too: scrolling on in it a little reads nothing.
  expect(run({ ...at(0.6), leftAt: (id) => (id === "b" ? "2026-12-28T15:00:00Z" : "") }).kept.from).toEqual({ b: 0.6 });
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

const yesterday = new Date(now - 86_400_000).toISOString();
test("a source he finished today is today's reading, whichever it is and whenever the path is chosen", () => {
  const items = [a, { ...b, status: "done", finished_at: today } as Item, c], reading = [a];
  expect(run({ items, reading }).path.read).toMatchObject({ item: { id: "b" }, done: true });
  expect(run({ items, reading, kept: { day, read: "a", from: {}, at: yesterday } }).path.read).toMatchObject({ item: { id: "b" }, done: true });
  // One finished before he chose leaves what he chose then.
  expect(run({ items, reading, kept: { day, read: "a", from: {}, at: new Date(now + 1000).toISOString() } }).path.read).toMatchObject({ item: { id: "a" }, done: false });
  // One finished before today leaves the day's reading open.
  expect(run({ items: [a, { ...b, status: "done", finished_at: yesterday } as Item], reading }).path.read).toMatchObject({ item: { id: "a" }, done: false });
});

test("a short source read to its end today closes the step; one that stood at its end this morning does not", () => {
  const { kept } = run({ readTo: () => 0.7 });
  expect(run({ kept, readTo: () => 0.97 }).path.read?.done).toBe(false);
  expect(run({ kept, readTo: () => 0.98 }).path.read?.done).toBe(true);
  const end = run({ readTo: () => 0.99 });
  expect(run({ kept: end.kept, readTo: () => 1 }).path.read?.done).toBe(false);
});

test("reading on another day, heard of late, closes nothing today; what he read today stays read as he goes back up in it", () => {
  const { kept } = run();
  const synced = run({ kept, readTo: () => 1, movedAt: () => new Date(now - 86_400_000).toISOString() });
  expect(synced.path.read?.done).toBe(false);
  expect(synced.kept.from).toEqual({ a: 1, b: 1, c: 1 });
  const end = run({ kept, readTo: () => 0.99, movedAt: () => today });
  expect(end.path.read?.done).toBe(true);
  expect(run({ kept: end.kept, readTo: () => 0.65, movedAt: () => today }).path.read?.done).toBe(true);
  // Also when he left it for the Mac's quiz in between.
  const left = run({ kept: end.kept, readTo: () => 0.99, movedAt: () => today, leftAt: () => new Date(now + 1000).toISOString() });
  expect(run({ kept: left.kept, readTo: () => 0.65, movedAt: () => new Date(now + 2000).toISOString() }).path.read?.done).toBe(true);
});

test("a finish that waits for the Mac closes the iPhone's step that day and is no reading there after, until he reads on in it", () => {
  const { kept } = run({ readTo: () => 0.99 });
  const waits = (at: string, moved = "") => ({ readTo: () => 0.99, leftAt: (id: string) => (id === "a" ? at : ""), movedAt: (id: string) => (id === "a" ? moved : "") });
  expect(run({ kept, ...waits(today) }).path.read).toMatchObject({ item: { id: "a" }, done: true });
  expect(run(waits(yesterday, yesterday)).path.read?.item.id).toBe("b");
  // Also when it was not the one Home had chosen.
  expect(run({ kept: { day, read: "b", from: { a: 0.99, b: 0.99 }, at: yesterday }, ...waits(today) }).path.read).toMatchObject({ item: { id: "a" }, done: true });
  expect(run({ kept: { ...kept, read: "a" }, ...waits(yesterday, yesterday) }).path.read?.item.id).toBe("b");
  expect(run(waits(yesterday, today)).path.read?.item.id).toBe("a");
});

test("what was done before today never opens the day ticked, though it was chosen before the other device said so", () => {
  const kept = { day, read: "a", from: {}, at: today, ask: "q1", plan: "t1" };
  const { path } = run({
    kept, reading: [b], items: [{ ...a, status: "done", finished_at: yesterday } as Item, b],
    questions: [ask("q1", { item: "b", status: "done", answers: [{ ts: yesterday, text: "So" }] }), ask("q2", { item: "b" })],
    tries: [plan("t1", { status: "done", done_at: yesterday }), plan("t2", { item: "b" })],
  });
  expect([path.read?.item.id, path.ask?.q.id, path.plan?.t.id]).toEqual(["b", "q2", "t2"]);
});

test("a plan used today says the plan he used, not the one it left him with", () => {
  const next = plan("t1", { note: "Wait longer", when: "at noon", uses: [{ ts: today, plan: "Wait", when: "at ten" }] });
  expect(run({ kept: { day, plan: "t1" }, tries: [next] }).path.plan).toMatchObject({ t: { id: "t1", note: "Wait", when: "at ten" }, done: true });
});

test("the source he is in the middle of comes before one he has just added and never opened", () => {
  expect(run({ reading: [c, a, b] }).path.read?.item.id).toBe("a");
  expect(run({ reading: [c] }).path.read?.item.id).toBe("c");
});

test("Home opens on what a long case asks, not on its first lines", () => {
  const asks = "Which part of this plan would GitLab's handbook call a mistake, and why?";
  const long = `A support lead plans: "I'll meet Noor every week and let her set the agenda. But when she brings up moving into data work, I'll change the subject." ${asks}`;
  expect(asking(long)).toBe(asks);
  expect(asking(`${long} Answer in two lines.`)).toBe(`${asks} Answer in two lines.`);
  const case_ = long.replace(asks, "");
  expect(asking(`${case_}What does this plan get wrong by the handbook's own rules? Why?`)).toBe("What does this plan get wrong by the handbook's own rules? Why?");
  for (const whole of ["What is spacing? Say why.", `${long} It costs $5.`, long.replace("?", ".")]) expect(asking(whole)).toBe(whole);
});

test("a step set aside gives way to the next one, all day, and the others stay as they were", () => {
  const all = { questions: [ask("q1"), ask("q2", { ts: "2026-12-10T00:00:00Z" })], tries: [plan("t1"), plan("t2")] };
  const first = run(all);
  const kept = notToday(first.kept, first.path.read!.item.id);
  const next = run({ ...all, kept });
  expect(next.path.read?.item.id).toBe("b");
  expect([next.path.ask?.q.id, next.path.plan?.t.id]).toEqual([first.path.ask?.q.id, first.path.plan?.t.id]);
  // Kept through the day's later reads, and read on in meanwhile it still doesn't come back by itself.
  const later = run({ ...all, kept: next.kept, movedAt: (id) => (id === "a" ? today : "") });
  expect(later.path.read?.item.id).toBe("b");
  const q = run({ ...all, kept: notToday(next.kept, next.path.ask!.q.id) }).path;
  expect([q.read?.item.id, q.ask?.q.id]).toEqual(["b", "q2"]);
  expect(run({ ...all, kept: notToday(notToday(next.kept, "q1"), "q2") }).path.ask).toBeUndefined();
});
