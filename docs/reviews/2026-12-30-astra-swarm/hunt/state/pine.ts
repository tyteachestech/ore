// bun codex-out/state/pine.ts [undo|miss|failed-undo|failed-redo|delayed|grade|toast|toast-redo|reopened|mixed]
// The actual ReviewSession, History and library. Hold or fail only the selected bridge call.
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { History } from "../../apps/desktop/src/history";
import { initLibrary } from "../../packages/core/src/init";
import { createItem } from "../../packages/core/src/items";
import { writeCardMeta, writeNewCard } from "../../packages/core/src/cards";
import { dueQueue, gradeReview, recordReview, undoReview } from "../../packages/core/src/study";
import { readReviews } from "../../packages/core/src/reviews";
import { reviewOpening, today } from "../../packages/core/src/today";
import { startSession, endSession, reopenSession } from "../../packages/core/src/sessions";

Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: () => null, setItem() {}, removeItem() {} }, configurable: true,
});
const { ReviewSession } = await import("../../apps/desktop/src/review-session");
(await import("../../apps/desktop/src/sfx")).setPlayer(() => {});
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_DEVICE = "pine";
const modes = ["undo", "miss", "failed-undo", "failed-redo", "delayed", "grade", "toast", "toast-redo", "reopened", "mixed"];
const wait = (ms = 0) => new Promise<void>(r => setTimeout(r, ms));
const runs = 5;
let seed = 42;
const draw = (n: number) => Math.floor((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) * n / 4294967296);

async function trial(mode: string, n: number) {
  const root = mkdtempSync(join(import.meta.dir, "pine-scratch-"));
  process.env.ORE_LIBRARY = root;
  try {
    mkdirSync(join(root, ".git")); // prevent initLibrary from spawning git
    const lib = await initLibrary(root);
    const item = await createItem(lib, { type: "snippet", title: "Memory", body: "Practice from memory." });
    const cards = new Map();
    const count = n === 0 ? 3 : 3 + draw(4);
    for (let i = 0; i < count; i++) {
      const c = writeNewCard(lib, { kind: mode === "grade" ? "prompt" : "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Question " + i, answer: "Practice", rubric: mode === "grade" ? ["Practice"] : [] });
      writeCardMeta(c, { ...c.meta, created: new Date(Date.now() - 2 * 864e5).toISOString() });
      cards.set(c.meta.id, { ...c.meta, question: c.question, answer: c.answer, rubric: c.rubric });
    }
    const label = (id: string) => String.fromCharCode(65 + ids.indexOf(id));
    const ids = reviewOpening(lib, new Date(), { start: true }).queue.map(e => e.id);
    assert.equal(ids.length, cards.size);
    const events: string[] = [];
    let failOnce = mode.startsWith("failed-"), blockRedo = false, calls = 0;
    const redoGate = Promise.withResolvers<void>();
    const late = Promise.withResolvers<any>();
    const ai = { vendor: "claude", model: "test", prompt_version: "grade@1" };
    let landedGrade = false;
    const run = async (...args: string[]) => {
      ++calls;
      try {
        const [command, id, which] = args;
        const arg = (name: string) => args.find(x => x.startsWith("--" + name + "="))?.slice(name.length + 3);
        await wait(draw(4));
        switch (command) {
          case "session":
            if (id === "start") return await startSession(lib);
            if (id === "reopen") return await reopenSession(lib, which!);
            return await endSession(lib, new Date(), "check", which);
          case "due":
            return args.includes("--with-today") ? reviewOpening(lib, new Date(), { start: true }) : dueQueue(lib, new Date(), { newLimit: !args.includes("--all") });
          case "today": return today(lib);
          case "review": {
            if (arg("undo")) {
              if (failOnce) {
                failOnce = false;
                throw new Error("Temporary disk error");
              }
              events.push("undo " + label(id!));
              return await undoReview(lib, id!, arg("undo")!);
            }
            if (arg("grade")) {
              try {
                return await gradeReview(lib, id!, arg("grade")!, Number(arg("ai-rating")), ai as never);
              } catch (e) {
                events.push("late grade: " + (e as Error).message);
                throw e;
              } finally {
                landedGrade = true;
              }
            }
            if (blockRedo) await redoGate.promise;
            events.push("rate " + label(id!) + "=" + arg("rating") + (arg("session") ? "" : " (no session argument)"));
            return await recordReview(lib, id!, {
              rating: Number(arg("rating")) as 1 | 2 | 3 | 4, session: arg("session"), answer: arg("answer"),
              elapsed_ms: Number(arg("elapsed-ms")), ...(arg("ai-rating") && { ai_rating: Number(arg("ai-rating")), ai: ai as never }),
            });
          }
          case "card": return cards.get(which);
          case "tries": return [];
          case "dig": return null;
          default: throw new Error("Unexpected command " + args.join(" "));
        }
      } finally { --calls; }
    };
    const h = new History((step, err, action) => events.push(action + " " + step.message + ": " + (err as Error).message));
    let s = new ReviewSession<string>(false, run as never);
    const press = (redo: boolean) => s.busy ? s.holdUndo({ key: "z", metaKey: true, shiftKey: redo }) : redo ? h.redo() : h.undo();
    s.screen = {
      notify(message, kind, undo, redo) {
        const step = { message, undo: undo!, redo };
        if (undo) h.push(step);
        if (kind === "error") events.push(message);
        return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
      },
      press: k => void press(k === "redo" || (typeof k === "object" && !!k.shiftKey)),
      shown: () => null, unrated() {}, onClose() {},
    };
    const idle = async () => {
      for (let t = 0, free = 0; t < 100; ++t) {
        await wait(1);
        if (s.busy || calls) free = 0;
        else if (++free >= 3) return;
      }
      throw new Error("Session did not settle");
    };
    let stop = s.begin();
    await idle();
    assert.equal(s.queue?.length, ids.length, s.error ?? "Opening failed");
    const head = () => s.queue![0]!.id;
    const rate = (rating = 3) => s.rate({ card: cards.get(head()), rating, answer: mode === "grade" ? "Practice" : "", grade: null, late: mode === "grade" ? late.promise : null, inHead: false, noteSeen: true });
    const other = async (id: string, rating: 1 | 3) => {
      const quiz = await startSession(lib, new Date(), { stack: true });
      await recordReview(lib, id, { rating, session: quiz.id });
      await endSession(lib, new Date(), "check", quiz.id);
      events.push("other window " + label(id) + "=" + rating);
      s.stillDue(await s.availableExercises(), false, false); // Review.tsx quiz-closed
      s.settingsChanged(); // App.tsx also wakes open screens on quiz-closed
      await idle();
    };
    if (mode === "undo") {
      await rate();
      const b = head();
      await other(b, 3);
      assert(!s.queue!.some(e => e.id === b), "Refresh should remove B first");
      s.undoLast();
    } else if (mode === "miss") {
      const a = head();
      await other(a, 1);
      assert.equal(head(), a);
      events.push("retry in memory=" + s.queue![0]!.relearn + ", on disk=" + dueQueue(lib).find(e => e.id === a)?.relearn);
      await rate(1);
    } else if (mode === "delayed") {
      await rate();
      const before = await s.availableExercises(); // freeze the bridge response before it reaches the screen
      press(false);
      await idle();
      assert.equal(head(), ids[0]);
      s.stillDue(before, false, false);
    } else if (mode === "toast") {
      await rate();
      press(false);
      await idle();
      const a = h.redo()!; // redone rating, Mac shows its own Undo for six seconds
      await idle();
      await rate(); // B's rating is quiet, does not dismiss A's toast
      assert(h.take(a));
    } else if (mode === "toast-redo") {
      await rate();
      await rate();
      const b = h.undo()!;
      await idle();
      h.undo();
      await idle();
      assert(h.again(b)); // hover stack and click Redo on B's toast, A still on screen
    } else if (mode === "reopened") {
      await rate();
      await s.finish();
      stop();
      s.leave();
      s.gone();
      h.undo(); // Undo on Home
      await idle();
      const old = s;
      s = new ReviewSession<string>(false, run as never);
      s.screen = old.screen;
      stop = s.begin();
      await idle();
      assert.equal(head(), ids[0]);
      assert(h.redo()); // window's history survives into the next review
      await idle();
      s.settingsChanged(); // stepLanded wakes screens opened since that action
    } else if (mode === "grade") {
      await rate();
      press(false);
      await idle();
      blockRedo = true;
      press(true);
      assert(s.busy);
      late.resolve({ ai, rating: 3, covered: [true], gaps: [], feedback: "Yes." });
      for (let i = 0; i < 40 && !landedGrade; ++i) await wait(1);
      redoGate.resolve();
    } else if (mode === "mixed") {
      for (let i = 0; i < 7; ++i) {
        const action = draw(5);
        if (!s.end && s.queue!.length && (action < 2 || !h.canUndo && !h.canRedo)) await rate(1 + draw(4));
        else if (action === 2 && h.canRedo) press(true);
        else if (h.canUndo) {
          failOnce = draw(3) === 0;
          press(false);
          if (draw(2)) press(!!draw(2));
        }
        await idle();
      }
    } else {
      await rate();
      if (mode === "failed-undo") await rate();
      press(false);
      assert(s.busy);
      press(mode === "failed-redo"); // second key held while first Undo's write is out
    }
    await idle();
    const log = readReviews(lib);
    const memory = s.queue!.map(e => label(e.id)).sort();
    const fresh = dueQueue(lib).map(e => label(e.id)).sort();
    const bad = mode === "grade" ? log.length !== 1 || log[0]?.ai_rating !== 3
      : mode.startsWith("failed-") || mode === "mixed" ? log.length !== s.reviewed || memory.join() !== fresh.join() || (mode === "failed-redo" && log.length > 1)
      : memory.join() !== fresh.join();
    if (!n || !bad) console.log(mode, { events, memory, fresh, reviewed: s.reviewed, log: log.map(r => [label(r.card), r.rating, r.ai_rating]) });
    stop();
    s.gone();
    return bad;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const mode of process.argv[2] ? [process.argv[2]] : modes) {
  assert(modes.includes(mode));
  seed = 42;
  let bad = 0;
  for (let n = 0; n < runs; ++n) if (await trial(mode, n)) ++bad;
  console.log(mode + ": " + bad + "/" + runs + " disagreements");
  if (bad) process.exitCode = 1;
}
