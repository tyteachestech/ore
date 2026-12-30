// ORE_NO_ENRICH=1 bun codex-out/data/oak-midnight.ts
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview, dueQueue } from "../../packages/core/src/study.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { today, reviewOpening } from "../../packages/core/src/today.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 2100, extra = 0;
const pick = (n: number) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n;
for (let i = 0; i < 8; i++) {
  const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-midnight-"));
  try {
    const lib = await initLibrary(root, TYLER_SKILLS);
    const { item } = await addSnippet(lib, { text: "Retrieval helps memory." });
    const id = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What helps memory?", answer: "Retrieval", rubric: [] }).meta.id;
    const crosses = i % 2 === 0;
    const t = +new Date(2027, 7, 3 + i, crosses ? 0 : 12);
    const at = (m: number) => new Date(t + m * 60000);
    const miss = -2 - pick(6), retry = 1 + pick(6);
    const s = await startSession(lib, at(-10));
    assert.equal(dueQueue(lib, at(-9))[0]?.id, id);
    await recordReview(lib, id, { rating: 1, session: s.id, now: at(miss) });
    assert.equal(dueQueue(lib, at(retry))[0]?.relearn, true);
    const repeated = await recordReview(lib, id, { rating: 1, session: s.id, now: at(retry) });
    assert.equal(dueQueue(lib, at(retry + 1)).length, 0);
    const end = await endSession(lib, at(retry + 2), "check", s.id);
    assert.equal(end.caught_up, true);
    const after = at(retry + 3);
    assert.ok(Date.parse(repeated.due_next) > +after);
    const home = today(lib, after), next = reviewOpening(lib, after, { start: true });
    assert.equal(home.due, next.queue.length);
    if (!crosses) assert.equal(home.due, 0);
    if (next.queue[0]?.relearn) extra++;
    console.log({ crosses, miss, retry, receiptCaughtUp: end.caught_up, homeDue: home.due, extraRetry: !!next.queue[0]?.relearn, fsrsDue: repeated.due_next });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
assert.equal(extra, 0, "D21: ending the session must not turn a missed retry into a new miss");
