// bun codex-out/state/ash-drafts.ts
// Two views of a shared localStorage. Each has its own production kept() cache.
// Main is left on the exercise while the learner answers it in Quick quiz.
import assert from "node:assert/strict";
import { reviewDrafts, ANSWER_RETENTION_MS } from "../../apps/desktop/src/review-drafts";
import { kept, flushKept } from "../../apps/desktop/src/util";

const disk = new Map<string, string>();
const storageListeners: ((e: { key: string }) => void)[] = [];
let failedWrites = 0;
Object.defineProperty(globalThis, "localStorage", { value: {
  getItem: (key: string) => disk.get(key) ?? null,
  setItem(key: string, contents: string) {
    if (failedWrites > 0) { failedWrites--; throw Error("transient storage failure"); }
    disk.set(key, contents);
  },
} });
Object.assign(globalThis, {
  window: { setTimeout },
  addEventListener(type: string, cb: (e: {key: string}) => void) {
    if (type === "storage") storageListeners.push(cb);
  },
});
const card = { id: "a", question: "Why use retrieval?", variant: undefined };
const words = "Retrieval is practice remembering it without the source.";
let lost = 0;
for (let i = 0; i < 12; ++i) {
  const key = "ash-" + i;
  const view = () => reviewDrafts(kept<never>(key, ANSWER_RETENTION_MS));
  const main = view();
  const storage = storageListeners.at(-1)!;
  const field = main.open(card)?.text ?? "";
  const quiz = view();
  quiz.open(card);
  quiz.keep(card, words);
  failedWrites = i % 2;
  await flushKept();
  storage({ key });
  assert.equal(view().open(card)?.text, words);
  assert.equal(main.answers(card).active?.text, words);
  if (i < 6) {
    // The main field did not change, only the confidence radio. Review.tsx:786-788,964.
    main.keep(card, field, 1 + i % 3);
    await flushKept();
    if (view().open(card)?.text !== words) lost++;
  } else {
    // Existing protection against the main window clearing the quiz's newer draft.
    main.clear(card.id);
    await flushKept();
    assert.equal(view().open(card)?.text, words);
  }
}
console.log("Newer drafts lost after confidence-only change:", lost, "/ 6; lost after rating alone: 0 / 6");
assert.equal(lost, 0, "picking confidence without typing in the main window erased the quiz's saved words");
