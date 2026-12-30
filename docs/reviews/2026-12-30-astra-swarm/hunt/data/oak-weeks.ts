// ORE_NO_ENRICH=1 bun codex-out/data/oak-weeks.ts
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS, setReviewSettings } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { gradeReview, recordReview, dueQueue, undoReview } from "../../packages/core/src/study.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { readReviews } from "../../packages/core/src/reviews.ts";
import { openIndex } from "../../packages/core/src/db.ts";
import { replay } from "../../packages/core/src/scheduler.ts";
import { orderQueue } from "../../packages/core/src/queue.ts";
import { today } from "../../packages/core/src/today.ts";
import { localDay } from "../../packages/core/src/ids.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 365482;
const pick = (n: number) => Math.floor((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32 * n);
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-weeks-"));
try {
  process.env.TZ = "America/New_York";
  const lib = await initLibrary(root, TYLER_SKILLS);
  await setReviewSettings(lib, { new_per_day: 6 });
  const { item } = await addSnippet(lib, { text: "Different ways to practise." });
  const ids = Array.from({ length: 60 }, (_, i) => writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: ["t" + pick(8)], content_type: pick(3) ? "concept" : "fact", question: "Practice " + i + "?", answer: "Retrieve.", rubric: [] }).meta.id);
  const seen = new Set<string>();
  let grades = 0, undos = 0, retries = 0, mixes = 0, openings = 0, written = 0;
  for (let d = 0; d < 28; d++) {
    const at = (m: number) => new Date(2027, 2, 1 + d + (d >= 15 ? 16 : 0), 11, m);
    const start = at(0), gap = d === 15;
    const home = today(lib, start);
    const q = dueQueue(lib, start, { start: true });
    assert.equal(home.due, q.length);
    assert.equal(new Set(q.map(x => x.id)).size, q.length);
    assert.equal(!!home.returning, gap);
    assert.equal(home.away, gap);
    const due = q.filter(x => x.due);
    const fresh = q.length - due.length;
    assert.ok(fresh <= 6);
    if (gap) {
      const best = due.map(x => x.retrievability).sort((a,b) => b-a).slice(0, 8);
      assert.deepEqual(q.slice(0, best.length).map(x => x.retrievability), best);
    } else if (due.length) {
      openings++;
      assert.equal(q[0]!.retrievability, Math.max(...orderQueue(due).slice(0, 10).map(x => x.retrievability)));
      if (fresh && due.length >= 5) mixes++;
      let left = fresh;
      for (let i = 0; i < q.findLastIndex(x => !!x.due); i++) {
        const isNew = i % 5 === 4 && left > 0;
        assert.equal(!q[i]!.due, isNew);
        if (isNew) left--;
      }
    }
    const s = await startSession(lib, start);
    let m = 0;
    const pending = new Set<string>();
    for (const x of q) {
      assert.ok(!x.due || localDay(x.due) <= localDay(start));
      const rating = ([1, 2, 3, 3, 3, 4] as const)[pick(6)]!;
      const saved = await recordReview(lib, x.id, { rating, now: at(++m), session: s.id, answer: "Recall" });
      seen.add(x.id);
      written++;
      const r = readReviews(lib).at(-1)!;
      assert.equal(r.card, x.id);
      assert.equal(r.rating, rating);
      assert.equal(r.state_after.due, saved.due_next);
      if (pick(4) === 0) {
        grades++;
        const ai = rating === 1 ? 4 : 1;
        await gradeReview(lib, x.id, saved.ts, ai, { vendor: "claude", model: "mock", prompt_version: "grade@5" });
        const graded = readReviews(lib).at(-1)!;
        assert.equal(graded.rating, rating);
        assert.equal(graded.ai_rating, ai);
        assert.deepEqual(graded.state_after, r.state_after);
        if (pick(4) === 0) {
          undos++;
          await undoReview(lib, x.id, saved.ts, at(++m));
          assert.equal(readReviews(lib).length, written - 1);
          await recordReview(lib, x.id, { rating, now: at(++m), session: s.id, answer: "Revised" });
        }
      }
      if (rating === 1) pending.add(x.id);
    }
    const again = dueQueue(lib, at(m + 1));
    assert.deepEqual(again.map(x => x.id).sort(), [...pending].sort());
    for (const x of again) {
      assert.equal(x.relearn, true);
      await recordReview(lib, x.id, { rating: pick(4) === 0 ? 1 : 3, session: s.id, now: at(++m) });
      written++; retries++;
    }
    assert.equal(dueQueue(lib, at(m + 1)).length, 0);
    await endSession(lib, at(m + 1), "check", s.id);
    assert.equal(readReviews(lib).length, written);
  }
  assert.equal(seen.size, ids.length);
  const all = readReviews(lib), index = openIndex(lib);
  const rows = index.cards();
  index.close();
  for (const zone of ["America/New_York", "UTC", "Asia/Kathmandu", "Pacific/Kiritimati"]) {
    process.env.TZ = zone;
    for (const row of rows) {
      const log = all.filter(r => r.card === row.id);
      for (let i = log.length - 1; i > 0; i--) {
        const j = pick(i + 1);
        [log[i], log[j]] = [log[j]!, log[i]!];
      }
      assert.deepEqual(replay(log, row.retention), row.fsrs);
    }
  }
  console.log({ days: 28, gapDays: 16, zones: 4, exercises: seen.size, written, retries, openings, mixes, grades, undos });
} finally { rmSync(root, { recursive: true, force: true }); }
