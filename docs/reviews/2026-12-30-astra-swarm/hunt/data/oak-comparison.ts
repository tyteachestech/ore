// Run as ORE_NO_ENRICH=1 bun codex-out/data/oak-comparison.ts
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview, dueQueue, skillReport } from "../../packages/core/src/study.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";

process.env.ORE_NO_ENRICH = "1";
let seed = 483;
const pick = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
let leaked = 0;
for (let i = 0; i < 8; i++) {
  const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-comparison-"));
  try {
    const lib = await initLibrary(root, TYLER_SKILLS);
    const { item } = await addSnippet(lib, { text: "How retrieval strengthens memory." });
    const make = (question: string) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question, answer: "Retrieval makes recall easier.", rubric: [] }).meta.id;
    const id = make("Why test yourself?"), other = make("What is testing?");
    const t = +new Date(2027, 9, 14, 12, pick(50));
    const at = (m: number) => new Date(t + m * 60000);
    const oldDays = 185 + pick(80);
    await recordReview(lib, id, { rating: 3, answer: "To remember", now: at(-1440 * oldDays) });
    await recordReview(lib, other, { rating: 4, now: at(-1440) });
    const first = await startSession(lib, at(-1));
    await recordReview(lib, id, { rating: 1, answer: "Forgot", now: at(0), session: first.id });
    const split = i % 2 === 1;
    if (split) await endSession(lib, at(1), "check", first.id);
    const next = split ? await startSession(lib, at(2)) : first;
    assert.equal(dueQueue(lib, at(3), { start: split }).find(q => q.id === id)?.relearn, true);
    const retry = 4 + pick(12);
    await recordReview(lib, id, { rating: 3, answer: "I just saw the answer", session: next.id, now: at(retry) });
    const end = await endSession(lib, at(retry + 1), "check", next.id);
    const skill = skillReport(lib, "learning", at(retry + 2))!;
    assert.equal(skill.then_now, undefined);
    assert.equal(end.explained, 0);
    if (!split) assert.equal(end.then_now, undefined);
    if (end.then_now) leaked++;
    console.log({ split, oldDays, retryMinutes: retry, endShows: end.then_now?.now ?? null, skillShows: skill.then_now?.now ?? null });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
assert.equal(leaked, 0, "D483: a relearn pass does not prove six months of recall across sessions");
