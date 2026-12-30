import {rmSync as removeScratch} from "node:fs";
// Window A's writeUse.run / writeUse.undo in apps/desktop/src/Forge.tsx:163-179.
// Drive exactly its "tried" arguments through the core handler, no AI or screen.
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addTry, markTried, planTry, triesIn } from "../../packages/core/src/tries.ts";
import { findAnnotation } from "../../packages/core/src/annotations.ts";

process.env.ORE_NO_ENRICH = "1";
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "maple-uses-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
const lib = await initLibrary(root, TYLER_SKILLS);
let seed = 20261230;
const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
const counts = {control: 0, lostReflection: 0, lostPlan: 0, wrongRetry: 0};
for (let i = 0; i < 8; i++) {
  for (const b of ["none", "reflection", "plan", "retry"]) {
    const plan = "Open with a question " + next();
    const {tried: {id}} = await addTry(lib, {skill:"storytelling", plan});
    const use = (input: Parameters<typeof markTried>[2]) => markTried(lib, id, input);
    const read = () => triesIn(findAnnotation(lib, id).item).find(t => t.id === id)!;
    const prev = 1 + next() % 3;
    for (let j = 0; j < prev; j++) await use({again:true, reflection:"Earlier use " + j});
    const mine = "Window A " + next(), theirs = "Window B " + next();
    const a = await use({reflection:mine, ...(next() >>> 31 ? {next:"Lead with data", ifPlan:plan} : {again:true})});
    const savedAt = a.tried.uses!.at(-1)!.ts;
    if (b === "reflection") {
      await new Promise(r => setTimeout(r, 3));
      await use({reflection:theirs, again:true});
      assert.equal(read().uses!.at(-1)!.reflection, theirs);
    }
    if (b === "plan") {
      await planTry(lib, id, {plan:theirs});
      assert.equal(read().note, theirs);
    }
    // A failed second command (the process quit or the lock became unavailable).
    // The step stays on the history after a failed Undo. Retrying starts at command one.
    if (b === "retry") await use({undo:true});
    await use({undo:true});
    await use({undo:true});
    const now = read();
    if (b === "none") {
      assert.deepEqual([now.status, now.note, now.uses!.length], ["open", plan, prev]);
      counts.control++;
    }
    if (b === "reflection" && !now.uses?.some(r => r.reflection === theirs)) counts.lostReflection++;
    if (b === "plan" && now.note !== theirs) counts.lostPlan++;
    if (b === "retry" && (now.status !== "open" || now.uses!.length !== prev)) counts.wrongRetry++;
    if (!i) console.log({b, savedAt, mine, theirs, remaining:now.uses?.map(r=>r.reflection), plan:now.note, status:now.status});
  }
}
console.log({seed:20261230, attemptsPerCase:8, counts});
assert.deepEqual(counts, {control:8, lostReflection:0, lostPlan:0, wrongRetry:0});
