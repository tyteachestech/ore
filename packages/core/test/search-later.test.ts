import { afterEach, expect, test } from "bun:test";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { addHighlight } from "../src/annotations.ts";
import { createItem, keepPreview, renameItem, wordCount } from "../src/items.ts";
import { setNotes } from "../src/notes.ts";
import { setSkillLook } from "../src/skills.ts";
import { today } from "../src/today.ts";
import { openDb, openIndex, rebuildIndex, withIndex } from "../src/db.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

afterEach(() => void delete process.env.ORE_SEARCH_LATER);

// F-new-search-current-lock
for (const open of [true, false]) for (const later of [false, true])
test(`a current search after Today needs no write lock (${open ? "already open" : "fresh"}, ${later ? "deferred" : "full"})`, async () => {
  if (later) process.env.ORE_SEARCH_LATER = "1";
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Map", body: "A route." });
  const first = openIndex(lib, 2), writer = openDb(lib);
  try {
    expect(first.search("route")).toMatchObject([{ title: "Map" }]);
    await renameItem(lib, book.meta.id, "Atlas");
    today(lib);
    writer.exec("begin immediate");
    try {
      withIndex(lib, open ? first : undefined, index => {
        expect(index.search("route")).toMatchObject([{ title: "Atlas" }]);
        expect(index.sourcesMatching(["Atlas"], 1)).toEqual([book.meta.id]);
      }, lib => openIndex(lib, 2));
    } finally { writer.exec("rollback"); }
  } finally {
    writer.close();
    first.close();
  }
});

// F-new-search-retry-lock
for (const later of [false, true]) test(`an open search can retry a blocked note update after a separate source moves (${later ? "deferred" : "full"})`, async () => {
  if (later) process.env.ORE_SEARCH_LATER = "1";
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Map", body: "A route." });
  const other = await createItem(lib, { type: "article", title: "Stones", body: "A sample." });
  const note = join(other.dir, "notes.md");
  writeFileSync(note, "Obsidian");
  const index = openIndex(lib, 2), writer = openDb(lib);
  try {
    // The first request needed a scan but no writes. Today then sees a
    // second change while the other article's document stays untouched.
    await renameItem(lib, book.meta.id, "Atlas");
    today(lib);
    expect(index.search("Obsidian")).toMatchObject([{ title: "My notes: Stones" }]);
    const moved = join(dirname(book.dir), "Moved");
    renameSync(book.dir, moved);
    writeFileSync(join(moved, "notes.md"), "Quartz");
    writeFileSync(note, "Quartz and mica");
    today(lib);
    writer.exec("begin immediate");
    try { expect(() => index.search("Quartz")).toThrow(/locked/); }
    finally { writer.exec("rollback"); }
    expect(index.search("Quartz").map(hit => hit.title).sort()).toEqual(["My notes: Atlas", "My notes: Stones"]);
    expect(index.search("Obsidian")).toEqual([]);
  } finally {
    writer.close();
    index.close();
  }
});

// F-new-search-during-review
for (const review of [false, true]) test(`a filtered search uses the files current when its source IDs arrive (${review ? "with Today" : "without Today"})`, async () => {
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Map", body: "A route." });
  writeFileSync(join(book.dir, "notes.md"), "Obsidian");
  const { result } = readProbe(lib, `
    const { studyCommands } = await import(core + "../../cli/src/cmd-study.ts");
    const { renameItem } = await import(core + "items.ts");
    const { today } = await import(core + "today.ts");
    let send;
    Bun.stdin.stream = () => new ReadableStream({ start(controller) {
      send = id => { controller.enqueue(new TextEncoder().encode(id)); controller.close(); };
    }});
    const id = "${book.meta.id}";
    const searching = studyCommands.search.run(["Obsidian"], { sources: true, within: true });
    await renameItem(lib, id, "Atlas");
    if (${review}) today(lib);
    send(id);
    const result = (await searching).data;
  `);
  expect(result).toMatchObject([{ item: book.meta.id, title: "My notes: Atlas" }]);
});

// F-new-search-during-review
for (const later of [false, true]) for (const move of [false, true])
test(`open searches keep the current notes and highlights after Today sees a rename (${later ? "deferred" : "full"}, ${move ? "moved" : "in place"})`, async () => {
  if (later) process.env.ORE_SEARCH_LATER = "1";
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Map", body: "A route." });
  const id = book.meta.id;
  addHighlight(book, { exact: book.body, intent: "keep", note: "Obsidian passage" });
  await setNotes(lib, id, "Obsidian note");
  const skill = await setNotes(lib, { skill: "learning" }, "Obsidian lesson");
  const first = openIndex(lib), second = openIndex(lib);
  const titles = (index: typeof first) => index.search("Obsidian").map(h => h.title).sort();
  try {
    if (!later) expect(titles(first)).toEqual(["My notes: Map", "Notes: Learning", "keep: Map"]);
    await renameItem(lib, id, "Atlas");
    await setSkillLook(lib, "learning", { name: "Geography" });
    const dir = move ? join(dirname(book.dir), "My book") : book.dir;
    const skillDir = move ? join(dirname(skill.dir), "My skill") : skill.dir;
    if (move) {
      renameSync(book.dir, dir);
      renameSync(skill.dir, skillDir);
    }
    today(lib);
    expect(first.notesMatching(["Obsidian"], 10).map(r => r.kind).sort()).toEqual(["annotation", "notes", "skill-notes"]);
    for (const index of [first, second]) {
      expect(titles(index)).toEqual(["My notes: Atlas", "Notes: Geography", "keep: Atlas"]);
      expect(index.search("Map")).toEqual([]);
      expect(index.search("Learning")).toEqual([]);
      expect(index.search("passage", 1, true, [id])).toMatchObject([{ item: id, title: "keep: Atlas" }]);
    }
    // The same open handles must also see a second refresh, including removals.
    rmSync(dir, { recursive: true });
    await setSkillLook(lib, "learning", { name: "Minerals" });
    writeFileSync(join(skillDir, "notes.md"), "Quartz");
    today(lib);
    expect(second.search("Quartz")).toMatchObject([{ ref: "learning", title: "Notes: Minerals" }]);
    expect(titles(first)).toEqual([]);
    expect(first.sourcesMatching(["Atlas"], 10)).toEqual([]);
    expect(withIndex(lib, undefined, titles)).toEqual([]);
  } finally {
    first.close();
    second.close();
  }
});

for (const later of [false, true]) test(`an unsaved Feed post stays out of search and library retrieval until kept (${later ? "deferred" : "full"}, F-new-preview-retrieval)`, async () => {
  if (later) process.env.ORE_SEARCH_LATER = "1";
  const lib = await tempLibrary();
  const post = await createItem(lib, { type: "article", title: "Spaced practice", body: "Garnet", preview: true });
  // A note can arrive before the other device's Keep.
  writeFileSync(join(post.dir, "notes.md"), "Garnet");
  const read = () => withIndex(lib, undefined, (index) => ({
    titles: index.items().map((i) => i.title),
    hits: index.search("Garnet").map((r) => r.kind).sort(),
    sources: index.sourcesMatching(["Garnet"], 1),
    notes: index.notesMatching(["Garnet"], 1).map((r) => r.item),
    broken: index.unindexedDocs(),
  }));
  expect(read()).toEqual({ titles: [], hits: [], sources: [], notes: [], broken: [] });
  await keepPreview(lib, post.meta.id);
  expect(read()).toEqual({
    titles: ["Spaced practice"], hits: ["item", "notes"], sources: [post.meta.id], notes: [post.meta.id], broken: [],
  });
});

// The iPhone builds its index at every launch, and the search rows were half of a 5 s launch at 1,900 sources
// (F931): with ORE_SEARCH_LATER a first build leaves them for the first search.
test("with ORE_SEARCH_LATER a first build writes no search rows, and the first search finds what a whole index finds", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Spacing", body: "# Spacing\n\nRetrieval practice beats cramming.\n" });
  await createItem(lib, { type: "article", title: "Sleep", body: "# Sleep\n\nSleep consolidates memory.\n" });
  writeFileSync(join(a.dir, "notes.md"), "My own line about interleaving.\n");
  const whole = openIndex(lib);
  const want = { retrieval: whole.search("retrieval"), notes: whole.search("interleaving"), sources: whole.sourcesMatching(["sleep"], 5) };
  whole.close();
  expect(want.retrieval).toHaveLength(1);
  expect(want.notes).toHaveLength(1);

  process.env.ORE_SEARCH_LATER = "1";
  rebuildIndex(lib);
  const index = openIndex(lib);
  const count = () => index.db.query<{ n: number }, []>("select count(*) as n from fts").get()!.n;
  expect(count()).toBe(0);
  // The lists and the queue have their rows all the same.
  expect(index.items().map((i) => i.title).sort()).toEqual(["Sleep", "Spacing"]);
  expect(index.sourcesMatching(["sleep"], 5)).toEqual(want.sources);
  expect(index.search("retrieval")).toEqual(want.retrieval);
  expect(index.search("interleaving")).toEqual(want.notes);
  expect(count()).toBeGreaterThan(0);
  index.close();
});

test("with ORE_SEARCH_LATER a source changed before the first search, or after it, is found as it reads now", async () => {
  const lib = await tempLibrary();
  process.env.ORE_SEARCH_LATER = "1";
  const a = await createItem(lib, { type: "article", title: "Spacing", body: "# Spacing\n\nRetrieval practice beats cramming.\n" });
  openIndex(lib).close();
  writeFileSync(join(a.dir, "notes.md"), "A line about interleaving.\n");
  const first = openIndex(lib);
  expect(first.search("interleaving")).toHaveLength(1);
  expect(first.search("interleaving")).toHaveLength(1); // built once: no second row
  first.close();
  writeFileSync(join(a.dir, "notes.md"), "Now a longer line about elaboration.\n");
  const second = openIndex(lib);
  expect(second.search("elaboration")).toHaveLength(1);
  expect(second.search("interleaving")).toHaveLength(0);
  second.close();
});

test("wordCount counts runs of non-space, whatever the space", () => {
  const split = (s: string) => s.split(/\s+/).filter(Boolean).length;
  for (const s of ["", "   ", "one", " two  words\n", "tabs\tand\r\nlines nbsp em　wide﻿bom sep", "間隔反復 は 記憶術", "a​b zero-width stays one"]) expect(wordCount(s)).toBe(split(s));
});

test("a complete source title outranks a shorter article repeating the same words", async () => {
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "epub", title: "Spring Tides", body: "A very long chapter about water. ".repeat(3000) });
  const other = await createItem(lib, { type: "article", title: "Spring tides around the world", body: "Spring tides. ".repeat(30) });
  const index = openIndex(lib);
  try {
    expect(index.search("spring tides", 1)[0]?.item).toBe(book.meta.id);
    expect(index.search("Spring Tides", 1, true)[0]?.item).toBe(book.meta.id);
    expect(index.search("Spring Tides", 1, true, [other.meta.id, book.meta.id])[0]?.item).toBe(other.meta.id);
  } finally {
    index.close();
  }
});
