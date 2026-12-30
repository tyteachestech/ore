// ORE_NO_ENRICH=1 bun codex-out/data/oak-proof.ts
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview, dueQueue, skillReport } from "../../packages/core/src/study.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { today } from "../../packages/core/src/today.ts";
process.env.ORE_NO_ENRICH = "1";
process.env.TZ = "America/New_York";
let seed = 480;
const pick = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-proof-"));
try {
  const lib = await initLibrary(root, TYLER_SKILLS);
  const { item } = await addSnippet(lib, { text: "Retrieval strengthens memory." });
  const ids = Array.from({ length: 4 }, (_, i) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why practise " + i + "?", answer: "To recall later.", rubric: [] }).meta.id);
  const at = (m: number) => new Date(2027, 10, 12, 0, m);
  const s = await startSession(lib, at(-22));
  for (const [i, id] of ids.entries()) await recordReview(lib, id, { rating: 1, session: s.id, now: at(-19 + i * 2 + pick(2)) });
  const retries = dueQueue(lib, at(-11));
  assert.equal(retries.filter(x => x.relearn).length, ids.length);
  for (const [i, x] of retries.entries()) await recordReview(lib, x.id, { rating: 2, session: s.id, now: at(-10 + i * 2 + pick(2)) });
  await endSession(lib, at(-2), "check", s.id);
  const next = await startSession(lib, at(8));
  const due = dueQueue(lib, at(9), { start: true });
  assert.equal(due.filter(x => !x.relearn).length, ids.length);
  for (const [i, x] of due.entries()) await recordReview(lib, x.id, { rating: 3, session: next.id, now: at(10 + i * 2 + pick(2)) });
  const receipt = await endSession(lib, at(21), "check", next.id);
  const skill = skillReport(lib, "learning", at(23))!.shown.explained;
  const home = today(lib, at(23)).skills.find(x => x.skill === "learning")!.shown.explained;
  console.log({ misses: ids.length, hardRetries: retries.length, dueAfterMidnight: due.length, receipt: receipt.explained, skill, home });
  assert.deepEqual([receipt.explained, skill, home], [0,0,0], "D480: nothing within six hours of a miss proves a delayed explanation");
} finally { rmSync(root, { recursive: true, force: true }); }
