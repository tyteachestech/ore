import { expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addHighlight, anchorAnnotations, readAnnotations, reanchorItem } from "../src/annotations.ts";
import { writeNewCard } from "../src/cards.ts";
import { cutText, restoreCut } from "../src/cut.ts";
import { addSnippet, addText } from "../src/ingest/index.ts";
import { findItem } from "../src/items.ts";
import { paths } from "../src/library.ts";
import { withLock } from "../src/lock.ts";
import { placeRetries, type QueueEntry } from "../src/queue.ts";
import { readReviews, type Review } from "../src/reviews.ts";
import { endSession, sessionAhead, startSession } from "../src/sessions.ts";
import { arrangeSkills } from "../src/skills.ts";
import { dueQueue, recordReview } from "../src/study.ts";
import { firstAnswers } from "../src/then-now.ts";
import { tempLibrary } from "./helpers.ts";

// What the Astra swarm of 2026-12-30 found at the edges of a session: midnight, a restart, a trip, a second device,
// a source or a skills file edited by hand.

async function setup() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Retrieval helps memory." });
  const make = (question: string, kind: "card" | "prompt" = "card") => writeNewCard(lib, { kind, item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question, answer: "Retrieval", rubric: [] }).meta.id;
  return { lib, make };
}
const from = (t: Date) => (minutes: number) => new Date(+t + minutes * 60_000);

test("a second miss just past midnight was the retry: with the session closed, none is owed again", async () => {
  const { lib, make } = await setup();
  const id = make("What helps memory?"), at = from(new Date(2027, 7, 3));
  const s = await startSession(lib, at(-10));
  await recordReview(lib, id, { rating: 1, session: s.id, now: at(-3) });
  expect(dueQueue(lib, at(2))[0]?.relearn).toBe(true);
  await recordReview(lib, id, { rating: 1, session: s.id, now: at(3) });
  await endSession(lib, at(4), "check", s.id);
  expect(dueQueue(lib, at(5))).toEqual([]);
});

test("a miss just past midnight is owed its pass when he had recalled the exercise since the miss before", async () => {
  const { lib, make } = await setup();
  const id = make("What helps memory?"), at = from(new Date(2027, 7, 3));
  await recordReview(lib, id, { rating: 1, now: at(-55) });
  await recordReview(lib, id, { rating: 2, now: at(-50) });
  await recordReview(lib, id, { rating: 1, now: at(16) });
  expect(dueQueue(lib, at(18)).map((q) => [q.id, q.relearn])).toEqual([[id, true]]);
});

test("Then and now takes no retry of a miss from the session before", async () => {
  const { lib, make } = await setup();
  const id = make("Why test yourself?", "prompt"), at = from(new Date(2027, 9, 14, 12));
  await recordReview(lib, id, { rating: 3, answer: "To remember", now: at(-1440 * 200) });
  const first = await startSession(lib, at(-1));
  await recordReview(lib, id, { rating: 1, answer: "Forgot", now: at(0), session: first.id });
  await endSession(lib, at(1), "check", first.id);
  const next = await startSession(lib, at(2));
  await recordReview(lib, id, { rating: 3, answer: "I just saw it", now: at(8), session: next.id });
  expect((await endSession(lib, at(9), "check", next.id)).then_now).toBeUndefined();
});

test("the first answer of a day is by his clock then, wherever he is now, and never one soon after a miss, a Hard between or not", () => {
  const r = (ts: string, rating: number, tz?: number) => ({ card: "a", ts, rating, tz });
  // 10 PM and 9 AM in New York; 11 PM and 8 AM in Auckland: each pair two days, though one day in some other zone.
  for (const [a, b, tz] of [["2026-01-02T03:00:00.000Z", "2026-01-02T14:00:00.000Z", -300], ["2026-01-02T10:00:00.000Z", "2026-01-02T19:00:00.000Z", 780]] as const)
    expect(firstAnswers([r(a, 3, tz), r(b, 3, tz)]).map((x) => x.ts)).toEqual([a, b]);
  // A damaged offset is read on the clock here, not thrown on.
  expect(firstAnswers([r("2026-01-02T12:00:00.000Z", 3, "x" as unknown as number), r("2026-01-04T12:00:00.000Z", 3, 1e300)])).toHaveLength(2);
  // Two answers on one New York day stay one, on a clock where midnight fell between them.
  expect(firstAnswers([r("2026-01-02T23:00:00.000Z", 3, -300), r("2026-01-03T02:00:00.000Z", 3, -300)])).toHaveLength(1);
  const night = [r("2026-01-02T23:50:00.000Z", 1, 0), r("2026-01-02T23:56:00.000Z", 2, 0), r("2026-01-03T00:10:00.000Z", 3, 0), r("2026-01-04T09:00:00.000Z", 3, 0)];
  expect(firstAnswers(night)).toEqual([night[0]!, night[3]!]);
});

test("the days ahead follow the queue once another device's earlier reviews arrive", async () => {
  const { lib, make } = await setup();
  const id = make("What helps memory?"), at = from(new Date(2027, 8, 10, 12));
  const s = await startSession(lib, at(0));
  await recordReview(lib, id, { rating: 3, session: s.id, now: at(1) });
  const alone = sessionAhead(lib, s.id)[0]!.due;
  const [mine] = readReviews(lib) as [Review];
  // The iPhone, offline, had rated it on two earlier days.
  const early = [20, 12].map((d) => ({ ...mine, session: undefined, ts: at(-1440 * d).toISOString(), state_before: { ...mine.state_before, reps: 1 } })); // states another history gave, so replayed
  writeFileSync(join(paths.reviews(lib), "2027-08.iphone.jsonl"), early.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const due = sessionAhead(lib, s.id)[0]!.due;
  expect(Date.parse(due)).toBeGreaterThan(Date.parse(alone));
  expect(dueQueue(lib, new Date(Date.parse(due) - 2 * 864e5))).toEqual([]);
  expect(dueQueue(lib, new Date(Date.parse(due) + 864e5)).map((q) => q.id)).toEqual([id]);
});

test("misses in a row each wait three reviews, the retries before them counted", () => {
  const e = (id: string, relearn = false): QueueEntry => ({ id, kind: "card", state: "live", content_type: "fact", item: "I1", skills: ["ai"], topics: ["t"], priority: "P1", question: "q", due: null, retrievability: 0, relearn });
  const queue = ["x", "y", "z", "w"].map((id) => e(id)), done = [{ card: "a" }, { card: "b" }, { card: "c" }];
  expect(placeRetries(queue, [e("a", true), e("b", true), e("c", true)], done).map((q) => q.id)).toEqual(["x", "a", "b", "c", "y", "z", "w"]);
  expect(placeRetries(queue, [e("b", true), e("c", true)], done).map((q) => q.id)).toEqual(["x", "y", "b", "c", "z", "w"]);
});

test("saving the order of skills refuses a file that lists one twice, and leaves both", async () => {
  const lib = await tempLibrary();
  const file = paths.skills(lib), text = `${readFileSync(file, "utf8").trimEnd()}\n  - id: learning\n    name: Learning\n    priority: P1\n    goal: Another aim\n`;
  writeFileSync(file, text);
  await expect(arrangeSkills(lib, [{ collection: "", skills: ["learning"] }])).rejects.toThrow('lists "learning" twice');
  expect(readFileSync(file, "utf8")).toBe(text);
});

test("a passage highlighted where another one stood before an edit by hand is its own highlight", async () => {
  const lib = await tempLibrary();
  const id = (await addText(lib, "# Notes\n\nSpacing beats cramming.\n\nThe end.\n")).meta.id;
  const old = addHighlight(findItem(lib, id), { exact: "Spacing beats cramming.", intent: "keep", note: "Mine" });
  const doc = findItem(lib, id).docPath;
  writeFileSync(doc, readFileSync(doc, "utf8").replace("Spacing beats cramming.\n\nThe end.", "Drawing beats rereading.\n\nThe end.\n\nSpacing beats cramming."));
  const drawn = addHighlight(findItem(lib, id), { exact: "Drawing beats rereading.", intent: "keep", note: "New" });
  expect(drawn.id).not.toBe(old.id);
  expect(addHighlight(findItem(lib, id), { exact: "Spacing beats cramming.", intent: "keep" }).id).toBe(old.id);
  expect(readAnnotations(findItem(lib, id)).map((a) => a.note).sort()).toEqual(["Mine", "New"]);
});

test("a repair of moved highlights waits for a write under way, and reads the source it leaves", async () => {
  const lib = await tempLibrary();
  const id = (await addText(lib, "# Notes\n\nSpacing beats cramming.\n\nThe end.\n")).meta.id;
  addHighlight(findItem(lib, id), { exact: "Spacing beats cramming.", intent: "keep" });
  const doc = findItem(lib, id).docPath, before = readFileSync(doc, "utf8");
  writeFileSync(doc, before.replace("# Notes", "# My notes"));
  let repair!: Promise<unknown>;
  await withLock(paths.lock(lib), async () => {
    repair = reanchorItem(lib, findItem(lib, id));
    await Bun.sleep(20);
    writeFileSync(doc, before.replace("# Notes", "# My notes on memory"));
  });
  await repair;
  const now = findItem(lib, id);
  expect(now.body).toContain("My notes on memory");
  expect(anchorAnnotations(now).map((a) => a.anchor?.method)).toEqual(["position"]);
});

test("text whose way back can't be written is not cut", async () => {
  const lib = await tempLibrary();
  const id = (await addText(lib, "# Notes\n\nFirst part.\n\nSecond part.\n\nThe end.\n")).meta.id;
  addHighlight(findItem(lib, id), { exact: "Second part.", intent: "keep" });
  mkdirSync(join(lib.root, ".ore", "cuts"), { recursive: true });
  writeFileSync(join(lib.root, ".ore", "cuts", id), "in the way");
  const body = findItem(lib, id).body, at = body.indexOf("Second");
  await expect(cutText(lib, id, at, at + 3)).rejects.toThrow();
  expect(findItem(lib, id).body).toBe(body);
  expect(readAnnotations(findItem(lib, id)).map((a) => a.exact)).toEqual(["Second part."]);
});

test("Undo puts a cut back in its own lesson when another repeats the same words", async () => {
  const lib = await tempLibrary();
  const part = "Read this before you start the lesson today.\n\nWarm up for five minutes with a friend.\n\nThen write down what you remember of it.\n\n";
  const id = (await addText(lib, `# Course\n\n## One\n\n${part}## Two\n\n${part}The end.\n`)).meta.id;
  const body = findItem(lib, id).body, at = body.lastIndexOf("Warm up");
  const cut = await cutText(lib, id, at, at + 3);
  await restoreCut(lib, id, cut.id);
  expect(findItem(lib, id).body).toBe(body);
  await expect(restoreCut(lib, id, cut.id)).rejects.toThrow("already back"); // and never twice
});
