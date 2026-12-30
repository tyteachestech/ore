// ORE_NO_ENRICH=1 bun codex-out/data/oak-date.ts
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { recordReview } from "../../packages/core/src/study.ts";
import { reviewLogFiles, readReviews } from "../../packages/core/src/reviews.ts";
import { today, reviewOpening } from "../../packages/core/src/today.ts";
import { doctor } from "../../packages/core/src/doctor.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 419, blocked = 0;
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "oak-date-"));
try {
  const lib = await initLibrary(root, TYLER_SKILLS);
  const { item } = await addSnippet(lib, { text: "Memory and practice." });
  const make = (q: string, skill: string) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [skill], topics: [], content_type: "fact", question: q, answer: "2", rubric: [] }).meta.id;
  const old = make("How many trials?", "learning"), fresh = make("How many cues?", "habits");
  const at = new Date("2027-01-02T17:00:00Z");
  await recordReview(lib, old, { rating: 3, now: new Date("2026-11-05T17:00:00Z") });
  const log = reviewLogFiles(lib)[0]!;
  const raw = readFileSync(log, "utf8"), line = JSON.parse(raw);
  assert.ok(reviewOpening(lib, at, { start: true, skills: ["habits"] }).queue.some(x => x.id === fresh));
  for (let i = 0; i < 5; i++) {
    const month = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 7 + 13;
    line.ts = "2026-" + month + "-05T17:00:00.000Z";
    assert.ok(!Number.isFinite(Date.parse(line.ts)));
    writeFileSync(log, JSON.stringify(line) + "\n");
    const failures: string[] = [];
    try { today(lib, at); } catch (e) { failures.push("Home: " + String(e)); }
    try { assert.ok(reviewOpening(lib, at, { start: true, skills: ["habits"] }).queue.some(x => x.id === fresh)); }
    catch (e) { failures.push("Review: " + String(e)); }
    const report = await doctor(lib);
    const named = report.issues.some(x => x.path.startsWith("reviews/") && x.message.includes("line 1"));
    console.log({ date: line.ts, read: readReviews(lib).length, failures, named, issues: i ? undefined : report.issues });
    if (failures.length || !named) blocked++;
  }
  writeFileSync(log, raw);
  assert.ok(reviewOpening(lib, at, { start: true, skills: ["habits"] }).queue.some(x => x.id === fresh));
  assert.equal(blocked, 0, "A date typo must leave the rest of Review available and name the damaged line");
} finally { rmSync(root, { recursive: true, force: true }); }
