import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeNewCard } from "../src/cards.ts";
import { setItemPriority } from "../src/items.ts";
import { paths } from "../src/library.ts";
import { addText } from "../src/ingest/index.ts";
import { dueQueue, recordReview } from "../src/study.ts";
import { reviewOpening, today } from "../src/today.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

test("Home and Review see the newest rating while a different process owns the index write lock", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Map\n\nDraw a route from memory.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What to draw?", answer: "A route.", rubric: [] });
  const now = new Date("2026-12-15T12:00:00");
  expect(today(lib, now).due).toBe(1);
  const writer = new Database(paths.index(lib));
  writer.exec("begin immediate");
  try {
    // The file has arrived but the writer has not updated its view.
    await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now });
    expect(today(lib, now).due).toBe(0);
    expect(dueQueue(lib, now)).toEqual([]);
    expect(reviewOpening(lib, now, { start: true })).toMatchObject({ today: { due: 0 }, queue: [] });
    expect(writer.query("select reps from card_state where id = ?").get(card.meta.id)).toEqual({ reps: 0 });
  } finally {
    writer.exec("rollback");
    writer.close();
  }
  expect(today(lib, now).due).toBe(0);
  const rebuilt = new Database(paths.index(lib), { readonly: true });
  try {
    expect(rebuilt.query("select reps from card_state where id = ?").get(card.meta.id)).toEqual({ reps: 1 });
  } finally {
    rebuilt.close();
  }
}, 20000);

// F-new-temporary-priority
test("a busy index keeps a downloading source’s importance and refuses missing review history", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Numbers\n\nEstimate before calculating.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What first?", answer: "Estimate.", rubric: [] });
  const now = new Date("2026-12-15T12:00:00");
  expect(dueQueue(lib, now)[0]?.priority).toBe("P1");
  const writer = new Database(paths.index(lib));
  try {
    // Keep a connection open. Only the WAL has the new, committed P3.
    writer.exec("pragma wal_checkpoint(truncate)");
    await setItemPriority(lib, item.meta.id, "P3");
    expect(dueQueue(lib, now)[0]?.priority).toBe("P3");
    expect(statSync(paths.index(lib) + "-wal").size).toBeGreaterThan(0);
    renameSync(item.docPath, join(item.dir, ".doc.md.icloud"));
    writer.exec("begin immediate; update items set priority = 'P2'");
    // Add a second exercise while the first source is still on its way.
    const extra = await addText(lib, "# Models\n\nCheck assumptions.");
    writeNewCard(lib, { kind: "card", item: extra.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Check what?", answer: "Assumptions.", rubric: [] });
    const queue = dueQueue(lib, now, { newLimit: false });
    expect(queue).toHaveLength(2);
    expect(queue.find((c) => c.id === card.meta.id)?.priority).toBe("P3");
    writeFileSync(join(paths.reviews(lib), ".2026-12.jsonl.icloud"), "");
    expect(() => today(lib, now)).toThrow(/iCloud.*Finder/);
  } finally {
    if (writer.inTransaction) writer.exec("rollback");
    writer.close();
  }
});

// F-new-temporary-linux, F-new-readonly-sidecars
for (const state of ["an old index", "a checkpoint without sidecars", "a damaged index", "no index", "no folder"]) test(`a read-only index directory still shows current progress with ${state}`, async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Cooking\n\nTaste as you go.");
  await setItemPriority(lib, item.meta.id, "P3");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What should I do?", answer: "Taste.", rubric: [] });
  const now = new Date("2026-12-15T12:00:00");
  expect(today(lib, now).due).toBe(1);
  const file = paths.index(lib);
  const present = !state.startsWith("no ");
  if (state === "a checkpoint without sidecars") {
    const db = new Database(file);
    try { db.exec("pragma wal_checkpoint(truncate)"); }
    finally { db.close(); }
    for (const suffix of ["-wal", "-shm"]) rmSync(file + suffix, { force: true });
  }
  if (!present) rmSync(file);
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now });
  if (state === "a damaged index") writeFileSync(file, "incomplete download"); // F-new-readonly-corrupt
  else if (present) renameSync(item.docPath, join(item.dir, ".doc.md.icloud"));
  if (state === "no folder") rmSync(dirname(file), { recursive: true });
  const folder = state === "no folder" ? lib.root : dirname(file);
  const mode = statSync(folder).mode;
  const original = present && statSync(file).mode;
  try {
    if (original) chmodSync(file, 0o444);
    chmodSync(folder, 0o555);
    expect(today(lib, now).due).toBe(0);
    expect(dueQueue(lib, now)).toEqual([]);
    expect(dueQueue(lib, new Date("2027-01-15T12:00:00"))[0]?.priority).toBe("P3");
    // A privileged test user can still write through chmod.
    if (process.getuid?.() !== 0) expect(existsSync(file)).toBe(present);
  } finally {
    chmodSync(folder, mode);
    if (original) chmodSync(file, original);
  }
});

test("opening review does not read every exercise to prepare background remixes", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Sketching\n\nSketch before outlining.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What comes first?", answer: "Sketch", rubric: [] });
  const probe = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const result = (await studyCommands.session.run(["start"], {})).data;
  `);
  expect(probe.result.id).toBeTruthy();
  expect(probe.reads).not.toContain(card.path);
});

// F-new-review-day-reads
test("opening Review gets Today and the ordered exercises from one check of the current library", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Sketching\n\nSketch before outlining.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What comes first?", answer: "Sketch", rubric: [] });
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now: new Date(Date.now() - 31 * 86400_000) });
  const expected = today(lib); // Warm the on-disk index, leaving the command's in-memory log empty.
  const probe = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const { data: result } = await studyCommands.due.run([], { review: true, start: true, json: true, skill: ["learning"], "with-today": true });
  `);
  // The ring needs the current level. A forecast for every exercise belongs to Home and the end screen.
  const { active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due } = expected;
  expect(probe.result.today).toEqual({
    active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due,
    skills: expected.skills.map(({ skill, solid, peak, level }) => ({ skill, solid, peak, level })),
  });
  expect(probe.result.queue.map((e: { id: string }) => e.id)).toEqual([card.meta.id]);
  expect(probe.reads.filter((f) => f.includes("/reviews/") && f.endsWith(".jsonl"))).toHaveLength(1);
  // The index has its own check of which skills’ notes to keep. Adding progress and
  // filtering the queue must read settings no more often than an ordinary queue.
  const plain = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const { data: result } = await studyCommands.due.run([], { review: true, start: true, json: true });
  `);
  const settings = (reads: string[]) => reads.filter((f) => f.endsWith("/skills.yaml"));
  expect(settings(plain.reads).length).toBeGreaterThan(0);
  expect(settings(probe.reads)).toEqual(settings(plain.reads));
  // Today's count and the first exercise must use the same FSRS weights, too.
  const weights = (checks: string[]) => checks.filter((f) => f.endsWith("/fsrs-params.json"));
  expect(weights(plain.checks).length).toBeGreaterThan(0);
  expect(weights(probe.checks)).toEqual(weights(plain.checks));
});
