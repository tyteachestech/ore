import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeNewCard } from "../src/cards.ts";
import { addHighlight } from "../src/annotations.ts";
import { withIndex } from "../src/db.ts";
import { renameItem, setItemPriority } from "../src/items.ts";
import { paths } from "../src/library.ts";
import { setNotes } from "../src/notes.ts";
import { endSession, readSessions, startSession } from "../src/sessions.ts";
import { setSkillLook } from "../src/skills.ts";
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

// F2140
test("ending a rated session keeps its receipt when the fallback index read meets a brief exclusive lock", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Map\n\nDraw a route from memory.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What to draw?", answer: "A route.", rubric: [] });
  const session = await startSession(lib);
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, session: session.id });
  today(lib);
  const writer = new Database(paths.index(lib));
  // Unlike a regular WAL writer, an exclusive lock also blocks attaching
  // the committed rows for the temporary read after the first 200 ms.
  writer.exec("pragma locking_mode = exclusive; begin exclusive");
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), "session", "end", session.id, "--json"], {
    env: { ...process.env, ORE_LIBRARY: lib.root }, stdout: "pipe", stderr: "pipe",
  });
  try {
    await Bun.sleep(600);
  } finally {
    writer.exec("rollback");
    writer.close();
  }
  expect([await child.exited, await new Response(child.stderr).text()]).toEqual([0, ""]);
  expect(await new Response(child.stdout).json()).toMatchObject({ id: session.id, reviews: 1, kept: 1 });
  expect(readSessions(lib).filter(r => r.type === "end" && r.id === session.id)).toHaveLength(1);
});

// F1907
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
    writer.exec("begin immediate; update sources set priority = 'P2'");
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

// F1909, F1910
for (const [state, label] of [
  ["old", "an old index"],
  ["checkpoint", "a checkpoint without sidecars"],
  ["shm", "a checkpoint with only shared memory left"],
  ["damaged", "a damaged index"],
  ["absent", "no index"],
  ["missing-folder", "no folder"],
] as const) test(`a read-only index directory still shows current progress with ${label}`, async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Cooking\n\nTaste as you go.");
  await setItemPriority(lib, item.meta.id, "P3");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What should I do?", answer: "Taste.", rubric: [] });
  const now = new Date("2026-12-15T12:00:00");
  expect(today(lib, now).due).toBe(1);
  const file = paths.index(lib);
  const present = state !== "absent" && state !== "missing-folder";
  if (state === "checkpoint" || state === "shm") {
    const db = new Database(file);
    const shm = file + "-shm";
    let shared: Buffer;
    try {
      db.exec("pragma wal_checkpoint(truncate)");
      shared = readFileSync(shm);
    } finally { db.close(); }
    for (const suffix of ["-wal", "-shm"]) rmSync(file + suffix, { force: true });
    // F2141: the Mac writer can close after checkpointing and leave just this file.
    if (state === "shm") writeFileSync(shm, shared);
  }
  if (!present) rmSync(file);
  const session = await startSession(lib, now);
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now, session: session.id });
  if (state === "damaged") writeFileSync(file, "incomplete download"); // F1911
  else if (present) renameSync(item.docPath, join(item.dir, ".doc.md.icloud"));
  if (state === "missing-folder") rmSync(dirname(file), { recursive: true });
  const folder = state === "missing-folder" ? lib.root : dirname(file);
  const mode = statSync(folder).mode;
  const original = present && statSync(file).mode;
  try {
    if (original) chmodSync(file, 0o444);
    chmodSync(folder, 0o555);
    if (state === "shm" || state === "checkpoint") {
      expect(["-wal", "-shm", "-journal"].filter(s => existsSync(file + s))).toEqual(state === "shm" ? ["-shm"] : []);
    }
    expect(await endSession(lib, now, "check", session.id)).toMatchObject({ id: session.id, kept: 1, reviews: 1 });
    expect(readSessions(lib).filter(r => r.type === "end" && r.id === session.id)).toHaveLength(1);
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

// F1856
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
  const { active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due, returning } = expected;
  expect(probe.result.today).toEqual({
    active_ms, goal_ms, goal_minutes, counts, met, new_per_day, new_waiting, exercises, due, returning,
    skills: expected.skills.map(({ skill, solid, peak, level }) => ({ skill, solid, peak, level })),
  });
  expect(probe.result.queue.map((e: { id: string }) => e.id)).toEqual([card.meta.id]);
  expect(probe.reads.filter((f) => f.includes("/reviews/") && f.endsWith(".jsonl"))).toHaveLength(1);
  // F2075
  const opening = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    active = true;
    const { data: result } = await studyCommands.due.run([], { review: true, start: true, json: true, skill: ["learning"], "with-today": true, "with-first": true });
  `);
  expect(opening.result.first.id).toBe(card.meta.id);
  expect(opening.reads.filter(f => f === card.path)).toHaveLength(1);
  // Adding progress and filtering the queue must read settings no more often than an ordinary queue.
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

// F2074
for (const warmed of [false, true]) test(`a busy note cannot stop Home or Review opening (${warmed ? "indexed" : "new"})`, async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Map\n\nDraw a route from memory.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What to draw?", answer: "A route.", rubric: [] });
  const book = await addText(lib, "# Rivers\n\nA meandering channel.");
  addHighlight(book, { exact: "meandering", intent: "keep", note: "tributary" });
  const note = join(book.dir, "notes.md");
  writeFileSync(note, "watershed");
  if (warmed) {
    expect(withIndex(lib, undefined, i => i.search("watershed"))[0]?.title).toContain("Rivers");
    await renameItem(lib, book.meta.id, "Streams");
  }
  const { result } = readProbe(lib, `
    const note = ${JSON.stringify(note)};
    const seen = [];
    mock.module("node:fs", () => ({ ...fs,
      statSync(p, ...args) {
        if (p === note) throw Object.assign(new Error("note busy"), {code:"EBUSY"});
        if (String(p).includes("/annotations.")) seen.push(p);
        return stat(p, ...args);
      }
    }));
    const { today, reviewOpening } = await import(core + "today.ts");
    const { dueQueue } = await import(core + "study.ts");
    const now = new Date("2026-12-15T12:00:00");
    const attempt = fn => { try { return fn(); } catch(e) { return e.message; } };
    const result = [attempt(() => today(lib, now).due),
      attempt(() => reviewOpening(lib, now, {start: true}).queue[0]?.id),
      attempt(() => dueQueue(lib, now)[0]?.id), seen];
  `);
  expect(result).toEqual([1, card.meta.id, card.meta.id, []]);
  // The next search still needs both the note and the highlight, with the current title.
  withIndex(lib, undefined, i => {
    for (const word of ["watershed", "tributary"]) {
      const hits = i.search(word);
      expect(hits).toHaveLength(1);
      expect(hits[0]?.title).toContain(warmed ? "Streams" : "Rivers");
    }
  });
});

// F2074
test("Review keeps search results current across a skill rename and a book removed in Finder", async () => {
  const lib = await tempLibrary();
  const book = await addText(lib, "# Dunes\n\nSand.");
  const dir = join(dirname(book.dir), "Desert");
  renameSync(book.dir, dir);
  writeFileSync(join(dir, "notes.md"), "windblown");
  await setNotes(lib, { skill: "learning" }, "windblown");
  const hits = () => withIndex(lib, undefined, i => i.search("windblown").map(h => h.title).sort());
  const before = hits();
  expect(before).toHaveLength(2);
  reviewOpening(lib, new Date(), { start: true });
  expect(hits()).toEqual(before);
  await setSkillLook(lib, "learning", { name: "Geography" });
  rmSync(dir, { recursive: true });
  today(lib);
  expect(hits()).toEqual(["Notes: Geography"]);
});

// F2076
test("the opening command omits an exercise replaced after it chose the queue", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# London\n\nA city on the Thames.");
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Where?", answer: "London", rubric: [] });
  const other = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Which river?", answer: "Thames", rubric: [] });
  await recordReview(lib, card.meta.id, { confidence: 2, rating: 3, now: new Date(Date.now() - 30 * 86400_000) });
  expect(today(lib).due).toBe(1);
  const { result } = readProbe(lib, `
    let readsOfExercise = 0;
    mock.module("node:fs", () => ({ ...fs,
      readFileSync(p, ...args) {
        const content = read(p, ...args);
        if (p !== ${JSON.stringify(card.path)}) return content;
        readsOfExercise++;
        return content.replace(${JSON.stringify(card.meta.id)}, ${JSON.stringify(other.meta.id)});
      }
    }));
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const { data } = await studyCommands.due.run([], { json: true, review: true, start: true, "with-today": true, "with-first": true });
    const result = { readsOfExercise, queued: data.queue[0]?.id, received: data.first?.id ?? null };
  `);
  expect(result).toEqual({ readsOfExercise: 1, queued: card.meta.id, received: null });
});
