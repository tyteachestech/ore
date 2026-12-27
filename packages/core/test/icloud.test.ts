import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { listCards, writeNewCard } from "../src/cards.ts";
import { sourceCatalog } from "../src/catalog.ts";
import { withIndex } from "../src/db.ts";
import { doctor } from "../src/doctor.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { findItem, findItemDir, setItemPriority, updateItemMeta } from "../src/items.ts";
import { addHighlight, annotationsPath, readAnnotations, reviseAnnotation } from "../src/annotations.ts";
import { deviceLog } from "../src/fsutil.ts";
import { paths } from "../src/library.ts";
import { getNotes, setNotes } from "../src/notes.ts";
import { readReviews, reviewLogFiles } from "../src/reviews.ts";
import { endSession, readSessions, startSession } from "../src/sessions.ts";
import { acceptSuggestedSkill, fileItemSkills, loadSkills, removeSkill, restoreSkill, undoSuggestedSkill } from "../src/skills.ts";
import { cardHistory, dueQueue, recordReview } from "../src/study.ts";
import { reviewOpening, today } from "../src/today.ts";
import { ensureTopic, readTopic } from "../src/topics.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

// The library as iCloud leaves it (icloud-grid.test.ts names what each test here covers): a file evicted to a
// ".<name>.icloud" placeholder, a copy it made when two devices wrote one file ("notes 2.md"), a file it brought
// down half-written, and a device's logs arriving late or out of order.

async function library() {
  const lib = await tempLibrary();
  const { item } = await addSnippet(lib, { text: "Spacing beats massing. ".repeat(20) });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
  return { lib, item, card };
}

// F1614
test("opening one undownloaded source explains how to get it back while another opens normally", async () => {
  const { lib, item } = await library();
  const { item: other } = await addSnippet(lib, { text: "Local learning." });
  const waiting = join(item.dir, ".doc.md.icloud");
  renameSync(item.docPath, waiting);
  expect(findItem(lib, other.meta.id).body).toContain("Local learning.");
  expect(() => findItem(lib, item.meta.id)).toThrow(/iCloud.*download.*Finder/i);
  expect(() => findItem(lib, "ABSENT")).toThrow(/no item matches/);
  renameSync(waiting, item.docPath);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing beats massing.");
});
const evict = (f: string) => {
  const holder = join(dirname(f), `.${basename(f)}.icloud`);
  renameSync(f, holder);
  return holder;
};
// F2032
test("a renamed source with a downloading document is unavailable until the document returns", async () => {
  const { lib, item } = await library();
  const { item: other } = await addSnippet(lib, { text: "Local learning." });
  const dir = join(dirname(item.dir), "My Essays");
  renameSync(item.dir, dir);
  renameSync(other.dir, join(dirname(other.dir), "Reading"));
  const path = join(dir, "doc.md");
  const holder = evict(path);
  expect(findItem(lib, other.meta.id).body).toContain("Local learning.");
  expect(() => findItem(lib, item.meta.id)).toThrow(/iCloud.*My Essays.*Finder/);
  renameSync(holder, path);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing beats massing.");
  rmSync(path);
  expect(() => findItem(lib, item.meta.id)).toThrow(/no item matches/);
});

const messages = async (lib: { root: string }) => (await doctor(lib)).issues.map((i) => `${i.path}: ${i.message}`);

for (const scope of ["document", "renamed", "folder", "year"]) test(`Review keeps a source’s own importance while it is offloaded on Mac (${scope}, F1814)`, async () => {
  const { lib, item } = await library();
  await setItemPriority(lib, item.meta.id, "P3");
  const dir = scope === "renamed" ? join(dirname(item.dir), "My reading") : item.dir;
  if (dir !== item.dir) renameSync(item.dir, dir);
  const path = scope === "year" ? dirname(dir) : scope === "folder" ? dir : join(dir, "doc.md");
  const tomorrow = new Date(Date.now() + 864e5);
  const read = () => withIndex(lib, undefined, (index) => ({
    priority: dueQueue(lib, tomorrow, {}, index)[0]?.priority,
    retention: index.cards()[0]?.retention,
  }));
  const light = { priority: "P3", retention: 0.8 } as const;
  expect(read()).toEqual(light);
  expect(sourceCatalog(lib)).toHaveLength(1);
  const holder = evict(path);
  expect(read()).toEqual(light);
  expect(sourceCatalog(lib)[0]?.unavailable).toMatch(/iCloud.*Finder/);
  renameSync(holder, path);
  expect(read()).toEqual(light);
  expect(sourceCatalog(lib)[0]?.unavailable).toBeUndefined();
  rmSync(path, { recursive: true });
  expect(read()).toEqual({ priority: "P1", retention: 0.92 });
  expect(sourceCatalog(lib)).toEqual([]);
});

for (const scope of ["regular", "renamed", "stat"]) test(`a failed Mac document read keeps the last importance until the changed file is readable (${scope}, F1815)`, async () => {
  const { lib, item } = await library();
  await setItemPriority(lib, item.meta.id, "P3");
  const dir = scope === "renamed" ? join(dirname(item.dir), "My reading") : item.dir;
  if (dir !== item.dir) renameSync(item.dir, dir);
  const path = join(dir, "doc.md");
  expect(withIndex(lib, undefined, (i) => i.cards()[0]?.retention)).toBe(0.8);
  writeFileSync(path, readFileSync(path, "utf8").replace("priority: P3", "priority: P2"));
  const { result } = readProbe(lib, `
    mock.module("node:fs", () => ({ ...fs,
      ${scope === "stat" ? "statSync" : "readFileSync"}(p, ...args) {
        if (active && p === ${JSON.stringify(path)}) throw Object.assign(new Error("File is offline"), { code: "EDEADLK", path: p });
        return ${scope === "stat" ? "stat" : "read"}(p,...args);
      }
    }));
    const { withIndex } = await import(core + "db.ts");
    const retention = () => withIndex(lib, undefined, i => i.cards()[0]?.retention);
    active = true;
    const during = retention();
    active = false;
    const result = { during, after: retention() };
  `);
  expect(result).toEqual({ during: 0.8, after: 0.88 });
});

test("a rating during a source download agrees with the queue and the replay after recovery (F1816)", async () => {
  const { lib, item, card } = await library();
  await setItemPriority(lib, item.meta.id, "P3");
  const now = new Date(Date.now() + 864e5);
  const expected = cardHistory(lib, card.meta.id, now).next[3];
  expect(dueQueue(lib, now)[0]?.priority).toBe("P3");
  const holder = evict(item.docPath);
  const saved = await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now });
  expect(saved.due_next).toBe(expected);
  renameSync(holder, item.docPath);
  expect(withIndex(lib, undefined, (i) => i.cards()[0]?.fsrs)).toEqual(saved.state_after);
  expect(readReviews(lib)).toHaveLength(1);
});

// F1908
test("a rating during both a source download and an index write matches the recovered schedule", async () => {
  const { lib, item, card } = await library();
  await setItemPriority(lib, item.meta.id, "P3");
  const now = new Date(Date.now() + 864e5);
  const expected = cardHistory(lib, card.meta.id, now).next[3];
  expect(dueQueue(lib, now)[0]?.priority).toBe("P3");
  const holder = evict(item.docPath);
  const writer = new Database(paths.index(lib));
  writer.exec("begin immediate");
  try {
    // Another change forces an index refresh, even with this source offline.
    await addSnippet(lib, { text: "A second source arrived.".repeat(10) });
    const saved = await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now });
    expect(saved.due_next).toBe(expected);
  } finally {
    writer.exec("rollback");
    writer.close();
    renameSync(holder, item.docPath);
  }
  const log = readReviews(lib);
  expect(log).toHaveLength(1);
  expect(withIndex(lib, undefined, (i) => i.cards()[0]?.fsrs)).toEqual(log[0]?.state_after);
}, 15000);

for (const change of ["removed", "malformed", "replaced"]) test(`a ${change} source cannot supply an old priority for a rating`, async () => {
  const { lib, item, card } = await library();
  const now = new Date(Date.now() + 864e5);
  const expected = cardHistory(lib, card.meta.id, now).next[3];
  await setItemPriority(lib, item.meta.id, "P3");
  expect(dueQueue(lib, now)[0]?.priority).toBe("P3");
  if (change === "removed") rmSync(item.docPath);
  else if (change === "malformed") writeFileSync(item.docPath, "---\ntitle: [broken\n---\n");
  else writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace("priority: P3", "priority: P1"));
  const saved = await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now });
  expect(saved.due_next).toBe(expected);
});

test("ending Review checks the library once while several exercises share an offloaded source (F1821)", async () => {
  const { lib, item, card } = await library();
  await setItemPriority(lib, item.meta.id, "P3");
  const other = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "When?", answer: "Later", rubric: [] });
  const { item: neighbor } = await addSnippet(lib, { text: "A separate source." });
  const ids = [card.meta.id, other.meta.id];
  const now = new Date();
  for (const id of ids) await recordReview(lib, id, { rating: 3, confidence: 2, now: new Date(+now - 14 * 864e5) });
  await startSession(lib, now);
  for (const id of ids) await recordReview(lib, id, { rating: 3, confidence: 2, now });
  expect(today(lib, now).due).toBe(0);
  evict(item.docPath);
  const probe = readProbe(lib, `
    const { endSession } = await import(core + "sessions.ts");
    active = true;
    const result = await endSession(lib, new Date(), "check");
  `);
  expect(probe.result).toMatchObject({ reviews: 2, kept: 2, caught_up: true });
  expect(probe.checks.filter((path) => path === neighbor.docPath)).toHaveLength(1);
});

describe("iCloud: a file not downloaded yet", () => {
  test("a source whose doc.md iCloud hasn't downloaded is waiting, never an add to delete (F1232)", async () => {
    const { lib, item } = await library();
    evict(join(item.dir, "doc.md"));
    const said = (await messages(lib)).join("\n");
    expect(said).toContain("iCloud hasn't downloaded");
    expect(said).not.toContain("delete this folder");
  });
});

describe("iCloud: a copy made when two devices wrote one file", () => {
  test("a synced copy of a source's note holding lines the note doesn't is named by doctor, so the phone's lines aren't lost (F1233)", async () => {
    const { lib, item } = await library();
    await setNotes(lib, item.meta.id, "my note line\n");
    writeFileSync(join(item.dir, "notes 2.md"), "my note line\nthe line the phone wrote\n");
    expect(getNotes(lib, item.meta.id).text).toBe("my note line\n");
    const said = (await messages(lib)).join("\n");
    expect(said).toContain("notes 2.md: a synced copy of notes.md");
  });

  test("a synced copy of skills.yaml, a card or a doc.md that differs is named; one the same as its file is not (F1233)", async () => {
    const { lib, item, card } = await library();
    const cardFile = join(paths.cards(lib), `${card.meta.id}.md`);
    writeFileSync(join(lib.root, "skills 2.yaml"), readFileSync(paths.skills(lib), "utf8") + "# the phone's edit\n");
    writeFileSync(join(paths.cards(lib), `${card.meta.id} 2.md`), readFileSync(cardFile, "utf8").replace("Q?", "Q, as the phone worded it?"));
    copyFileSync(join(item.dir, "doc.md"), join(item.dir, "doc 2.md"));
    const said = (await messages(lib)).join("\n");
    expect(said).toContain("skills 2.yaml: a synced copy of skills.yaml");
    expect(said).toContain(`${card.meta.id} 2.md: a synced copy of ${card.meta.id}.md`);
    expect(said).not.toContain("does not match file name");
    expect(said).not.toContain("doc 2.md");
  });

  test("a synced copy of a review or session log counts each line once", async () => {
    const { lib, card } = await library();
    await startSession(lib);
    await recordReview(lib, card.meta.id, { rating: 3, confidence: 2 });
    await endSession(lib);
    const [log] = reviewLogFiles(lib);
    copyFileSync(log!, log!.replace(/\.jsonl$/, " 2.jsonl"));
    const session = join(paths.sessions(lib), basename(log!));
    copyFileSync(session, session.replace(/\.jsonl$/, " 2.jsonl"));
    expect(readReviews(lib)).toHaveLength(1);
    expect(readSessions(lib).filter((s) => s.type === "end")).toHaveLength(1);
  });
});

describe("iCloud: a file brought down half-written", () => {
  test("a card cut before its frontmatter ends leaves review and is named, and the rest of the library reads", async () => {
    const { lib, card } = await library();
    const f = join(paths.cards(lib), `${card.meta.id}.md`);
    writeFileSync(f, readFileSync(f, "utf8").slice(0, 40));
    expect(listCards(lib)).toHaveLength(0);
    expect((await messages(lib)).join("\n")).toContain(`${card.meta.id}.md: frontmatter: missing closing ---`);
  });
});

describe("iCloud: logs arriving late or out of order", () => {
  test("a phone's log that arrives after the Mac's later reviews replays in time order, whatever order the lines sit in", async () => {
    const { lib, card } = await library();
    const id = card.meta.id;
    const at = (d: string) => new Date(`2026-06-${d}T12:00:00Z`);
    const was = process.env.ORE_DEVICE;
    try {
      process.env.ORE_DEVICE = "iphone";
      await recordReview(lib, id, { rating: 3, confidence: 2, now: at("01") });
      const phoneLog = reviewLogFiles(lib)[0]!;
      const phoneLines = readFileSync(phoneLog, "utf8");
      // iCloud hasn't brought the phone's log yet when the Mac rates the card twice more.
      renameSync(phoneLog, `${phoneLog}.held`);
      process.env.ORE_DEVICE = "mac";
      await recordReview(lib, id, { rating: 3, confidence: 2, now: at("05") });
      await recordReview(lib, id, { rating: 1, confidence: 2, now: at("20") });
      const macLog = reviewLogFiles(lib)[0]!;
      // The phone's log comes down, and the Mac's lines sit newest first (a hand merge).
      writeFileSync(phoneLog, phoneLines);
      writeFileSync(macLog, readFileSync(macLog, "utf8").trim().split("\n").reverse().join("\n") + "\n");
    } finally {
      if (was === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = was;
    }
    expect(readReviews(lib).map((r) => r.ts.slice(0, 10))).toEqual(["2026-06-01", "2026-06-05", "2026-06-20"]);
    expect(cardHistory(lib, id, at("21")).reviews.map((r) => r.rating)).toEqual([3, 3, 1]);
  });
});

// F1672, F1831
for (const scope of ["file", "folder"]) test(`an offloaded review log cannot make a second rating start from an empty history (${scope})`, async () => {
  const { lib, card, item } = await library();
  await recordReview(lib, card.meta.id, { rating: 3, confidence: 2 });
  const path = scope === "file" ? reviewLogFiles(lib)[0]! : paths.reviews(lib);
  const holder = evict(path);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing");
  await expect(recordReview(lib, card.meta.id, { rating: 2, confidence: 2 })).rejects.toThrow(/review.*iCloud|iCloud.*review/i);
  expect(existsSync(path)).toBe(false);
  expect(() => dueQueue(lib)).toThrow(/iCloud.*Finder/);
  renameSync(holder, path);
  expect(readReviews(lib)).toHaveLength(1);
  await recordReview(lib, card.meta.id, { rating: 2, confidence: 2 });
  expect(readReviews(lib)[1]!.state_before.reps).toBe(1);
});

test("an offloaded session log cannot hide a retry owed past midnight (F1877)", async () => {
  const { lib, card } = await library();
  const started = new Date(2026, 5, 1, 23, 58);
  const main = await startSession(lib, started);
  await recordReview(lib, card.meta.id, { rating: 1, confidence: 1, session: main.id, now: new Date(2026, 5, 1, 23, 59) });
  const now = new Date(2026, 5, 2, 0, 1);
  const file = deviceLog(paths.sessionLog(lib, started));
  const holder = evict(file);
  expect(() => reviewOpening(lib, now, { start: true })).toThrow(/session.*iCloud.*Finder/i);
  expect(() => today(lib, now)).toThrow(/session.*iCloud.*Finder/i);
  renameSync(holder, file);
  // Without `start`: a new session's first queue owes nothing to one left open, which its start ends (F597).
  expect(reviewOpening(lib, now, {}).queue[0]).toMatchObject({ id: card.meta.id, relearn: true });
  expect(today(lib, now).caught_up).toBe(false);
});

test("a quick quiz checks the session underneath it before appending its own start", async () => {
  const { lib } = await library();
  const started = new Date(2026, 5, 1, 12);
  const first = await startSession(lib, started);
  const file = deviceLog(paths.sessionLog(lib, started));
  const holder = evict(file);
  const now = new Date(2026, 6, 1, 12);
  await expect(startSession(lib, now, { stack: true })).rejects.toThrow(/session.*iCloud.*Finder/i);
  expect(existsSync(deviceLog(paths.sessionLog(lib, now)))).toBe(false);
  expect(readFileSync(paths.openSession(lib), "utf8")).toBe(first.id);
  renameSync(holder, file);
  const next = await startSession(lib, now, { stack: true });
  expect(readSessions(lib)).toEqual([first, next]);
});

test("an offloaded sessions folder protects past receipts and the open session on Mac (F1841)", async () => {
  const { lib, item } = await library();
  const first = await startSession(lib);
  const dir = paths.sessions(lib);
  const holder = evict(dir);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing");
  await expect(startSession(lib)).rejects.toThrow(/sessions.*iCloud.*Finder/);
  expect(existsSync(dir)).toBe(false);
  expect(readFileSync(paths.openSession(lib), "utf8")).toBe(first.id);
  expect(() => today(lib)).toThrow(/sessions.*iCloud.*Finder/);
  renameSync(holder, dir);
  const next = await startSession(lib);
  expect(readSessions(lib)).toEqual([first, next]);
});

// F1829
test("an offloaded exercises folder cannot empty Today or the review queue on Mac", async () => {
  const { lib, card, item } = await library();
  const tomorrow = new Date(Date.now() + 864e5);
  expect(today(lib, tomorrow).due).toBe(1);
  const dir = paths.cards(lib);
  const holder = evict(dir);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing");
  expect(() => dueQueue(lib, tomorrow)).toThrow(/cards.*iCloud.*Finder/);
  expect(() => today(lib, tomorrow)).toThrow(/cards.*iCloud.*Finder/);
  renameSync(holder, dir);
  expect(dueQueue(lib, tomorrow).map((c) => c.id)).toEqual([card.meta.id]);
});

// F1830
test("creating an exercise cannot replace a downloading exercise folder on Mac", async () => {
  const { lib, card } = await library();
  const dir = paths.cards(lib);
  const holder = evict(dir);
  const draft = { ...card.meta, question: "Another?", answer: "Yes", rubric: [] };
  expect(() => writeNewCard(lib, draft)).toThrow(/cards.*iCloud.*Finder/);
  expect(existsSync(dir)).toBe(false);
  expect(() => listCards(lib, card.meta.item)).toThrow(/cards.*iCloud.*Finder/);
  renameSync(holder, dir);
  writeNewCard(lib, draft);
  expect(listCards(lib)).toHaveLength(2);
});

async function refusesFiling({ lib, item, card }: Awaited<ReturnType<typeof library>>, save: () => Promise<unknown>) {
  const dir = paths.cards(lib);
  const holder = evict(dir);
  const bytes = () => [paths.skills(lib), item.docPath, join(holder, basename(card.path))].map((path) => readFileSync(path, "utf8"));
  const before = bytes();
  await expect(save()).rejects.toThrow(/cards.*iCloud.*Finder/);
  expect(existsSync(dir)).toBe(false);
  expect(bytes()).toEqual(before);
  renameSync(holder, dir);
}

test("accepting a suggested skill waits for the exercises before consuming the suggestion (F1842)", async () => {
  const data = await library();
  const { lib, item, card } = data;
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, suggested_skill: { name: "Spacing" } }));
  const accept = () => acceptSuggestedSkill(lib, item.meta.id);
  await refusesFiling(data, accept);
  const { skill, created, undo } = await accept();
  expect(created).toBe(true);
  expect(loadSkills(lib).skills).toContainEqual(skill);
  expect(findItem(lib, item.meta.id).meta.skills).toContain(skill.id);
  expect(undo.cards).toEqual([card.meta.id]);
  expect(listCards(lib)[0]!.meta.skills).toContain(skill.id);
});

test("Undo of a suggested skill waits for the exercises it filed (F1843)", async () => {
  const data = await library();
  const { lib, item, card } = data;
  const suggestion = { name: "Spacing" };
  // Undo of a dismissal only restores the suggestion. It needs no exercises.
  const holder = evict(paths.cards(lib));
  await undoSuggestedSkill(lib, item.meta.id, { suggestion });
  renameSync(holder, paths.cards(lib));
  const { skill, undo } = await acceptSuggestedSkill(lib, item.meta.id);
  const restore = () => undoSuggestedSkill(lib, item.meta.id, undo);
  await refusesFiling(data, restore);
  expect(await restore()).toMatchObject({ suggested_skill: suggestion, skills: item.meta.skills });
  expect(loadSkills(lib).skills).not.toContainEqual(skill);
  expect(listCards(lib)[0]!.meta.skills).toEqual(card.meta.skills);
});

for (const action of ["Accept", "Delete"]) test(`skill Undo waits for an individual exercise before restoring anything (${action}, F1873)`, async () => {
  const { lib, item, card } = await library();
  let undo: () => Promise<unknown>;
  if (action === "Accept") {
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, suggested_skill: { name: "Spacing" } }));
    const accepted = await acceptSuggestedSkill(lib, item.meta.id);
    undo = () => undoSuggestedSkill(lib, item.meta.id, accepted.undo);
  } else {
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, skills: ["learning"] }));
    const { removed } = await removeSkill(lib, "learning", { archive: true });
    undo = () => restoreSkill(lib, removed);
  }
  const holder = evict(card.path);
  const bytes = () => [paths.skills(lib), item.docPath, holder].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(undo()).rejects.toThrow(/iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, card.path);
  await undo();
  expect(listCards(lib)[0]!.meta.skills).toEqual(["learning"]);
  expect(loadSkills(lib).skills.map((s) => s.id)).toContain("learning");
  expect(findItem(lib, item.meta.id).meta.skills).toEqual(action === "Accept" ? item.meta.skills : ["learning"]);
});

for (const action of ["Delete", "import"]) for (const renamed of [false, true]) {
  const reason = renamed ? "a renamed exercise (F1894)" : "the original exercise when Finder made a copy (F1893)";
  test(`Undo waits for ${reason}, ${action}`, async () => {
    const { lib, item, card } = await library();
    const original = renamed ? join(paths.cards(lib), "Recall.md") : card.path;
    if (renamed) renameSync(card.path, original);
    let undo: () => Promise<unknown>;
    if (action === "Delete") {
      const { removed } = await removeSkill(lib, "learning");
      undo = () => restoreSkill(lib, removed);
    } else {
      const { filed, preserved } = await fileItemSkills(lib, item.meta.id, { filed: ["teaching"] });
      undo = () => fileItemSkills(lib, item.meta.id, { filed, preserved, undo: true });
    }
    const copy = join(paths.cards(lib), card.meta.id + " 2.md");
    if (!renamed) copyFileSync(original, copy);
    const holder = evict(original);
    const bytes = () => [paths.skills(lib), item.docPath, renamed ? holder : copy].map((p) => readFileSync(p, "utf8"));
    const before = bytes();
    await expect(undo()).rejects.toThrow(/iCloud.*Finder/);
    expect(bytes()).toEqual(before);
    renameSync(holder, original);
    await undo();
    expect(listCards(lib)[0]!.meta.skills).toEqual(["learning"]);
    if (!renamed) expect(readFileSync(copy, "utf8")).toBe(before[2]!);
  });
}

// F1879, F1884
for (const scope of ["source", "topic"]) test(`deleting a skill waits for every file it may have to untag (${scope})`, async () => {
  const { lib, item, card } = await library();
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, skills: ["learning"] }));
  const { topic } = ensureTopic(lib, { slug: "spacing", name: "Spacing", status: "active", skills: ["learning"] });
  const file = scope === "source" ? item.docPath : topic.path;
  const holder = evict(file);
  const bytes = () => [paths.skills(lib), card.path, scope === "source" ? topic.path : item.docPath].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(removeSkill(lib, "learning")).rejects.toThrow(/iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, file);
  const { removed } = await removeSkill(lib, "learning");
  expect(removed.items[0]?.id).toBe(item.meta.id);
  expect(removed.topics[0]).toMatchObject({ id: topic.slug });
});

// F1880
for (const scope of ["exercise", "topic"]) test(`Undo Accept keeps a new skill that another file started using (${scope})`, async () => {
  const { lib, item, card } = await library();
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, suggested_skill: { name: "Spacing" } }));
  const { skill, undo } = await acceptSuggestedSkill(lib, item.meta.id);
  const file = scope === "exercise"
    ? writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [skill.id], topics: [], content_type: "fact", question: "How long?", answer: "One day", rubric: [] }).path
    : ensureTopic(lib, { slug: "spacing", name: "Spacing", status: "active", skills: [skill.id] }).topic.path;
  const holder = evict(file);
  const restore = () => undoSuggestedSkill(lib, item.meta.id, undo);
  const bytes = () => [paths.skills(lib), item.docPath, card.path].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(restore()).rejects.toThrow(/iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, file);
  await restore();
  expect(loadSkills(lib).skills).toContainEqual(skill);
  expect(findItem(lib, item.meta.id).meta.skills).not.toContain(skill.id);
});

// F1882
test("Undo Accept checks the skill list before changing the source or exercises", async () => {
  const { lib, item, card } = await library();
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, suggested_skill: { name: "Spacing" } }));
  const { skill, undo } = await acceptSuggestedSkill(lib, item.meta.id);
  const holder = evict(paths.skills(lib));
  const restore = () => undoSuggestedSkill(lib, item.meta.id, undo);
  const bytes = () => [item.docPath, card.path].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(restore()).rejects.toThrow(/skills\.yaml.*iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, paths.skills(lib));
  await restore();
  expect(loadSkills(lib).skills).not.toContainEqual(skill);
});

for (const undo of [true, false]) test(`an import waits for its own topic before changing an exercise or source (${undo ? "Undo" : "Redo"}, F1897)`, async () => {
  const { lib, item, card } = await library();
  const { topic } = ensureTopic(lib, { slug: "testing", name: "Testing", status: "active" });
  const id = item.meta.id;
  await updateItemMeta(lib, id, (m) => ({ ...m, topics: [topic.slug] }));
  const added = await fileItemSkills(lib, id, { filed: ["teaching"] });
  const replay = ({ filed, preserved, topicSkills }: typeof added, undo: boolean) =>
    fileItemSkills(lib, id, { filed, preserved, topicSkills, undo });
  const receipt = undo ? added : await replay(added, true);
  const holder = evict(topic.path);
  const bytes = () => [item.docPath, card.path, holder].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(replay(receipt, undo)).rejects.toThrow(/iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, topic.path);
  // Another topic added later has no place on this receipt.
  const later = ensureTopic(lib, { slug: "another", name: "Another", status: "active" }).topic;
  await updateItemMeta(lib, id, (m) => ({ ...m, topics: [later.slug, topic.slug] }));
  evict(later.path);
  await replay(receipt, undo);
  expect(readTopic(lib, topic.slug)?.meta.skills).toEqual(undo ? [] : ["teaching"]);
  expect(listCards(lib)[0]!.meta.skills).toEqual(undo ? ["learning"] : ["learning", "teaching"]);
  expect(findItem(lib, id).meta.skills).toEqual(undo ? [] : ["teaching"]);
});

// F1881
test("Undo Delete waits for the topics named in its receipt", async () => {
  const { lib } = await library();
  const { topic } = ensureTopic(lib, { slug: "spacing", name: "Spacing", status: "active", skills: ["learning"] });
  const { removed } = await removeSkill(lib, "learning");
  const holder = evict(topic.path);
  const before = readFileSync(paths.skills(lib), "utf8");
  await expect(restoreSkill(lib, removed)).rejects.toThrow(/iCloud.*Finder/);
  expect(readFileSync(paths.skills(lib), "utf8")).toBe(before);
  renameSync(holder, topic.path);
  await restoreSkill(lib, removed);
  expect(readTopic(lib, topic.slug)?.meta.skills).toEqual(["learning"]);
});

for (const scope of ["file", "folder", "second folder ending in the id"]) test(`Undo Delete waits for the original source even with a readable Finder copy (${scope}, F1891)`, async () => {
  const { lib, item } = await library();
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, skills: ["learning"] }));
  const { removed } = await removeSkill(lib, "learning", { archive: true });
  const copy = scope === "second folder ending in the id" ? join(dirname(item.dir), "zzz-" + item.meta.id) : item.dir + " copy";
  mkdirSync(copy);
  const doc = join(copy, "doc.md");
  copyFileSync(item.docPath, doc);
  const original = scope === "folder" ? item.dir : item.docPath;
  const holder = evict(original);
  const bytes = () => [paths.skills(lib), doc].map((p) => readFileSync(p, "utf8"));
  const before = bytes();
  await expect(restoreSkill(lib, removed)).rejects.toThrow(/iCloud.*Finder/);
  expect(bytes()).toEqual(before);
  renameSync(holder, original);
  await restoreSkill(lib, removed);
  expect(findItem(lib, item.meta.id).meta.skills).toEqual(["learning"]);
  expect(readFileSync(doc, "utf8")).toBe(before[1]!);
});

for (const sameSuffix of [false, true]) test(`Undo of an import cannot unfile a copy while the original source is away (${sameSuffix ? "F1914" : "F1892"})`, async () => {
  const { lib, item } = await library();
  const id = item.meta.id;
  const { filed, preserved } = await fileItemSkills(lib, id, { filed: ["teaching"] });
  const copy = sameSuffix ? join(dirname(item.dir), "zzz-" + id) : item.dir + " copy";
  mkdirSync(copy);
  const doc = join(copy, "doc.md");
  copyFileSync(item.docPath, doc);
  const before = readFileSync(doc, "utf8");
  const undo = () => fileItemSkills(lib, id, { filed, preserved, undo: true });
  const card = listCards(lib)[0]!;
  const exercise = readFileSync(card.path, "utf8");
  for (const original of [item.docPath, item.dir]) {
    const holder = evict(original);
    await expect(undo()).rejects.toThrow(/iCloud.*Finder/);
    expect(() => findItemDir(lib, id)).toThrow(/iCloud.*Finder/);
    await expect(setItemPriority(lib, id, "P3")).rejects.toThrow(/iCloud.*Finder/);
    await expect(setNotes(lib, id, "My edits")).rejects.toThrow(/iCloud.*Finder/);
    expect(existsSync(join(copy, "notes.md"))).toBe(false);
    expect(readFileSync(card.path, "utf8")).toBe(exercise);
    expect(readFileSync(doc, "utf8")).toBe(before);
    renameSync(holder, original);
  }
  await undo();
  expect(findItem(lib, id).meta.skills).toEqual(item.meta.skills);
  expect(readFileSync(doc, "utf8")).toBe(before);
});

test("Undo of a deleted skill skips actual deletions and waits for a single source in iCloud", async () => {
  const { lib, item, card } = await library();
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, skills: ["learning"] }));
  const gone = (await addSnippet(lib, { text: "Removed later", skills: ["learning"] })).item;
  const { removed } = await removeSkill(lib, "learning", { archive: true });
  const holder = evict(item.docPath);
  const before = readFileSync(paths.skills(lib), "utf8");
  await expect(restoreSkill(lib, removed)).rejects.toThrow(/iCloud.*Finder/);
  expect(readFileSync(paths.skills(lib), "utf8")).toBe(before);
  renameSync(holder, item.docPath);
  rmSync(gone.dir, { recursive: true });
  rmSync(card.path);
  await restoreSkill(lib, removed);
  expect(findItem(lib, item.meta.id).meta.skills).toEqual(["learning"]);
  expect(existsSync(card.path)).toBe(false);
  expect(existsSync(gone.dir)).toBe(false);
});

test("restoring a deleted skill waits for its previously filed exercises (F1845)", async () => {
  const data = await library();
  const { lib, item, card } = data;
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, skills: ["learning"] }));
  await refusesFiling(data, () => removeSkill(lib, "learning", { archive: true }));
  const unused = await removeSkill(lib, "habits");
  const { removed } = await removeSkill(lib, "learning", { archive: true });
  const restore = () => restoreSkill(lib, removed);
  await refusesFiling(data, restore);
  const holder = evict(paths.cards(lib));
  expect(await restoreSkill(lib, unused.removed)).toEqual(unused.skill);
  renameSync(holder, paths.cards(lib));
  expect(await restore()).toEqual(removed.skill);
  const restored = findItem(lib, item.meta.id).meta;
  expect(restored.archived_at).toBeUndefined();
  expect(restored.skills).toEqual(["learning"]);
  expect(listCards(lib)[0]!.meta.skills).toEqual(card.meta.skills);
});

test("an offloaded exercise cannot count as caught up on Mac (F1795)", async () => {
  const { lib, card } = await library();
  const tomorrow = new Date(Date.now() + 864e5);
  expect(today(lib, tomorrow).due).toBe(1);
  const holder = evict(card.path);
  expect(() => today(lib, tomorrow)).toThrow(/iCloud.*Finder/);
  renameSync(holder, card.path);
  expect(today(lib, tomorrow).due).toBe(1);
});

for (const code of ["EACCES", "EIO", "EDEADLK"]) test(`a failed exercise read on Mac leaves Today incomplete (${code}, F1796)`, async () => {
  const { lib, card } = await library();
  const { result } = readProbe(lib, `
    mock.module("node:fs", () => ({ ...fs,
      readFileSync(p, ...args) {
        if (active && p === ${JSON.stringify(card.path)}) throw Object.assign(new Error("Cannot read exercise"), { code: "${code}", path: p });
        return read(p,...args);
      }
    }));
    const { today } = await import(core + "today.ts");
    const tomorrow = new Date(Date.now() + 864e5);
    active = true;
    let during;
    try { during = today(lib, tomorrow).caught_up; } catch (e) { during = e.code; }
    active = false;
    const result = { during, after: today(lib, tomorrow).due };
  `);
  expect(result).toEqual({ during: code, after: 1 });
});

for (const whole of [false, true]) test(`a skill note waits for its folder before reading or saving (${whole ? "all skills" : "one skill"}, F1870)`, async () => {
  const lib = await tempLibrary();
  const ref = { skill: "learning" };
  const { dir } = await setNotes(lib, ref, "Prior note");
  // Only the marker proves that Teaching already has its own folder.
  if (!whole) await setNotes(lib, { skill: "teaching" }, "Ready");
  const folder = whole ? dirname(dir) : dir;
  const holder = evict(folder);
  expect(() => getNotes(lib, ref)).toThrow(/iCloud.*Finder/);
  await expect(setNotes(lib, ref, "New text", "")).rejects.toThrow(/iCloud.*Finder/);
  expect(existsSync(folder)).toBe(false);
  if (!whole) expect((await setNotes(lib, { skill: "teaching" }, "Other note")).text).toBe("Other note");
  renameSync(holder, folder);
  expect(getNotes(lib, ref).text).toBe("Prior note");
  const saved = await setNotes(lib, ref, "New text", "");
  expect(saved.merged).toBe(true);
  expect(saved.text).toContain("Prior note");
  expect(saved.text).toContain("New text");
});

test("a renamed note can occupy another listed skill’s folder (F1913)", async () => {
  const lib = await tempLibrary();
  const ref = { skill: "learning" };
  const { dir } = await setNotes(lib, ref, "Original");
  const moved = join(dirname(dir), "teaching");
  renameSync(dir, moved);
  expect(getNotes(lib, ref).text).toBe("Original");
  const other = { skill: "habits" };
  const ready = await setNotes(lib, other, "Ready");
  renameSync(ready.dir, join(dirname(dir), "My habits"));
  const holder = evict(moved);
  expect(() => getNotes(lib, ref)).toThrow(/iCloud.*Finder/);
  await expect(setNotes(lib, ref, "New draft", "")).rejects.toThrow(/iCloud.*Finder/);
  expect(existsSync(dir)).toBe(false);
  // Its own marker is readable, so the other renamed note can still be edited.
  expect(getNotes(lib, other).text).toBe("Ready");
  expect((await setNotes(lib, other, "Updated", "Ready")).merged).toBe(false);
  renameSync(holder, moved);
  const edit = await setNotes(lib, ref, "New draft", "");
  expect(edit.merged).toBe(true);
  expect(edit.dir).toBe(moved);
  expect(edit.text).toContain("Original");
  expect(edit.text).toContain("New draft");
  expect(getNotes(lib, other).text).toBe("Updated");
  expect(existsSync(dir)).toBe(false);
});

for (const scope of ["renamed folder", "nested folder", "group", "marker"]) test(`a moved skill note never starts again in its old folder (${scope}, F1898)`, async () => {
  const lib = await tempLibrary();
  const ref = { skill: "learning" };
  const { dir } = await setNotes(lib, ref, "Original");
  const other = { skill: "teaching" };
  await setNotes(lib, other, "Ready");
  const group = join(dirname(dir), "Work");
  const moved = scope === "renamed folder" ? join(dirname(dir), "Study") : join(group, "My course");
  mkdirSync(dirname(moved), { recursive: true });
  renameSync(dir, moved);
  expect(getNotes(lib, ref).text).toBe("Original");
  const path = scope === "marker" ? join(moved, ".skill") : scope === "group" ? group : moved;
  const holder = evict(path);
  expect(() => getNotes(lib, ref)).toThrow(/iCloud.*Finder/);
  await expect(setNotes(lib, ref, "New draft", "")).rejects.toThrow(/iCloud.*Finder/);
  expect(existsSync(dir)).toBe(false);
  expect(getNotes(lib, other).text).toBe("Ready");
  renameSync(holder, path);
  const edit = await setNotes(lib, ref, "New draft", "");
  expect(edit.merged).toBe(true);
  expect(edit.text).toContain("Original");
  expect(edit.text).toContain("New draft");
  expect(existsSync(dir)).toBe(false);
});

// F1673
test("an offloaded note stays protected even while its source text is downloaded", async () => {
  const { lib, item } = await library();
  const path = join(item.dir, "notes.md");
  await setNotes(lib, item.meta.id, "first draft\n");
  const holder = evict(path);
  expect(findItem(lib, item.meta.id).body).toContain("Spacing");
  await expect(setNotes(lib, item.meta.id, "second draft\n")).rejects.toThrow(/notes.md.*iCloud|iCloud.*notes.md/i);
  expect(existsSync(path)).toBe(false);
  renameSync(holder, path);
  expect(getNotes(lib, item.meta.id).text).toBe("first draft\n");
});

// F1674
test("an offloaded highlight log cannot be replaced by a new first highlight", async () => {
  const { item } = await library();
  const mark = addHighlight(item, { exact: "Spacing beats massing.", intent: "keep", start: 0 });
  const path = deviceLog(annotationsPath(item.dir));
  const holder = evict(path);
  expect(() => addHighlight(item, { exact: "Spacing beats massing.", intent: "question", start: 0 })).toThrow(/iCloud/i);
  expect(existsSync(path)).toBe(false);
  renameSync(holder, path);
  expect(readAnnotations(item).map((a) => a.id)).toContain(mark.id);
});

test("a highlight isn't written or changed while another device's highlights are still in iCloud", async () => {
  const { item } = await library();
  const mark = addHighlight(item, { exact: "Spacing beats massing.", intent: "keep", start: 0 });
  const phones = annotationsPath(item.dir).replace(/\.jsonl$/, ".phone.jsonl");
  writeFileSync(phones, readFileSync(deviceLog(annotationsPath(item.dir))));
  const holder = evict(phones);
  expect(() => addHighlight(item, { exact: "beats massing. Spacing", intent: "question", start: 8 })).toThrow(/iCloud/i);
  expect(() => reviseAnnotation(item, mark, { note: "Why?" })).toThrow(/iCloud/i);
  renameSync(holder, phones);
  expect(reviseAnnotation(item, mark, { note: "Why?" }).note).toBe("Why?");
});

// Exercise the actual Darwin process policy during a CLI read. Never create, evict or download a real iCloud file.
// F1675
if (process.platform === "darwin") test("a list command leaves ordinary dataless filenames in iCloud", async () => {
  const { lib, item } = await library();
  const cli = new URL("../../cli/src/ore.ts", import.meta.url).pathname;
  const script = `
    import { dlopen } from "bun:ffi";
    import fs from "node:fs";
    import { mock } from "bun:test";
    const libSystem = dlopen("/usr/lib/libSystem.B.dylib", {
      getiopolicy_np: { args: ["int", "int"], returns: "int" },
      setiopolicy_np: { args: ["int", "int", "int"], returns: "int" },
    });
    libSystem.symbols.setiopolicy_np(3, 0, 2);
    const read = fs.readFileSync;
    mock.module("node:fs", () => ({ ...fs,
      readFileSync(p, ...args) {
        if (p === ${JSON.stringify(item.docPath)}) {
          if (libSystem.symbols.getiopolicy_np(3, 0) !== 1) throw new Error("would download");
          throw Object.assign(new Error("File is offline"), {code:"EDEADLK"});
        }
        return read(p,...args);
      }
    }));
    process.argv = [process.execPath, ${JSON.stringify(cli)}, "ls", "--all", "--json"];
    await import(${JSON.stringify(cli)});
  `;
  const result = Bun.spawnSync([process.execPath, "--eval", script], { env: { ...process.env, ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" } });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
  const reason = JSON.parse(result.stdout.toString()).unavailable[0];
  expect(reason).not.toContain("would download");
  expect(reason).toMatch(/iCloud.*download.*Finder/i);
});
