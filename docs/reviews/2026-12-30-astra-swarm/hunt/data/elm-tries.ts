import {rmSync as removeScratch} from "node:fs";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { createItem } from "../../packages/core/src/items.ts";
import { addHighlight, findAnnotation } from "../../packages/core/src/annotations.ts";
import { markTried, planTry, tryView } from "../../packages/core/src/tries.ts";

process.env.ORE_NO_ENRICH = "1";
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "elm-tries-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
const lib = await initLibrary(root);
let seed = 481;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const results: Record<string, { total: number, failed: number, example?: unknown }> = {};
for (let i = 0; i < 24; ++i) {
  const kind = ["later use", "later plan", "later plan on initially blank try", "no other write"][Math.floor(random()*4)]!;
  const blank = kind === "later plan on initially blank try";
  const item = await createItem(lib, { type: "markdown", title: "Practice " + i, body: "Try retrieval in class " + i });
  const original = "Ask a student first";
  const { id } = addHighlight(item, { exact: item.body.trim(), intent: "apply", note: blank ? undefined : original });
  const read = () => tryView(item, findAnnotation(lib, id).annotation);
  const external = "Demonstrate with two students";
  const local = "Ask one question";
  // ReviewCheckIn.tsx:123 and Forge.tsx:169. YES stores a single use.
  const ts = (await markTried(lib, id, { again: true })).tried.uses!.at(-1)!.ts;
  if (blank) {
    // ReviewCheckIn.tsx:140 and Forge.tsx:142. Add a next plan to that same use.
    await markTried(lib, id, { last: ts, next: local, ifPlan: "" });
  }
  // A second window saves successfully after this window's last step.
  if (kind === "later use") await markTried(lib, id, { next: external, reflection: "The students spoke up", ifPlan: original });
  if (kind.startsWith("later plan")) await planTry(lib, id, { plan: external, ifFields: { plan: blank ? local : original, status: "open" } });
  const before = read();
  try {
    // The first window takes back ONE step. These are the exact core calls behind
    // Forge.amendUse.undo (line 155) and Forge.writeUse.undo (177-178), via cmd-items.ts:597.
    if (blank) await markTried(lib, id, { last: ts, reflection: "", next: "", ifPlan: local });
    else {
      await markTried(lib, id, { undo: true });
      await markTried(lib, id, { undo: true });
    }
  } catch (e) {
    if (!String(e).includes("changed")) throw e;
  }
  const after = read();
  const r = results[kind] ??= { total: 0, failed: 0 };
  r.total++;
  const ok = kind === "no other write"
    ? after.status === "open" && after.note === original && !after.uses?.length
    : after.note === external && (kind !== "later use" || after.uses?.some(u => u.reflection === "The students spoke up"));
  if (!ok) {
    r.failed++;
    r.example ??= { before: [before.note, before.uses], after: [after.note, after.uses] };
  }
}
console.log(JSON.stringify(results, null, 2));
assert.equal(Object.values(results).reduce((sum,r) => sum + r.failed, 0), 0, "Undo must preserve another window's later plan and use");
