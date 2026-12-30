// ORE_NO_ENRICH=1 bun codex-out/data/oak-travel.ts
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
import { readReviews } from "../../packages/core/src/reviews.ts";
process.env.ORE_NO_ENRICH = "1";
process.env.TZ = "America/New_York";
let seed = 478;
const pick = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-travel-"));
try {
  const lib = await initLibrary(root, TYLER_SKILLS);
  const { item } = await addSnippet(lib, { text: "Retrieval strengthens memory." });
  const ids = Array.from({ length: 5 }, (_, i) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why practise " + i + "?", answer: "To recall later.", rubric: [] }).meta.id);
  const at = (h: number, m: number) => new Date(2027, 10, 12, h, m);
  for (const [i, id] of ids.entries()) await recordReview(lib, id, { rating: 2, now: at(-4, i * 8 + pick(8)) });
  const s = await startSession(lib, at(8, 0));
  const due = dueQueue(lib, at(8, 1), { start: true });
  assert.equal(due.length, ids.length);
  for (const [i, x] of due.entries()) await recordReview(lib, x.id, { rating: 3, answer: "I practised retrieving it.", session: s.id, now: at(8, 2 + i * 6 + pick(6)) });
  const end = await endSession(lib, at(8, 35), "check", s.id);
  assert.equal(end.explained, ids.length);
  const after = at(48,0);
  const zones = ["America/New_York", "Europe/London", "America/New_York"];
  const counts = zones.map(zone => {
    process.env.TZ = zone;
    const skill = skillReport(lib, "learning", after)!.shown.explained;
    const home = today(lib, after).skills.find(x => x.skill === "learning")!.shown.explained;
    assert.equal(home, skill);
    return home;
  });
  console.log({ logOffsets: [...new Set(readReviews(lib).map(r => r.tz))], earned: end.explained, zones, counts });
  assert.deepEqual(counts, zones.map(() => end.explained), "D478/D480: travelling must not remove explanations previously earned");
} finally { rmSync(root, { recursive: true, force: true }); }
