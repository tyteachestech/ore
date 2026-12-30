// bun codex-out/state/ash-review.ts [undo|retry|grade|retire|failed|close|limit]
// Session, history, queue and review logs are real. This adapter supplies the screen
// and narrows the CLI calls to their corresponding core operations. No subprocesses.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeNewCard, findCard, writeCardMeta, cardStates } from "../../packages/core/src/cards";
import { createItem } from "../../packages/core/src/items";
import { defaultSkillsYaml } from "../../packages/core/src/skills";
import { readReviews } from "../../packages/core/src/reviews";
import { startSession, endSession, reopenSession, openSessionIds, readSessions } from "../../packages/core/src/sessions";
import { recordReview, undoReview, gradeReview, dueQueue } from "../../packages/core/src/study";
import { History, type Step } from "../../apps/desktop/src/history";
import type { CardFull, Grade } from "../../apps/desktop/src/ore";

Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null, setItem() {}, removeItem() {} } });
const { ReviewSession } = await import("../../apps/desktop/src/review-session");
const { setPlayer } = await import("../../apps/desktop/src/sfx");
setPlayer(() => {});
const pause = (ms = 0) => new Promise<void>(r => setTimeout(r, ms));
function gate<T = void>() {
  let give!: (v: T) => void;
  const wait = new Promise<T>(r => give = r);
  return { wait, give };
}
let seed = 2791;
const random = (n: number) => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) % n);
const scenarios = ["undo", "retry", "grade", "retire", "failed", "close"];
const only = process.argv[2];
if (only) assert(only === "limit" || scenarios.includes(only));
const ai = { vendor: "claude", model: "m", prompt_version: "grade@5" };

async function trial(mode: string, i: number) {
  const root = mkdtempSync(join(import.meta.dir, "ash-proof-"));
  const lib = { root };
  Object.assign(process.env, { ORE_LIBRARY: root, ORE_NO_ENRICH: "1", ORE_DEVICE: "ash" });
  try {
    for (const dir of ["items", "cards", "reviews", "sessions", "topics", ".ore", ".index"]) mkdirSync(join(root, dir));
    writeFileSync(join(root, "skills.yaml"), defaultSkillsYaml());
    const item = await createItem(lib, { type: "snippet", title: "Recall", body: "Practice by recalling." });
    for (let n = 0; n < (mode === "limit" ? 52 : mode === "retire" ? 1 : 3 + random(3)); n++) {
      writeNewCard(lib, { kind: "prompt", item: item.meta.id, question: "Why recall " + n + "?", answer: "Retrieval strengthens memory.", rubric: ["Retrieval", "Strength"], content_type: "concept", skills: [], topics: [] });
    }
    // Review this source includes today's drafts, as in cmd-study.ts.
    const fresh = () => dueQueue(lib, new Date(), { item: item.meta.id, newLimit: false });
    const today = { goal_minutes: 10, goal_ms: 600000, active_ms: 0, counts: true, met: false, skills: [] };
    const release = gate(), sent = gate(), gradeDone = gate();
    const gradeErrors: string[] = [];
    let delayRedo = false, failNext = false, failUndo = false;
    const undoRequests: string[] = [];
    const shown = (id: string) => {
      const c = findCard(lib, id);
      return { ...c, ...c.meta, state: cardStates(lib)(c) } as unknown as CardFull;
    };
    const run = async (...args: string[]) => {
      const [verb, sub, id] = args;
      const arg = (name: string) => args.find(s => s.startsWith("--" + name + "="))?.slice(name.length + 3);
      if (verb === "session") {
        if (sub === "start") return startSession(lib);
        if (sub === "end") return endSession(lib, new Date(), false, id);
        if (sub === "reopen") {
          if (mode === "close" && i % 2) { sent.give(); await release.wait; }
          return reopenSession(lib, id!);
        }
      }
      if (verb === "today") return today;
      if (verb === "due") return args.includes("--with-today") ? { queue: fresh(), today } : fresh();
      if (verb === "card") {
        if (sub === "show") return shown(id!);
        assert(sub === "retire" || sub === "restore");
        const c = findCard(lib, id!);
        // Same state flag handling as packages/cli/src/cmd-study.ts:190-198.
        const state = sub === "retire" ? "retired" : arg("state");
        assert(state === "live" || state === "draft" || state === "retired");
        writeCardMeta(c, { ...c.meta, state });
        return shown(id!);
      }
      assert.equal(verb, "review");
      if (arg("undo")) {
        if (mode === "close" && !(i % 2)) { sent.give(); await release.wait; }
        undoRequests.push(sub!);
        if (failUndo) {
          failUndo = false;
          await pause(1 + random(4));
          throw Error("transient Undo write error");
        }
        return undoReview(lib, sub!, arg("undo")!);
      }
      if (arg("grade")) {
        try {
          return await gradeReview(lib, sub!, arg("grade")!, Number(arg("ai-rating")), ai);
        } catch (e) {
          gradeErrors.push(String(e));
          throw e;
        } finally {
          gradeDone.give();
        }
      }
      if (failNext) {
        failNext = false;
        throw Error("injected write failure");
      }
      if (delayRedo) {
        sent.give();
        await release.wait;
      }
      await pause(random(4));
      return recordReview(lib, sub!, {
        rating: Number(arg("rating")) as 1|2|3|4, session: arg("session"), answer: arg("answer"),
        elapsed_ms: Number(arg("elapsed-ms")), ai_rating: arg("ai-rating") ? Number(arg("ai-rating")) : undefined,
        ai: arg("ai-by") ? ai : undefined,
      });
    };
    const s = new ReviewSession<string>(false, run as never);
    s.source = item.meta.id;
    let landed = gate(), failure: unknown, historySettled = 0;
    const history = new History((_step, e) => { failure = e; historySettled++; landed.give(); }, () => { historySettled++; landed.give(); });
    const notices: string[] = [];
    const ids = () => s.queue!.map(e => e.id);
    s.screen = {
      notify(message, kind, undo, redo) {
        if (kind === "error") notices.push(message);
        const step: Step = { message, undo: undo!, redo };
        if (undo) history.push(step);
        return Object.assign(() => history.forget(step), {
          undo: () => void history.take(step), hold: (w: Promise<unknown>) => history.hold(step, w),
        });
      },
      shown: () => s.queue?.length ? { id: ids()[0]!, shown: "my attempt", answered: true } : null,
      press() { if (s.busy) s.holdUndo({ key: "z", metaKey: true }); else history.undo(); },
      unrated() {}, onClose() {},
    };
    const move = async (dir: "undo" | "redo") => {
      landed = gate();
      assert(history[dir]());
      await landed.wait;
      if (failure) throw failure;
    };
    const rate = async (rating: number, late?: Promise<Grade>) => {
      await s.rate({ card: shown(ids()[0]!), rating, answer: "my attempt", inHead: false, noteSeen: true, grade: null, late });
    };
    const stop = s.begin();
    for (let k = 0; !s.queue && !s.error && k < 100; k++) await pause(1);
    assert(s.queue, s.error ?? "start failed");
    const first = ids()[0]!;
    const initial = ids().length;
    const pass = 2 + random(3);
    if (i % 3 === 1) {
      failNext = true;
      await rate(pass);
      assert.equal(notices.pop(), "injected write failure");
      assert.equal(readReviews(lib).length, 0);
      assert.equal(ids()[0], first);
      assert.equal(s.done, 0);
    }
    let mismatch: unknown;
    if (mode === "limit") {
      const rated = 50 + i % 2;
      for (let n = 0; n < rated; ++n) await rate(3);
      assert.equal(readReviews(lib).length, rated);
      for (let n = 0; n < 50; ++n) await move("undo");
      const rows = readReviews(lib).length;
      assert.equal(rows, rated - 50);
      assert.equal(history.canUndo, false);
      const offered = s.canUndo;
      if (offered) {
        s.undoLast();
        await pause(5);
        if (readReviews(lib).length === rows && !s.busy && s.canUndo)
          mismatch = {rated, rows, offered, canUndo:history.canUndo, undoRequests:undoRequests.length};
      }
      console.log("Undo limit", {rated, rows, offered});
    } else if (mode === "undo") {
      await rate(pass);
      // A different device or Quick quiz takes another exercise out of the queue.
      const other = ids()[random(ids().length)]!;
      await recordReview(lib, other, { rating: 3, session: "other" });
      s.stillDue(await s.availableExercises(), true, false);
      assert(!ids().includes(other), "outside rating was not reconciled");
      await move("undo");
      const due = fresh();
      if (ids().includes(other) && !due.some(e => e.id === other)) mismatch = {
        initial, shownAfterUndo: ids().length, fresh: due.length, alreadyPassedBackInQueue: true,
      };
    } else if (mode === "retry") {
      await recordReview(lib, first, { rating: 1, session: "other" });
      s.stillDue(await s.availableExercises(), true, false);
      const due = fresh().find(e => e.id === first)!;
      assert(due.relearn);
      const before = s.queue.find(e => e.id === first)!;
      // If the repair moves the retry later, answer the intervening questions.
      for (let n = 0; ids()[0] !== first && n < initial; n++) await rate(pass);
      await rate(1);
      if (ids().includes(first) && !fresh().some(e => e.id === first)) mismatch = {
        beforeSecondMiss: { onScreen: before.relearn, onDisk: due.relearn },
        ratings: readReviews(lib).filter(r => r.card === first).map(r => r.rating),
        thirdTurnQueued: true, freshHasIt: false,
      };
    } else if (mode === "grade") {
      const late = gate<Grade>();
      await rate(pass, late.wait);
      await move("undo");
      assert.equal(readReviews(lib).length, 0);
      delayRedo = true;
      const writing = move("redo");
      await sent.wait;
      late.give({ rating: 2, ai, covered: [true, false] } as Grade);
      // A check lands between sending the Redo and getting the new timestamp.
      await Promise.race([gradeDone.wait, pause(10)]);
      release.give();
      await writing;
      await pause(5);
      const rows = readReviews(lib);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.rating, pass);
      if (rows[0]!.ai_rating !== 2) mismatch = { gradeErrors, expectedGrade: 2, gradeOnDisk: rows[0]!.ai_rating ?? null };
    } else if (mode === "close") {
      await rate(pass);
      await s.finish();
      assert(s.end);
      const sid = s.end.session.id;
      assert.deepEqual(openSessionIds(lib), []);
      const undoing = move("undo");
      await sent.wait;
      // On the end screen both Leave and Esc close Review immediately.
      stop(); s.leave(); s.gone();
      release.give();
      await undoing;
      await pause(5);
      assert.equal(readReviews(lib).length, 0);
      if (openSessionIds(lib).includes(sid)) mismatch = {
        mounted: false, openOnDisk: true, hasEndReceipt: readSessions(lib).some(r => r.id === sid && r.type === "end"),
      };
    } else if (mode === "failed") {
      await rate(pass);
      const second = ids()[0]!;
      await rate(pass);
      failUndo = true;
      history.undo();
      assert(s.busy);
      // The second press is held, as in Review.tsx:804-810.
      s.holdUndo({ key: "z", metaKey: true });
      for (let k = 0; historySettled < 2 && k < 100; k++) await pause(1);
      assert.match(String(failure), /transient Undo write error/);
      const rows = readReviews(lib);
      if (s.reviewed !== rows.length) mismatch = {
        attemptedUndo: undoRequests.map(id => id === second ? "B" : "A"),
        ratedOnDisk: rows.map(r => r.card === second ? "B" : "A"),
        sessionRated: s.reviewed, sessionWaiting: ids().length, freshWaiting: fresh().length,
      };
    } else {
      const original = findCard(lib, first).meta.state;
      await rate(1);
      assert.equal(shown(first).state, "live");
      assert(await s.retire(shown(first), false));
      for (let k = 0; !s.end && k < 100; k++) await pause(1);
      assert(s.end, notices.join(", "));
      await move("undo");
      await move("undo");
      assert.equal(readReviews(lib).length, 0);
      const after = fresh().find(e => e.id === first)!;
      if (after.state !== original) mismatch = {
        original, sessionView: s.queue[0]?.state, file: findCard(lib, first).meta.state, fresh: after.state, reviewsLeft: 0,
      };
    }
    assert.deepEqual(notices, []);
    stop();
    return mismatch;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const failures: string[] = [];
for (const name of only ? [only] : scenarios) {
  const trials = [];
  for (let i = 0; i < 6; i++) trials.push(await trial(name, i));
  const wrong = trials.filter(Boolean);
  console.log(name, wrong.length + "/" + trials.length, wrong[0] ?? "OK");
  if (wrong.length) failures.push(name);
}
assert.deepEqual(failures, [], "session disagrees with the review log or the fresh queue");
