// ORE_NO_ENRICH=1 bun codex-out/data/oak-ahead.ts
import { mkdtempSync, rmSync, renameSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview, dueQueue } from "../../packages/core/src/study.ts";
import { startSession, endSession, sessionAhead } from "../../packages/core/src/sessions.ts";
import { reviewLogFiles, readReviews } from "../../packages/core/src/reviews.ts";
import { openIndex } from "../../packages/core/src/db.ts";
import { replay } from "../../packages/core/src/scheduler.ts";
import { localDay } from "../../packages/core/src/ids.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 467;
const pick = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-ahead-"));
try {
  const lib = await initLibrary(root, TYLER_SKILLS);
  const { item } = await addSnippet(lib, { text: "Retrieval helps memory." });
  const ids = Array.from({ length: 8 }, (_, i) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Practice " + i + "?", answer: "Retrieve.", rubric: [] }).meta.id);
  const at = (d: number, m: number) => new Date(2027, 8, 17 + d, 13, m);
  process.env.ORE_DEVICE = "oak-phone";
  const gap = 2 + pick(6);
  for (const [i, id] of ids.entries()) await recordReview(lib, id, { rating: pick(3) ? 3 : 4, now: at(-gap, i) });
  // Hide this device's single month log until both devices have reviewed the same exercises offline.
  const logs = reviewLogFiles(lib);
  assert.equal(logs.length, 1);
  const log = logs[0]!, offline = join(root, "phone-offline.jsonl");
  renameSync(log, offline);
  process.env.ORE_DEVICE = "oak-mac";
  const s = await startSession(lib, at(0, 0));
  for (const [i, id] of ids.entries()) await recordReview(lib, id, { rating: pick(4) ? 3 : 4, now: at(0, i + 1), session: s.id });
  const upcoming = () => dueQueue(lib, at(0, 11), { early: true, skills: ["learning"] }).map(q => q.due);
  const before = upcoming();
  assert.deepEqual(sessionAhead(lib, s.id).map(x => x.due), before);
  // The phone's older ratings arrive before the end screen is built.
  renameSync(offline, log);
  await endSession(lib, at(0, 10), "check", s.id);
  const ahead = sessionAhead(lib, s.id).map(x => x.due);
  const after = upcoming();
  const all = readReviews(lib);
  assert.equal(all.length, ids.length * 2);
  const index = openIndex(lib);
  try {
    for (const row of index.cards()) assert.deepEqual(replay(all.filter(r => r.card === row.id).reverse(), row.retention), row.fsrs);
  } finally { index.close(); }
  assert.equal(after.length, ids.length);
  const byDay = (xs: Array<string | null>) => xs.map(x => localDay(x!));
  console.log({ gap, before: byDay(before), endScreen: byDay(ahead), mergedQueue: byDay(after) });
  assert.deepEqual(byDay(ahead), byDay(after), "D467: the end should show the queue's actual calendar dates after both logs arrive");
} finally { rmSync(root, { recursive: true, force: true }); }
