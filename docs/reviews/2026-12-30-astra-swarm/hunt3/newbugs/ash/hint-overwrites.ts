// Run with bun codex-out/newbugs/ash/hint-overwrites.ts from the repo root.
// Main Review and Quick Quiz have separate in-memory copies of one localStorage key.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
const disk = new Map<string, string>();
const globals = { addEventListener() {}, setTimeout, localStorage: {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => disk.set(k, v),
} };
Object.assign(globalThis, { ...globals, window: globals, document: globals });
const { kept, flushKept, DRAFT_MS } = await import("../../../apps/desktop/src/util");
const { reviewDrafts } = await import("../../../apps/desktop/src/review-drafts");
const base = (path: string) => execFileSync("git", ["show", "4e4f32f9b:apps/desktop/src/" + path], {encoding:"utf8"});
assert.match(base("Review.tsx"), /onClick=\{\(\) => setCued\(cued \+ 1\)\}/);
// The storage implementation through kept() is identical in both revisions.
const storeSource = (src: string) => src.slice(src.indexOf("export function kept<"),src.indexOf("export function keptScrolls"));
assert.equal(storeSource(base("util.ts")), storeSource(await Bun.file("apps/desktop/src/util.ts").text()));
const oldSource = base("review-drafts.ts").replace(/^import .*$/gm, "").replace(/^export /gm, "");
const old = new Function("kept", "DRAFT_MS", new Bun.Transpiler({ loader: "ts" }).transformSync(oldSource) + "\nreturn reviewDrafts;")(kept, DRAFT_MS);
const card = { id: "a", question: "Why does spacing work?" };
const words = "Retrieval requires effort after enough time has passed.";
const actual = Date.now;
let now = actual();
Date.now = () => now;
const failures = [];
try {
  for (const delta of [1, 43, 119, 215, 298]) {
    for (const [label, open] of [["4e4f32f9b", old], ["HEAD", reviewDrafts]] as const) {
      const key = label + delta;
      const quiz = open(kept(key)), main = open(kept(key));
      main.open(card);
      quiz.open(card);
      quiz.keep(card, words);
      now += delta; // second action before the 300ms flush
      main.hint?.(card, "retrieval", 1); // base only sets the component's cue level
      await flushKept(false);
      const result = open(kept(key)).open(card, "retrieval");
      console.log(label, delta, JSON.stringify(result));
      if (result?.text !== words) failures.push([label,delta]);
    }
  }
} finally { Date.now = actual; }
assert.deepEqual(failures, [], "Hint in Review erased an answer from Quick Quiz");
