import {rmSync as removeScratch} from "node:fs";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { createItem } from "../../packages/core/src/items.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { readReviews } from "../../packages/core/src/reviews.ts";
import { recordReview, undoReview } from "../../packages/core/src/study.ts";
import { History, Stale } from "../../apps/desktop/src/history.ts";

process.env.ORE_NO_ENRICH = "1";
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "elm-history-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
const lib = await initLibrary(root);
const item = await createItem(lib, { type: "markdown", title: "Anatomy", body: "The heart has four chambers." });
let seed = 82;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const bad = { duplicated: 0, wrongNewest: 0, resurrected: 0 }, total = { duplicated: 0, wrongNewest: 0, resurrected: 0 };
const tick = () => new Promise<void>(r => setTimeout(r, 0));
for (let i = 0; i < 24; ++i) {
  const kind = (["duplicated", "wrongNewest", "resurrected"] as const)[Math.floor(random()*3)]!;
  total[kind]++;
  const toast = random() >= .5;
  if (kind === "duplicated") {
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Chambers? " + i, answer: "Four", rubric: [] }).meta.id;
    const first = await recordReview(lib, card, { rating: 3, answer: "Four", now: new Date("2026-12-28T14:00:00Z") });
    await recordReview(lib, card, { rating: 2, answer: "Other window", now: new Date("2026-12-29T16:00:00Z") });
    // Closed Review's callbacks from review-session.ts:759-763, after a newer rating.
    const done = Promise.withResolvers<void>();
    let stale = false;
    const h = new History((_,e) => { stale = e instanceof Stale; }, () => done.resolve());
    const step = { message: "Rating",
      undo: () => undoReview(lib, card, first.ts, new Date("2026-12-30T14:00:00Z")).catch(e => {
        if (/rated again after that/.test(e.message)) throw new Stale(e.message);
        throw e;
      }),
      redo: () => recordReview(lib, card, { rating: 3, answer: "Four", now: new Date("2026-12-30T14:00:01Z") })
    };
    h.push(step);
    h.undo();
    if (toast) h.again(step); else h.redo();
    // In current History, Redo runs to completion after Undo failed. Bound the wait if fixed.
    await Promise.race([done.promise, new Promise(r => setTimeout(r, 150))]);
    assert.ok(stale, "the newer rating prevented Undo");
    const answers = readReviews(lib).filter(r => r.card === card).map(r => r.answer);
    if (answers.length !== 2) {
      if (!bad.duplicated++) console.log("Undo refused but Redo logged an extra answer", answers);
    }
  } else {
    const h = new History();
    const delay = Promise.withResolvers<void>();
    const ok = async () => {};
    const step = { message: "Archived A", undo: kind === "wrongNewest" ? () => delay.promise : ok, redo: () => delay.promise };
    h.push(step);
    if (toast) h.take(step); else h.undo();
    if (kind === "resurrected") {
      await tick();
      if (toast) h.again(step); else h.redo();
    }
    h.push({ message: "Pinned B", undo: ok, redo: ok });
    delay.reject(new Error("Unable to write A"));
    await tick();
    if (h.undoName !== "Pinned B" || h.canRedo) {
      if (!bad[kind]++) console.log(kind, { nextUndo: h.undoName, nextRedo: h.redoName });
    }
  }
}
console.log({total, bad});
assert.deepEqual(bad, { duplicated: 0, wrongNewest: 0, resurrected: 0 });
