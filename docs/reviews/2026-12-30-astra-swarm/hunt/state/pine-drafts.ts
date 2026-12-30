// bun codex-out/state/pine-drafts.ts [windows|age]
// Separate instances of Ore's actual kept() store use the same storage. The window
// shim hands their 300ms write callbacks to a deterministic clock.
import assert from "node:assert/strict";
const { reviewDrafts } = await import("../../apps/desktop/src/review-drafts");
const { DRAFT_MS } = await import("../../apps/desktop/src/util");
let clock = Date.UTC(2026, 11, 1, 12);
Date.now = () => clock;
const bytes = new Map<string, string>();
const timers = new Map<number, { due: number; send: () => void }>();
const changed: ((event: { key: string }) => void)[] = [];
let next = 1;
const localStorage = {
  getItem: (k: string) => bytes.get(k) ?? null,
  setItem: (k: string, v: string) => bytes.set(k, v),
};
Object.defineProperty(globalThis, "localStorage", { value: localStorage, configurable: true });
Object.assign(globalThis, {
  window: { setTimeout(send: () => void, delay: number) { timers.set(++next, { due: clock + delay, send }); return next; } },
  clearTimeout: (id: number) => timers.delete(id),
  addEventListener: (event: string, fn: typeof changed[number]) => { if (event === "storage") changed.push(fn); },
});
function elapse(ms: number) {
  const until = clock + ms;
  for (const [id, job] of [...timers].sort((a, b) => a[1].due - b[1].due)) {
    if (job.due > until || !timers.delete(id)) continue;
    clock = job.due;
    job.send();
  }
  clock = until;
}
const c = { id: "memory", question: "Why is recalling helpful?" };
const key = "ore.review-drafts";
const original = "A first guess";
const fresh = "A longer, later explanation in my words";
let failed = 0;
if (process.argv[2] !== "age") {
  // Once the two windows have read the same answer, the rating in Review clears
  // its draft. Quick Quiz types before the deletion is flushed, then quits.
  let lost = 0;
  for (const lag of [1, 43, 119, 215, 298]) {
    bytes.clear();
    changed.length = 0;
    const main = reviewDrafts();
    main.keep(c, original);
    elapse(301);
    const quiz = reviewDrafts();
    assert.equal(quiz.open(c)?.text, original);
    main.clear(c.id); // saved(), Review.tsx:647
    elapse(lag);
    quiz.keep(c, fresh);
    assert.equal(quiz.answers(c).active?.text, fresh);
    elapse(300 - lag);
    changed.at(-1)!({ key }); // storage event delivered to the other window
    const after = quiz.answers(c).active?.text;
    elapse(301);
    const reopened = reviewDrafts().open(c)?.text;
    if (reopened !== fresh) lost++;
    console.log({ lag, before: fresh, after, reopened });
  }
  console.log("windows: " + lost + "/5 newer answers lost");
  if (lost) failed++;
}
if (process.argv[2] !== "windows") {
  bytes.clear();
  const first = reviewDrafts();
  first.keep(c, original, 1);
  elapse(2 * DRAFT_MS);
  const second = reviewDrafts();
  assert.equal(second.open(c), undefined);
  assert.equal(second.answers(c).earlier?.text, original);
  second.keep(c, fresh, 3);
  elapse(2 * DRAFT_MS);
  const third = reviewDrafts();
  assert.equal(third.open(c), undefined);
  const candidate = third.answers(c).earlier;
  assert(bytes.get(key)?.includes(fresh), "Latest words are in storage");
  third.keep(c, "Another start");
  elapse(301);
  const latestRetained = !!bytes.get(key)?.includes(fresh);
  console.log("age", { offered: candidate, latest: fresh, latestRetained });
  if (candidate?.text !== fresh && !latestRetained) failed++;
}
if (failed) process.exitCode = 1;
