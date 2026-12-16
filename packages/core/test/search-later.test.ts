import { afterEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createItem, keepPreview, wordCount } from "../src/items.ts";
import { openIndex, rebuildIndex, withIndex } from "../src/db.ts";
import { tempLibrary } from "./helpers.ts";

afterEach(() => void delete process.env.ORE_SEARCH_LATER);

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
