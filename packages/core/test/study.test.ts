import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AnswerDrawing } from "../src/answer-drawing.ts";
import { doctor } from "../src/doctor.ts";
import { appendJsonl } from "../src/fsutil.ts";
import { cardStates, findCard, readCardFile, writeCardContent, writeNewCard } from "../src/cards.ts";
import { openIndex, rebuildIndex } from "../src/db.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { setItemStatus } from "../src/items.ts";
import { lineId, readReviews, reviewHistory, reviewTimes } from "../src/reviews.ts";
import { endSession, openSessionId, readSessions, reopenSession, sessionMissed, startSession } from "../src/sessions.ts";
import { paths } from "../src/library.ts";
import { setReviewSettings } from "../src/skills.ts";
import { cardHistory, dueQueue, libraryStats, recordReview, reviewAnswer, reviewDrawing, undoReview } from "../src/study.ts";
import { calibration, exerciseKinds, raterStats } from "../src/stats.ts";
import { tempLibrary } from "./helpers.ts";

async function setup() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Retrieval practice strengthens memory more than restudy." });
  const mk = (q: string, skills: string[], topics: string[]) =>
    writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics, content_type: "fact", question: q, answer: "A", rubric: [] });
  return { lib, item, a: mk("What beats restudy?", ["learning"], ["retrieval"]), b: mk("Habit cue?", ["habits"], ["habits"]) };
}

const drawing: AnswerDrawing = { v: 1, marks: [{ kind: "label", text: "My private axis", at: [60, 42] }] };

describe("review loop", () => {
  test("a drawn answer with text is one review, without invented confidence or a change in scheduling", async () => {
    const { lib, a } = await setup();
    const session = await startSession(lib);
    const now = new Date();
    const answer = "The slope rises.";
    const saved = await recordReview(lib, a.meta.id, { rating: 3, drawing, answer, now, elapsed_ms: 1400 });
    const [r] = readReviews(lib);
    expect(r?.drawing).toEqual(drawing);
    expect(r?.answer).toBe(answer);
    expect(r?.confidence).toBeUndefined();
    expect(r?.ai).toBeUndefined();
    expect(r?.ai_rating).toBeUndefined();
    expect(r?.session).toBe(session.id);
    expect(saved.state_after.reps).toBe(1);
    expect(saved.finishing).toBe(true);
    expect(JSON.stringify(saved)).not.toContain("private axis");
    await undoReview(lib, a.meta.id, saved.ts);
    expect(readReviews(lib)).toHaveLength(0);
    expect(cardStates(lib)(a)).toBe("draft");
  });

  test("a malformed drawing, AI suggestion, stamp or in-head flag cannot save a partial review", async () => {
    const { lib, a } = await setup();
    const ai = { vendor: "mock", model: "example", prompt_version: "grade@1" };
    for (const conflict of [{ ai_rating: 3 }, { ai }, { ai_rating: 3, ai }, { in_head: true }, { drawing: { v: 1 as const, marks: [] } }]) {
      await expect(recordReview(lib, a.meta.id, { rating: 3, confidence: 2, drawing, ...conflict })).rejects.toThrow();
      expect(readReviews(lib)).toHaveLength(0);
      expect(cardStates(lib)(a)).toBe("draft");
    }
  });

  test("confidence can be absent for text, self-comparison, in-head, AI-checked and drawn answers", async () => {
    const { lib, item } = await setup();
    const a = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept",
      question: "Why recall it?", answer: "To practise retrieval.", rubric: ["Practise retrieval"] });
    const explain = exerciseKinds([a.meta]);
    const now = new Date(Date.now() - 60_000);
    const ai = { vendor: "mock", model: "example", prompt_version: "grade@1" };
    for (const extra of [{ answer: "answer" }, {}, { in_head: true }, { answer: "typed", ai_rating: 3, ai }, { drawing }]) {
      await recordReview(lib, a.meta.id, { rating: 3, now, ...extra });
    }
    const reviews = readReviews(lib);
    expect(reviews).toHaveLength(5);
    expect(reviews.every((r) => !("confidence" in r))).toBe(true);
    expect(calibration(reviews, explain).levels.map((v) => v.n)).toEqual([0, 0, 0]);
    expect(raterStats(reviews, explain).ai_agreement.n).toBe(1);
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 3, answer: "typed", ai_rating: 4, ai, now });
    expect(calibration(readReviews(lib), explain).levels.map((v) => v.n)).toEqual([0, 0, 1]);
    await expect(recordReview(lib, a.meta.id, { rating: 3, confidence: 0 })).rejects.toThrow();
    expect(readReviews(lib)).toHaveLength(6);
  });

  // Replay accepts older ratings that lack a usable answer. Neither the comparison nor
  // the weekly report should fail the session or count that line as a written answer.
  for (const days of [1, 35]) test(`an older non-text answer still schedules and never breaks a session (${days} days)`, async () => {
    const { lib, item } = await setup();
    const a = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept",
      question: "What changed?", answer: "The slope rose.", rubric: ["Slope rose"] });
    const now = new Date("2026-11-10T12:00:00Z");
    const before = new Date(+now - days * 864e5);
    const ai = { vendor: "mock", model: "test", prompt_version: "grade@1" };
    await recordReview(lib, a.meta.id, { rating: 3, now: new Date(+before - 2 * 864e5) });
    await recordReview(lib, a.meta.id, { rating: 3, now: new Date(+before - 864e5), answer: "Rose" });
    const previous = readReviews(lib).at(-1)!;
    appendJsonl(paths.reviewLog(lib, before), { ...previous, ts: before.toISOString(), answer: 42,
      question_hash: days === 35 ? previous.question_hash : undefined, rating: 1, ai_rating: 2, ai, confidence: 3, state_before: previous.state_after });
    await startSession(lib, now);
    const last = await recordReview(lib, a.meta.id, { rating: 3, now, answer: "Up" });
    expect(last.state_after.reps).toBe(4);
    const ended = await endSession(lib, now, "check");
    expect(ended.reviews).toBe(1);
    expect(ended.then_now).toBeUndefined();
    expect(ended.calibration).toBeNull();
    const explain = exerciseKinds([a.meta]);
    const log = readReviews(lib);
    expect(calibration(log, explain, now).sure_n).toBe(0);
    expect(raterStats(log.slice(0, 3), explain).explain.typed.reviews).toBe(0);
  });

  test("Then and now skips a drawing on either side and session totals still count each rating", async () => {
    for (const mixed of ["then", "now", "neither"]) {
      const { lib, a } = await setup();
      const now = new Date();
      await recordReview(lib, a.meta.id, { rating: 1, answer: "Before", drawing: mixed === "then" ? drawing : undefined, now: new Date(+now - 35 * 864e5) });
      await startSession(lib, now);
      await recordReview(lib, a.meta.id, { rating: 3, answer: "After", drawing: mixed === "now" ? drawing : undefined, elapsed_ms: 5600, now });
      const end = await endSession(lib, now);
      expect(end.reviews).toBe(1);
      expect(end.kept).toBe(1);
      expect(!!end.then_now).toBe(mixed === "neither");
      expect(JSON.stringify(end)).not.toContain("private axis");
    }
  });

  test("a mixed drawing is not counted as a typed-only or in-head answer in Explain statistics", async () => {
    const { lib, item } = await setup();
    const a = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept",
      question: "What changed?", answer: "The slope rose.", rubric: ["Slope rose"] });
    for (const extra of [{}, {}, { drawing, answer: "See arrow" }, { answer: "After" }, { in_head: true }]) {
      await recordReview(lib, a.meta.id, { rating: 3, ...extra });
    }
    const stats = raterStats(readReviews(lib), exerciseKinds([a.meta]));
    expect(stats.explain.typed.reviews).toBe(1);
    expect(stats.explain.in_head.reviews).toBe(1);
  });

  test("history locates written and drawn answers without sending their contents, and Undo removes just one", async () => {
    const { lib, a, b } = await setup();
    const first = await recordReview(lib, a.meta.id, { rating: 2, answer: "Text" });
    const last = await recordReview(lib, a.meta.id, { rating: 3, drawing, answer: "New slope" });
    const reviews = readReviews(lib);
    const line = lineId(reviews[1]!);
    const text = { ts: first.ts, rating: 2, text: lineId(reviews[0]!) } as const;
    expect(cardHistory(lib, a).reviews).toEqual([text, { ts: last.ts, rating: 3, drawing: line }]);
    expect(JSON.stringify(cardHistory(lib, a))).not.toContain("Text");
    expect(JSON.stringify(cardHistory(lib, a))).not.toContain("private axis");
    const expected = { card: a.meta.id, ts: last.ts, line, rating: 3, drawing, answer: "New slope" } as const;
    expect(reviewDrawing(lib, a.meta.id, last.ts)).toEqual(expected);
    expect(reviewDrawing(lib, a.meta.id, last.ts, line)).toEqual(expected);
    for (const [card, ts, id] of [[b.meta.id, last.ts, line], [a.meta.id.slice(0, 8), last.ts], [a.meta.id, last.ts, "wrong"], [a.meta.id, first.ts]] as const)
      expect(() => reviewDrawing(lib, card, ts, id)).toThrow();
    await undoReview(lib, a.meta.id, last.ts);
    expect(() => reviewDrawing(lib, a.meta.id, last.ts, line)).toThrow();
    expect(cardHistory(lib, a).reviews).toEqual([text]);
  });

  test("old ratings and No idea still show their dates without advertising incomplete answers", async () => {
    const { lib, a } = await setup();
    const { ts } = await recordReview(lib, a.meta.id, { rating: 1 });
    const first = readReviews(lib)[0]!;
    for (const change of [
      { answer: " \n " }, { answer: 7 }, { answer: "Stale draft", in_head: true },
      { answer: "Part of a drawing", drawing: null }, { answer: "Future drawing", drawing: { v: 2 } },
    ]) appendJsonl(paths.reviewLog(lib, new Date(ts)), { ...first, ...change });
    expect(cardHistory(lib, a).reviews).toEqual(Array(6).fill({ ts, rating: 1 }));
    for (const r of readReviews(lib)) expect(() => reviewAnswer(lib, a.meta.id, ts, lineId(r))).toThrow();
  });

  test("history verifies the original and remixed question separately after edits or removal (F-new-review-past-question)", async () => {
    const { lib, item } = await setup();
    const a = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept",
      question: "What strengthens memory?", answer: "Retrieval practice", rubric: ["Retrieval"] });
    const card = a.meta.id;
    const variant = { id: "V1", rev: 1, card, type: "new-case", setting: "a team", question: "What should the team try?",
      answer: a.answer, rubric: a.rubric, maps: [0], status: "ready", created: new Date().toISOString(),
      ai: { vendor: "mock", model: "fixture", prompt_version: "variant@1" } };
    const path = paths.variants(lib, card);
    appendJsonl(path, variant);
    await recordReview(lib, card, { rating: 3, answer: "Retrieval" });
    await recordReview(lib, card, { rating: 3, variant: variant.id, drawing });
    const [text, sketch] = cardHistory(lib, a).reviews;
    const original = () => reviewAnswer(lib, card, text!.ts, text!.text!);
    const remix = () => reviewAnswer(lib, card, sketch!.ts, sketch!.drawing!);
    expect(original().question).toBe(a.question);
    expect(remix().question).toBe(variant.question);
    writeCardContent(a, { question: variant.question });
    expect(original()).not.toHaveProperty("question");
    expect(original().answer).toBe("Retrieval");
    expect(remix().question).toBe(variant.question);
    appendJsonl(path, { ...variant, rev: 2, question: "Which method did they pick?" });
    expect(remix()).not.toHaveProperty("question");
    rmSync(path);
    expect(remix()).not.toHaveProperty("question");
    expect(remix().drawing).toEqual(drawing);
    // A partial ID is fine when typing a command, never when reopening a saved review.
    appendJsonl(path, { ...variant, id: "V10" });
    expect(remix()).not.toHaveProperty("question");
    rmSync(a.path);
    expect(original()).not.toHaveProperty("question");
  });

  test("two devices can save text and a sketch for the same exercise at the same instant", async () => {
    const { lib, a, b } = await setup();
    const { ts } = await recordReview(lib, a.meta.id, { rating: 3, drawing });
    const original = readReviews(lib)[0]!;
    // A synced answer can be for a remix, and have fields this version doesn't know.
    const typed = { future: "ignored", ...original, variant: "v1", drawing: undefined, answer: "  First.\nThen 雨." };
    const file = join(lib.root, "reviews", ts.slice(0, 7) + ".peer.jsonl");
    writeFileSync(file, JSON.stringify(typed) + "\n");
    const dots = cardHistory(lib, a).reviews;
    const line = lineId(typed);
    expect(dots).toHaveLength(2);
    expect(dots.find(d => d.text)?.text).toBe(line);
    expect(reviewAnswer(lib, a.meta.id, ts, line)).toEqual({ card: a.meta.id, ts, rating: 3, line, answer: typed.answer });
    expect(reviewAnswer(lib, a.meta.id, ts, lineId(original))).toEqual({ card: a.meta.id, ts, rating: 3, line: lineId(original), drawing, question: a.question });
    for (const [card, time, id] of [[b.meta.id, ts, line], [a.meta.id.slice(0, 8), ts, line], [a.meta.id, "wrong", line], [a.meta.id, ts, "wrong"]] as const)
      expect(() => reviewAnswer(lib, card, time, id)).toThrow();
    // Undo one at that time without making its old dot point to the survivor.
    appendJsonl(file, { card: a.meta.id, ts, undo: ts, of: line });
    expect(() => reviewAnswer(lib, a.meta.id, ts, line)).toThrow();
    expect(reviewAnswer(lib, a.meta.id, ts, lineId(original)).drawing).toEqual(drawing);
  });

  test("an unknown drawing version cannot hide a rating, masquerade as a drawing or break line-specific Undo", async () => {
    const { lib, a } = await setup();
    const saved = await recordReview(lib, a.meta.id, { rating: 3, drawing });
    const path = join(lib.root, "reviews", readdirSync(join(lib.root, "reviews"))[0]!);
    const original = JSON.parse(readFileSync(path, "utf8"));
    const known = { future: "extended", ...original };
    writeFileSync(path, JSON.stringify(known) + "\n");
    const unknown = { ...original, rating: 2, drawing: { v: 20, private: "unrecognized private scene" } };
    writeFileSync(join(lib.root, "reviews", saved.ts.slice(0, 7) + ".peer.jsonl"), JSON.stringify(unknown) + "\n");
    const dots = cardHistory(lib, a).reviews;
    expect(dots).toHaveLength(2);
    expect(dots.find((r) => r.rating === 2)?.drawing).toBeUndefined();
    expect(dots.find((r) => r.rating === 3)?.drawing).toBe(lineId(known));
    expect(() => reviewDrawing(lib, a.meta.id, saved.ts)).toThrow(/line/);
    expect(() => reviewDrawing(lib, a.meta.id, saved.ts, lineId(unknown))).toThrow();
    expect(reviewDrawing(lib, a.meta.id, saved.ts, lineId(known)).drawing).toEqual(drawing);
    await undoReview(lib, a.meta.id, saved.ts);
    expect(readReviews(lib).map((r) => r.rating)).toEqual([2]);
    expect(() => reviewDrawing(lib, a.meta.id, saved.ts, lineId(known))).toThrow();
    await undoReview(lib, a.meta.id, saved.ts);
    expect(readReviews(lib)).toHaveLength(0);
    const report = await doctor(lib);
    expect(report.issues.some((issue) => /drawing.*rating/i.test(issue.message))).toBe(true);
    expect(JSON.stringify(report)).not.toContain("unrecognized private scene");
  });

  test("reads of the review log within one process see every new review, an undo and a hand edit", async () => {
    // readReviews keeps its last parse while the log files are unchanged (one command reads them several times).
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5);
    expect(readReviews(lib)).toEqual([]);
    const r = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now });
    expect(readReviews(lib).map((x) => x.card)).toEqual([a.meta.id]);
    const mine = readReviews(lib);
    mine.pop();
    expect(readReviews(lib)).toHaveLength(1);
    await recordReview(lib, b.meta.id, { rating: 2, confidence: 2, now });
    expect(readReviews(lib).map((x) => x.card)).toEqual([a.meta.id, b.meta.id]);
    await undoReview(lib, a.meta.id, r.ts);
    expect(readReviews(lib).map((x) => x.card)).toEqual([b.meta.id]);
    // Every month's log: on a month's last day the reviews (stamped tomorrow) and the undo (stamped now) are in two
    // (F947).
    for (const log of readdirSync(paths.reviews(lib)).filter((f) => f.endsWith(".jsonl"))) writeFileSync(join(paths.reviews(lib), log), "");
    expect(readReviews(lib)).toEqual([]);
  });

  test("draft → finishing review → live; log replays into the index; due respects schedule", async () => {
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5); // drafts wait a day (D65)
    expect(dueQueue(lib, now).map((e) => e.id).sort()).toEqual([a.meta.id, b.meta.id].sort());

    const r = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, answer: 'it\'s "retrieval" $(x)', now });
    expect(r.finishing).toBe(true);
    expect(readCardFile(a.path).meta.state).toBe("draft"); // the card file is not rewritten; the log says it is live
    expect(cardStates(lib)(readCardFile(a.path))).toBe("live");
    expect(Date.parse(r.due_next)).toBeGreaterThan(now.getTime());
    expect(readReviews(lib)[0]!.answer).toBe('it\'s "retrieval" $(x)');

    const idx = openIndex(lib);
    const row = idx.cards().find((c) => c.id === a.meta.id)!;
    expect(row.fsrs).toEqual(r.state_after);
    expect(row.state).toBe("live");
    expect(row.retention).toBe(0.92); // learning is P1
    idx.close();

    expect(dueQueue(lib, now).map((e) => e.id)).toEqual([b.meta.id]);
    expect(dueQueue(lib, new Date(Date.parse(r.due_next) + 1000)).map((e) => e.id)).toContain(a.meta.id);
  });

  test("undoing a rating drops only the latest review, and a first review puts the card back to draft", async () => {
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5);
    const first = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now });
    const other = await recordReview(lib, b.meta.id, { rating: 3, confidence: 2, now: new Date(now.getTime() + 1000) });
    await expect(undoReview(lib, a.meta.id, "2000-01-01T00:00:00.000Z")).rejects.toThrow();
    await undoReview(lib, a.meta.id, first.ts);
    expect(readReviews(lib).map((r) => r.ts)).toEqual([other.ts]);
    expect(readCardFile(a.path).meta.state).toBe("draft");
    expect(dueQueue(lib, now).map((e) => e.id)).toContain(a.meta.id);
    const again = await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, now });
    expect(again.finishing).toBe(true);
    expect(again.state_after.reps).toBe(1);
  });

  test("⌘Z takes back a run of ratings newest first: a relearn pass, then its miss, then another card", async () => {
    const { lib, a, b } = await setup();
    const t0 = Date.now() + 864e5;
    const at = (s: number) => new Date(t0 + s * 1000);
    await startSession(lib);
    const rb = await recordReview(lib, b.meta.id, { rating: 3, confidence: 2, now: at(0) });
    const miss = await recordReview(lib, a.meta.id, { rating: 1, confidence: 3, now: at(1) });
    const pass = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: at(2) });
    // Only the card's latest review can go: the miss is not, while the pass stands.
    await expect(undoReview(lib, a.meta.id, miss.ts, at(3))).rejects.toThrow("it was rated again after that");
    await undoReview(lib, a.meta.id, pass.ts, at(3));
    expect(dueQueue(lib, at(3)).find((e) => e.id === a.meta.id)?.relearn).toBe(true); // the pass is owed again
    await undoReview(lib, a.meta.id, miss.ts, at(4));
    await undoReview(lib, b.meta.id, rb.ts, at(5));
    expect(readReviews(lib)).toEqual([]);
    // A rating the log no longer has (taken back, or the log restored from the library's history) says so in words,
    // not as a timestamp and an id: the app shows this after "Couldn't undo" (history recovery pass, F812).
    await expect(undoReview(lib, b.meta.id, rb.ts, at(5))).rejects.toThrow("that rating is no longer in the library");
    expect(dueQueue(lib, at(5)).map((e) => e.id).sort()).toEqual([a.meta.id, b.meta.id].sort());
    const redo = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: at(6) });
    expect(redo).toMatchObject({ finishing: true, state_after: { reps: 1, lapses: 0 } });
  });

  test("two devices: each appends to its own month log, an undo is appended, conflicted copies count once", async () => {
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5);
    const was = process.env.ORE_DEVICE;
    try {
      process.env.ORE_DEVICE = "Tys Mac";
      const onMac = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now });
      process.env.ORE_DEVICE = "iphone";
      const onPhone = await recordReview(lib, b.meta.id, { rating: 3, confidence: 2, now: new Date(now.getTime() + 1000) });
      const month = now.toISOString().slice(0, 7);
      const dir = join(lib.root, "reviews");
      expect(readdirSync(dir).sort()).toEqual([`${month}.iphone.jsonl`, `${month}.tys-mac.jsonl`]);
      const macLog = readFileSync(join(dir, `${month}.tys-mac.jsonl`), "utf8");
      // A synced folder's conflicted copy of a log, and a log from before device files: read, not double counted.
      writeFileSync(join(dir, `${month}.tys-mac 2.jsonl`), macLog);
      writeFileSync(join(dir, `${month}.jsonl`), macLog);
      expect(readReviews(lib).map((r) => r.ts)).toEqual([onMac.ts, onPhone.ts]);

      await undoReview(lib, b.meta.id, onPhone.ts, new Date(now.getTime() + 2000)); // same month as the reviews, even on the last day of one
      expect(readFileSync(join(dir, `${month}.iphone.jsonl`), "utf8").trim().split("\n")).toHaveLength(2); // appended, never rewritten
      expect(readReviews(lib).map((r) => r.card)).toEqual([a.meta.id]);
      const idx = openIndex(lib);
      expect(Object.fromEntries(idx.cards().map((c) => [c.id, c.state]))).toEqual({ [a.meta.id]: "live", [b.meta.id]: "draft" });
      idx.close();
      expect((await doctor(lib)).errors).toBe(0);
    } finally {
      if (was === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = was;
    }
  });

  test("copied ratings and their undo count once, even with a different answer at the same time", async () => {
    const { lib, a } = await setup();
    const now = new Date("2026-11-30T23:59:59Z");
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now, answer: "first" });
    const first = readReviews(lib)[0]!;
    const other = { ...first, answer: "second" };
    const undo = { card: first.card, undo: first.ts, of: lineId(first), ts: "2026-12-01T00:00:01.000Z" };
    const dir = paths.reviews(lib);
    writeFileSync(join(dir, "2026-11.copy.jsonl"), [other, first, other].map((r) => JSON.stringify(r)).join("\n"));
    writeFileSync(join(dir, "2026-12.other.jsonl"), JSON.stringify(undo));
    expect(reviewHistory(lib)).toEqual({
      reviews: [other],
      undone: [{ card: first.card, reviewAt: first.ts, undoneAt: undo.ts }],
    });
    expect([...reviewTimes(lib, first.card)]).toEqual([first.ts]);
  });

  test("ratings of one exercise in the same millisecond all count, on one device or two offline, and a copy still counts once (F560)", async () => {
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5);
    const was = process.env.ORE_DEVICE;
    try {
      const dir = join(lib.root, "reviews");
      const month = now.toISOString().slice(0, 7);
      // One device: rated, taken back and rated again within one millisecond, the new rating stands.
      process.env.ORE_DEVICE = "mac";
      const first = await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, now });
      await undoReview(lib, a.meta.id, first.ts, now);
      const again = await recordReview(lib, a.meta.id, { rating: 3, confidence: 3, now });
      expect(readReviews(lib).map((r) => r.rating)).toEqual([3]);
      // Rated again in that millisecond: both count, and what came back is what the log replays to.
      const third = await recordReview(lib, a.meta.id, { rating: 3, confidence: 3, now });
      expect(readReviews(lib).filter((r) => r.card === a.meta.id)).toHaveLength(2);
      let idx = openIndex(lib);
      expect(idx.cards().find((c) => c.id === a.meta.id)?.fsrs).toEqual(third.state_after);
      idx.close();
      expect(again.ts < third.ts).toBe(true);
      // Two devices offline, each rating b in the same millisecond without the other's log: both count.
      await recordReview(lib, b.meta.id, { rating: 1, confidence: 1, now, answer: "On the Mac" });
      const macLog = join(dir, `${month}.mac.jsonl`);
      const held = readFileSync(macLog, "utf8");
      rmSync(macLog);
      process.env.ORE_DEVICE = "iphone";
      await recordReview(lib, b.meta.id, { rating: 3, confidence: 3, now, answer: "On the phone" });
      writeFileSync(macLog, held);
      expect(readReviews(lib).filter((r) => r.card === b.meta.id).map((r) => r.rating).sort()).toEqual([1, 3]);
      // A synced folder's copy of a log still counts once.
      writeFileSync(join(dir, `${month}.mac 2.jsonl`), held);
      expect(readReviews(lib).filter((r) => r.card === b.meta.id)).toHaveLength(2);
      idx = openIndex(lib);
      expect(idx.cards().find((c) => c.id === b.meta.id)?.fsrs?.reps).toBe(2);
      idx.close();
    } finally {
      if (was === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = was;
    }
  });

  test("a session's misses: each exercise first rated Again in it, once, with its answer; a second try is on its review", async () => {
    const { lib, a, b } = await setup();
    const s = await startSession(lib);
    const miss = await recordReview(lib, a.meta.id, { rating: 1, confidence: 3, answer: "restudy", retried: true });
    expect(readReviews(lib)[0]!.retried).toBe(true);
    await recordReview(lib, b.meta.id, { rating: 3, confidence: 2 });
    expect(readReviews(lib)[1]!.retried).toBeUndefined();
    await Bun.sleep(5);
    // Its relearn pass, passed: it was still a miss today. b, passed first and missed after, was not.
    const pass = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2 });
    await recordReview(lib, b.meta.id, { rating: 1, confidence: 2 });
    expect(sessionMissed(lib, s.id)).toEqual([{ card: a.meta.id, question: "What beats restudy?", answer: "A" }]);
    // A miss taken back is no miss; another session's misses are its own.
    await undoReview(lib, a.meta.id, pass.ts);
    await undoReview(lib, a.meta.id, miss.ts);
    expect(sessionMissed(lib, s.id).map((m) => m.card)).toEqual([]);
    expect(sessionMissed(lib, "another")).toEqual([]);
  });

  test("a missed remix is listed in the words he saw, not the original's; a figure exercise is left out", async () => {
    const { lib, a, b } = await setup();
    const { appendJsonl } = await import("../src/fsutil.ts");
    const stamp = { vendor: "claude", model: "m", prompt_version: "variant@1" };
    appendJsonl(paths.variants(lib, a.meta.id), { id: "V1", card: a.meta.id, rev: 1, type: "new-case", setting: "School", question: "Which practice beats rereading?", answer: "Testing yourself", rubric: [], maps: [], ai: stamp, status: "ready", created: new Date().toISOString() });
    const fig = writeNewCard(lib, { kind: "card", item: b.meta.item, skills: [], topics: [], content_type: "fact", question: "What is hidden?", answer: "The label", rubric: [], figure: { src: "fig.png", box: [0, 0, 0.5, 0.5] } });
    const s = await startSession(lib);
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 2, variant: "V1" });
    await recordReview(lib, fig.meta.id, { rating: 1, confidence: 2 });
    expect(sessionMissed(lib, s.id)).toEqual([{ card: a.meta.id, question: "Which practice beats rereading?", answer: "Testing yourself" }]);
  });

  test("a rating taken back on the end screen reopens its session; the next end's receipt replaces the first", async () => {
    const { lib, a, b } = await setup();
    const s = await startSession(lib);
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2 });
    const second = await recordReview(lib, b.meta.id, { rating: 3, confidence: 2 });
    expect((await endSession(lib, new Date(Date.now() + 1000))).reviews).toBe(2);
    await expect(reopenSession(lib, "nope")).rejects.toThrow(/no session/);
    await undoReview(lib, b.meta.id, second.ts);
    await reopenSession(lib, s.id);
    await Bun.sleep(5); // an undo names its review by time; the next one is never in the same millisecond
    const again = await recordReview(lib, b.meta.id, { rating: 4, confidence: 3 });
    expect(again.session).toBe(s.id);
    await endSession(lib, new Date(Date.now() + 2000));
    const ends = readSessions(lib).filter((r) => r.type === "end" && r.id === s.id);
    expect(ends).toHaveLength(1);
    expect(ends[0]!.reviews).toBe(2);
  });

  test("a miss in an open session queues one relearn pass, accepted twice in one session", async () => {
    const { lib, a } = await setup();
    const s = await startSession(lib);
    const miss = await recordReview(lib, a.meta.id, { rating: 1, confidence: 3 });
    expect(miss.session).toBe(s.id);
    const q = dueQueue(lib);
    expect(q.at(-1)).toMatchObject({ id: a.meta.id, relearn: true });
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2 });
    expect(dueQueue(lib).some((e) => e.id === a.meta.id)).toBe(false);
    expect((await endSession(lib)).reviews).toBe(2);
  });

  test("the end receipt keeps the longest gap he recalled across, in days (D177)", async () => {
    const { lib, a, b } = await setup();
    const t0 = Date.now() + 864e5;
    const day = (d: number) => new Date(t0 + d * 864e5);
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: day(0) });
    await recordReview(lib, b.meta.id, { rating: 3, confidence: 2, now: day(20) });
    await startSession(lib, day(30));
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: day(30) }); // 30 days since he last saw it
    await recordReview(lib, b.meta.id, { rating: 1, confidence: 2, now: day(30) }); // a miss is no recall
    expect((await endSession(lib, day(30))).longest_days).toBe(30);
    // A session of first answers only has no gap to name.
    const { lib: lib2, a: c } = await setup();
    await startSession(lib2, day(0));
    await recordReview(lib2, c.meta.id, { rating: 3, confidence: 2, now: day(0) });
    expect((await endSession(lib2, day(0))).longest_days).toBeUndefined();
  });

  test("a miss keeps its relearn pass when the session ends right after it (the goal closed, or Esc then ⌘R)", async () => {
    const { lib, a, b } = await setup();
    const t0 = Date.now() + 864e5;
    const at = (s: number) => new Date(t0 + s * 1000);
    await startSession(lib, at(0));
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 3, now: at(1) });
    await endSession(lib, at(2));
    expect(dueQueue(lib, at(3)).find((e) => e.id === a.meta.id)?.relearn).toBe(true); // no session open
    await startSession(lib, at(4));
    // The next session owes it, three exercises in: right after the miss it would be a read-back.
    const owed = dueQueue(lib, at(5));
    expect(owed.findIndex((e) => e.id === a.meta.id)).toBe(Math.min(3, owed.length - 1));
    expect(owed.find((e) => e.id === a.meta.id)?.relearn).toBe(true);
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: at(6) });
    expect(dueQueue(lib, at(7)).some((e) => e.id === a.meta.id)).toBe(false); // once only
    // A miss on its relearn pass waits for its FSRS date, and yesterday's miss is not today's to relearn.
    await recordReview(lib, b.meta.id, { rating: 1, confidence: 3, now: at(8) });
    await recordReview(lib, b.meta.id, { rating: 1, confidence: 3, now: at(9) });
    expect(dueQueue(lib, at(10)).some((e) => e.id === b.meta.id)).toBe(false);
    const { lib: lib2, a: c } = await setup();
    await recordReview(lib2, c.meta.id, { rating: 1, confidence: 3, now: at(0) });
    const tomorrow = new Date(t0 + 864e5);
    expect(dueQueue(lib2, tomorrow).find((e) => e.id === c.meta.id)?.relearn ?? false).toBe(false);
  });

  test("a miss just before midnight keeps its relearn pass in a session that runs past it, once", async () => {
    const { lib, a } = await setup();
    const midnight = new Date(Date.now() + 2 * 864e5);
    midnight.setHours(0, 0, 0, 0);
    const at = (min: number) => new Date(midnight.getTime() + min * 60_000);
    await startSession(lib, at(-10));
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 3, now: at(-5) });
    expect(dueQueue(lib, at(5)).find((e) => e.id === a.meta.id)?.relearn).toBe(true);
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 3, now: at(6) }); // missed again on its pass
    expect(dueQueue(lib, at(7)).find((e) => e.id === a.meta.id)?.relearn ?? false).toBe(false);
  });

  test("two windows' sessions overlap: each logs and ends its own, by id", async () => {
    const { lib, a, b } = await setup();
    const main = await startSession(lib);
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, session: main.id });
    const quiz = await startSession(lib); // the quick quiz shows while the main window reviews
    await recordReview(lib, b.meta.id, { rating: 3, confidence: 2, session: quiz.id });
    expect(await endSession(lib, new Date(Date.now() + 1000), false, quiz.id)).toMatchObject({ id: quiz.id, reviews: 1 });
    await Bun.sleep(5);
    const next = await recordReview(lib, b.meta.id, { rating: 1, confidence: 2, session: main.id });
    expect(next.session).toBe(main.id);
    expect(await endSession(lib, new Date(Date.now() + 2000), false, main.id)).toMatchObject({ id: main.id, reviews: 2 });
    await expect(endSession(lib, new Date(), false, "nope")).rejects.toThrow(/no session/);
    // Ending one session by id leaves another one's open file alone.
    const open = await startSession(lib);
    await endSession(lib, new Date(Date.now() + 3000), false, main.id);
    expect(openSessionId(lib)).toBe(open.id);
    // Reopening a session (⌘Z on its end screen) while another window's is open doesn't fail.
    await reopenSession(lib, main.id); // no throw
    expect(openSessionId(lib)).toBe(open.id);
  });

  test("a miss rated after a review dated a year ahead (a wrong clock) is saved with the state the log replays to, and doctor names that review (Codex sweep 4)", async () => {
    const { lib, a } = await setup();
    const now = new Date();
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: new Date(now.getTime() + 365 * 864e5) });
    const miss = await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, now });
    const idx = openIndex(lib);
    const rebuilt = idx.cards().find((c) => c.id === a.meta.id)?.fsrs;
    idx.close();
    expect(rebuilt?.lapses).toBe(miss.state_after.lapses);
    expect(rebuilt?.due).toBe(miss.state_after.due);
    expect(rebuilt?.stability).toBe(miss.state_after.stability);
    // The review from the wrong clock is named, with the way out.
    expect((await doctor(lib)).issues.some((i) => i.message.includes("ahead of today (a clock was wrong)"))).toBe(true);
  });

  test("a review on another device dated later than now (its clock ahead) doesn't block rating the card", async () => {
    const { lib, a } = await setup();
    const now = new Date(Date.now() + 864e5);
    const was = process.env.ORE_DEVICE;
    try {
      process.env.ORE_DEVICE = "iphone";
      const ahead = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: new Date(now.getTime() + 20 * 3600e3) });
      process.env.ORE_DEVICE = "mac";
      const r = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now });
      // Logged when he rated it, never at the other clock's time (which can be tomorrow, for the day's goal).
      expect(r.ts).toBe(now.toISOString());
      expect(r.state_after.reps).toBe(2);
      // ⌘Z right after takes back the rating he just gave, though the phone's is dated later.
      await undoReview(lib, a.meta.id, r.ts, new Date(now.getTime() + 1000));
      expect(readReviews(lib).map((x) => x.ts)).toEqual([ahead.ts]);
      // Read back in time order, the log still replays: the index has the card, from both reviews.
      const again = await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: new Date(now.getTime() + 2000) });
      const idx = openIndex(lib);
      expect(idx.cards().find((c) => c.id === a.meta.id)?.fsrs?.reps).toBe(2);
      idx.close();
      expect(again.ts < ahead.ts).toBe(true);
    } finally {
      if (was === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = was;
    }
  });

  test("unseen drafts from the most recently finished source come first", async () => {
    const { lib, item, a, b } = await setup();
    const { item: other } = await addSnippet(lib, { text: "Other source." });
    const c = writeNewCard(lib, { kind: "card", item: other.meta.id, skills: ["ai"], topics: ["agents"], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    await setReviewSettings(lib, { new_per_day: 2 });
    await setItemStatus(lib, item.meta.id, "done");
    const q = dueQueue(lib, new Date(Date.now() + 864e5)).map((e) => e.id);
    expect(q.sort()).toEqual([a.meta.id, b.meta.id].sort());
    expect(q).not.toContain(c.meta.id);
  });

  test("stats per skill; search covers docs, annotations and cards; direct edits re-sync", async () => {
    const { lib, item, a } = await setup();
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2 });
    await setItemStatus(lib, item.meta.id, "done");
    const st = libraryStats(lib);
    const learning = st.skills.find((s) => s.skill === "learning")!;
    expect(learning).toMatchObject({ cards_live: 1, items_live: 1, reviews: 1, retention: null, retention_n: 0 });
    expect(st.total.reviews).toBe(1);

    const idx = openIndex(lib);
    expect(idx.search("restudy").map((h) => h.kind).sort()).toEqual(["annotation", "card", "item"]);
    // A card made from a highlight names it, so ⌘K can land there; one that wasn't names nothing.
    const ann = idx.search("restudy").find((h) => h.kind === "annotation")!.ref;
    const fromHl = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Zebra quagga?", answer: "A", rubric: [], annotation: ann });
    idx.close();
    const idx1 = openIndex(lib);
    expect(idx1.search("quagga")).toMatchObject([{ kind: "card", ref: fromHl.meta.id, annotation: ann }]);
    expect(idx1.search("Habit cue")[0]!.annotation).toBeUndefined();
    idx1.close();

    writeFileSync(a.path, readFileSync(a.path, "utf8").replace("What beats restudy?", "Which practice beats rereading?"));
    expect(findCard(lib, a.meta.id).question).toBe("Which practice beats rereading?");
    const idx2 = openIndex(lib);
    expect(idx2.search("rereading").some((h) => h.ref === a.meta.id)).toBe(true);
    idx2.close();
  });

  test("search by source: every source that holds the words, each once with its best match, past the first 20 matches (F335)", async () => {
    const lib = await tempLibrary();
    // Each snippet is a source and its highlight: 50 matches from 25 sources.
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) ids.push((await addSnippet(lib, { text: `Durability usually wins, says note ${i}.` })).item.meta.id);
    const idx = openIndex(lib);
    try {
      expect(idx.search("durability usually wins")).toHaveLength(20);
      const hits = idx.search("durability usually wins", 1000, true);
      expect(hits.map((h) => h.item).sort()).toEqual([...ids].sort());
      expect(hits.every((h) => h.snippet.includes("[Durability]"))).toBe(true);
      expect(idx.search("durability usually wins", 3, true).map((h) => h.item)).toEqual(hits.slice(0, 3).map((h) => h.item));
    } finally {
      idx.close();
    }
  });

  // F344 (review of #440): by source only the best 60 library-wide got a snippet, so a
  // filtered list, or one in its own order, showed matches with no line under them.
  test("search by source within the sources a list shows: only those, in its order, the first ones with their line", async () => {
    const lib = await tempLibrary();
    const ids: string[] = [];
    for (let i = 0; i < 70; i++) ids.push((await addSnippet(lib, { text: `Durability usually wins, says note ${i}.` })).item.meta.id);
    const idx = openIndex(lib);
    try {
      const best = idx.search("durability usually wins", Infinity, true).map((h) => h.item!);
      const shown = [...best].reverse(); // the list's own order: the library's worst matches first
      const hits = idx.search("durability usually wins", Infinity, true, shown);
      expect(hits.map((h) => h.item)).toEqual(shown);
      expect(hits.slice(0, 60).every((h) => h.snippet.includes("[Durability]"))).toBe(true);
      const some = [ids[3]!, ids[40]!];
      expect(idx.search("durability usually wins", Infinity, true, some).map((h) => [h.item, h.snippet.includes("[Durability]")])).toEqual(some.map((id) => [id, true]));
    } finally {
      idx.close();
    }
  });

  // Count full scans at the SQLite boundary. The same test must work on a
  // busy machine, where timing a small library cannot detect a quadratic pass.
  function searchDrops(runChanges: () => void) {
    const run = Database.prototype.run;
    const drops: string[] = [];
    Database.prototype.run = function (this: Database, sql: string, ...rest: never[]) {
      if (/^delete from fts where/i.test(sql)) drops.push(sql);
      return (run as (...all: unknown[]) => unknown).call(this, sql, ...rest);
    } as typeof run;
    try {
      runChanges();
      return drops;
    } finally {
      Database.prototype.run = run;
    }
  }

  test("a first build of the index drops no rows; a changed file is still indexed once (F84)", async () => {
    const { lib, a } = await setup();
    const first = searchDrops(() => {
      rebuildIndex(lib);
      openIndex(lib).close();
    });
    expect(first).toHaveLength(0);
    writeFileSync(a.path, readFileSync(a.path, "utf8").replace("What beats restudy?", "Which practice beats rereading?"));
    const second = searchDrops(() => {
      const idx = openIndex(lib);
      try {
        expect(idx.search("rereading").filter((h) => h.ref === a.meta.id)).toHaveLength(1);
        expect(idx.search("restudy").filter((h) => h.ref === a.meta.id)).toHaveLength(0);
      } finally { idx.close(); }
    });
    expect(second.length).toBeGreaterThan(0);
  });

  // F1825
  test("a batch of replaced files refreshes search without a full scan per file", async () => {
    const { lib, item } = await setup();
    const cards = Array.from({ length: 40 }, (_, i) => writeNewCard(lib, {
      kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact",
      question: `Sunrise ${i}?`, answer: "East", rubric: [],
    }));
    const note = join(item.dir, "notes.md");
    writeFileSync(note, "Sunrise");
    openIndex(lib).close();
    rmSync(cards.pop()!.path);
    for (const card of cards) writeFileSync(card.path, readFileSync(card.path, "utf8").replace("Sunrise", "Sunset"));
    writeFileSync(note, "Sunset");
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8") + "\nSunset\n");

    const hits = () => {
      const index = openIndex(lib);
      try {
        const ids = (text: string) => index.search(text, 100).map((r) => r.kind + "/" + r.ref).sort();
        return { old: ids("sunrise"), changed: ids("sunset"), kept: ids("retrieval") };
      } finally { index.close(); }
    };
    const drops = searchDrops(() => {
      const found = hits();
      expect(found.old).toHaveLength(0);
      expect(found.changed).toHaveLength(cards.length + 2);
      expect(found.kept.length).toBeGreaterThan(0);
    });
    const incremental = hits();
    rebuildIndex(lib);
    expect(hits()).toEqual(incremental);
    expect(drops.filter((sql) => !/\browid\b/i.test(sql)).length).toBeLessThanOrEqual(1);
  });

  test("the index replays only changed cards and always matches a full rebuild", async () => {
    const { lib, a, b } = await setup();
    const now = new Date(Date.now() + 864e5);
    const states = () => {
      const idx = openIndex(lib);
      const out = idx.cards().map((c) => ({ id: c.id, retention: c.retention, fsrs: c.fsrs })).sort((x, y) => x.id.localeCompare(y.id));
      idx.close();
      return out;
    };
    const rebuilt = () => {
      rebuildIndex(lib);
      return states();
    };
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now });
    expect(states()).toEqual(rebuilt());
    const second = await recordReview(lib, b.meta.id, { rating: 1, confidence: 1, now: new Date(now.getTime() + 1000) });
    expect(states()).toEqual(rebuilt());
    await undoReview(lib, b.meta.id, second.ts);
    expect(states()).toEqual(rebuilt());
    // A priority change moves retention (D25), so every card under that skill is replayed.
    const before = states().find((c) => c.id === a.meta.id)!;
    writeFileSync(paths.skills(lib), readFileSync(paths.skills(lib), "utf8").replace(/(id: learning[\s\S]*?priority: )P1/, "$1P3"));
    const after = states().find((c) => c.id === a.meta.id)!;
    expect(after.retention).not.toBe(before.retention);
    expect(states()).toEqual(rebuilt());
  });
});

describe("two sessions open at once (D76)", () => {
  test("a crash just after the quick quiz end receipt leaves the next rating in the main session", async () => {
    const { lib, a, b } = await setup();
    const main = await startSession(lib);
    const quiz = await startSession(lib, new Date(), { stack: true });
    await recordReview(lib, a.meta.id, { rating: 3, confidence: 2 });
    // Kill the writer after the durable receipt, before it can update .ore/session or release its lock.
    const code = `
      import { mock } from "bun:test";
      import * as fs from "node:fs";
      const append = fs.appendFileSync;
      mock.module("node:fs", () => ({ ...fs,
        appendFileSync(path, ...args) {
          append(path, ...args);
          if (String(path).startsWith(${JSON.stringify(paths.sessions(lib) + "/")})) process.kill(process.pid, "SIGKILL");
        }
      }));
      const { endSession } = await import(${JSON.stringify(join(import.meta.dir, "../src/sessions.ts"))});
      await endSession(${JSON.stringify(lib)});
    `;
    const child = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, ORE_NO_ENRICH: "1" } });
    expect(child.signalCode).toBe("SIGKILL");
    expect(readSessions(lib).find((r) => r.type === "end")).toMatchObject({ id: quiz.id, reviews: 1 });
    const next = await recordReview(lib, b.meta.id, { rating: 4, confidence: 3 });
    expect(next.session).toBe(main.id);
    expect((await endSession(lib)).reviews).toBe(1);
    expect(openSessionId(lib)).toBeNull();
  });

  test("starting and ending a quick quiz leaves the main session's relearn pass owed past midnight (F597)", async () => {
    const { lib, a } = await setup();
    const main = await startSession(lib, new Date(2026, 5, 1, 23, 58));
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, session: main.id, now: new Date(2026, 5, 1, 23, 59) });
    const now = new Date(2026, 5, 2, 0, 1);
    const owed = () => dueQueue(lib, now).some((e) => e.id === a.meta.id && e.relearn);
    expect(owed()).toBe(true);
    const quick = await startSession(lib, now, { stack: true });
    expect(owed()).toBe(true);
    await endSession(lib, now, false, quick.id);
    expect(owed()).toBe(true);
    expect(openSessionId(lib)).toBe(main.id); // a review given no session goes to the main one again
  });

  test("a quick quiz opened after the main window sat idle over an hour still leaves its relearn pass owed past midnight (F597)", async () => {
    const { lib, a } = await setup();
    const main = await startSession(lib, new Date(2026, 5, 1, 23, 20));
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, session: main.id, now: new Date(2026, 5, 1, 23, 30) });
    const now = new Date(2026, 5, 2, 0, 40);
    const owed = () => dueQueue(lib, now).some((e) => e.id === a.meta.id && e.relearn);
    const quick = await startSession(lib, now, { stack: true });
    await endSession(lib, now, false, quick.id);
    expect(owed()).toBe(true);
    expect(openSessionId(lib)).toBe(main.id);
  });

  test("a session left open when the app quit doesn't carry into the next morning's session or take its reviews (F597)", async () => {
    const { lib, a } = await setup();
    const old = await startSession(lib, new Date(2026, 5, 1, 21, 0));
    await recordReview(lib, a.meta.id, { rating: 1, confidence: 1, session: old.id, now: new Date(2026, 5, 1, 21, 10) });
    // ⌘Q: no end receipt. Next morning:
    const now = new Date(2026, 5, 2, 8, 0);
    const morning = await startSession(lib, now);
    expect(dueQueue(lib, now).some((e) => e.id === a.meta.id && e.relearn)).toBe(false);
    await endSession(lib, now, false, morning.id);
    expect(openSessionId(lib)).toBeNull();
    expect((await recordReview(lib, a.meta.id, { rating: 3, confidence: 2, now: new Date(2026, 5, 2, 8, 5) })).session).toBeNull();
  });
});

describe("the due queue never serves more than two likely misses in a row (D360)", () => {
  test("a backlog of faded exercises with a few fresher ones: a likely recall comes after every two misses, with and without --start, and after misses just made", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice strengthens memory more than restudy." });
    const mk = (n: number) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [`t${n}`], content_type: "fact", question: `Q${n}?`, answer: "A", rubric: [] });
    const t0 = Date.now() + 864e5;
    const day = (d: number) => new Date(t0 + d * 864e5);
    // Five rated Hard once and left for a year have faded; three rated Easy again and again are still likely recalls.
    const faded = await Promise.all([0, 1, 2, 3, 4].map(mk));
    const fresh = await Promise.all([5, 6, 7].map(mk));
    for (const c of faded) await recordReview(lib, c.meta.id, { rating: 2, confidence: 2, now: day(0) });
    let last = "";
    for (const c of fresh) for (const d of [0, 30, 120]) last = (await recordReview(lib, c.meta.id, { rating: 4, confidence: 2, now: day(d) })).due_next;
    // The day after the fresher ones fall due: they are just past their target, the faded ones long past theirs.
    const now = new Date(Date.parse(last) + 864e5);
    const miss = (q: ReturnType<typeof dueQueue>) => q.map((e) => (e.retrievability < 0.5 ? "m" : "w")).join("");
    const plain = dueQueue(lib, now);
    expect(plain.map((e) => e.id).sort()).toEqual([...faded, ...fresh].map((c) => c.meta.id).sort());
    expect(miss(plain)).toBe("mmwmmwmw");
    // --start opens on the likeliest recall (D176), which counts toward the pacing.
    expect(miss(dueQueue(lib, now, { start: true }))).toBe("wmmwmmwm");
    // Two misses just made: the next fetch (the quick quiz, an `/ore` batch) opens on a likely recall.
    const [m0, m1] = plain;
    await recordReview(lib, m0!.id, { rating: 1, confidence: 2, now });
    await recordReview(lib, m1!.id, { rating: 1, confidence: 2, now: new Date(now.getTime() + 1000) });
    const after = dueQueue(lib, new Date(now.getTime() + 2000)).filter((e) => !e.relearn);
    expect(miss(after)).toBe("wmmwmw");
  });
});

// History recovery pass (restore-03): a whole day rolled back from the library's history takes the session's start
// receipt with it, but `.ore/session` (gitignored) still named it, so the next rating went to a session that no
// longer existed and its end failed with "no session".
test("a session whose start a restore took back is not open: the next rating goes to none, and the next start is clean", async () => {
  const lib = await tempLibrary();
  const s = await startSession(lib);
  for (const f of readdirSync(join(lib.root, "sessions"))) rmSync(join(lib.root, "sessions", f)); // the log as it was before
  expect(readSessions(lib).some((r) => r.id === s.id)).toBe(false);
  expect(openSessionId(lib)).toBeNull();
  const t = await startSession(lib, new Date(), { stack: true });
  expect(openSessionId(lib)).toBe(t.id);
  await expect(endSession(lib)).resolves.toMatchObject({ id: t.id });
});
