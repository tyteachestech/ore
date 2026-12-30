// ORE_NO_ENRICH=1 bun codex-out/data/oak-damaged.ts
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview, skillReport } from "../../packages/core/src/study.ts";
import { startSession, endSession, readSessions } from "../../packages/core/src/sessions.ts";
import { reviewLogFiles, readReviews, ReviewSchema } from "../../packages/core/src/reviews.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 483262, errors = 0;
for (let i = 0; i < 5; i++) {
  const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-damaged-"));
  try {
    const lib = await initLibrary(root, TYLER_SKILLS);
    const { item } = await addSnippet(lib, { text: "Memory and practice." });
    const make = (q: string, skill: string) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [skill], topics: [], content_type: "fact", question: q, answer: "2", rubric: [] }).meta.id;
    const old = make("How many trials?", "learning"), fresh = make("How many cues?", "habits");
    const n = String((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 100);
    await recordReview(lib, old, { answer: n, rating: 2, now: new Date(2027, 8, 24, 10) });
    const log = reviewLogFiles(lib)[0]!;
    const raw = readFileSync(log, "utf8"), line = JSON.parse(raw);
    // A hand edit in last month's log left a numeric answer without its quotes.
    if (i > 0) {
      line.answer = Number(n);
      assert.equal(ReviewSchema.safeParse(line).success, false);
      writeFileSync(log, JSON.stringify(line) + "\n");
    }
    const at = (m: number) => new Date(2027, 9, 1, 10, m);
    const s = await startSession(lib, at(0));
    await recordReview(lib, fresh, { rating: 3, session: s.id, now: at(1) });
    assert.ok(readReviews(lib).some(r => r.card === fresh && r.rating === 3));
    const failed: string[] = [];
    try { skillReport(lib, "learning", at(2)); } catch (e) { failed.push("skill: " + String(e)); }
    try { await endSession(lib, at(3), "check", s.id); } catch (e) { failed.push("end: " + String(e)); }
    const receipt = readSessions(lib).some(r => r.type === "end" && r.id === s.id);
    console.log({ edited: i > 0, answer: line.answer, failed, receipt });
    if (i === 0) assert.ok(!failed.length && receipt);
    if (failed.length || !receipt) errors++;
  } finally { rmSync(root, { recursive: true, force: true }); }
}
assert.equal(errors, 0, "An old non-text answer cannot block saving an unrelated session end");
