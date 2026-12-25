import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { copyFileSync, cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { addHighlight, reviseAnnotation } from "../src/annotations.ts";
import { writeNewCard } from "../src/cards.ts";
import { syncIndex, withIndex } from "../src/db.ts";
import { createItem, readItemDir, renameItem, setItemArchived, setItemPriority } from "../src/items.ts";
import { paths } from "../src/library.ts";
import { dueQueue } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

// F2221. Two folders can end in the same id, even when neither is named "… copy".
for (const removed of ["first", "second"]) test(`removing the ${removed} of two same-id folders keeps the survivor in search and Review`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Dunes", body: "Sandstone." });
  await setItemPriority(lib, item.meta.id, "P3");
  writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What rock?", answer: "Sandstone", rubric: [] });
  const other = join(dirname(item.dir), "z-" + item.meta.id);
  cpSync(item.dir, other, { recursive: true });
  writeFileSync(join(item.dir, "notes.md"), "Sandstone in Arizona");
  writeFileSync(join(other, "notes.md"), "Sandstone in Utah");
  const read = () => {
    const priority = dueQueue(lib, new Date(), { newLimit: false }).map(c => c.priority);
    return withIndex(lib, undefined, i => ({
      priority,
      notes: i.search("Sandstone").filter(h => h.kind === "notes").map(h => h.snippet),
      titles: i.search("Dunes").filter(h => h.kind === "item").map(h => h.title),
    }));
  };
  const expected = (place: string): ReturnType<typeof read> => ({ priority: ["P3"], notes: [expect.stringContaining(place)], titles: ["Dunes"] });
  const before = read();
  rmSync(removed === "first" ? item.dir : other, { recursive: true });
  expect({ before, after: read() }).toEqual({ before: expected("Arizona"), after: expected(removed === "first" ? "Utah" : "Arizona") });
});

// F2224. A and B are indexed, then B's doc.md moves into A's folder and C takes B's place.
for (const first of ["search", "review"]) test(`a document moved to a different source’s folder survives reuse of its old folder (${first} first)`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Delta", body: "River mouth." });
  const b = await createItem(lib, { type: "markdown", title: "Plateau", body: "Uplands." });
  const c = await createItem(await tempLibrary(), { type: "markdown", title: "Gorge", body: "Ravine." });
  const moved = join(dirname(b.dir), "My atlas");
  renameSync(b.dir, moved);
  const source = join(moved, "doc.md");
  const read = () => withIndex(lib, undefined, i => ({
    titles: i.items().map(m => m.title).sort(),
    matches: i.search("Uplands").map(h => h.ref),
  }));
  expect(read()).toEqual({ titles: ["Delta", "Plateau"], matches: [b.meta.id] });
  renameSync(source, a.docPath);
  copyFileSync(c.docPath, source);
  if (first === "review") dueQueue(lib);
  expect(read()).toEqual({ titles: ["Gorge", "Plateau"], matches: [b.meta.id] });
});

// F2225. Review observes the replacement without reading the old folder's notes or highlights.
test("an archived source replaced in place and then removed leaves no hits after Review", async () => {
  const lib = await tempLibrary();
  const old = await createItem(lib, { type: "markdown", title: "Orchard", body: "Honeycrisp apples." });
  addHighlight(old, { exact: "Honeycrisp apples.", intent: "question", note: "Honeycrisp season?" });
  writeFileSync(join(old.dir, "notes.md"), "Honeycrisp tasting.");
  await setItemArchived(lib, old.meta.id, true);
  const hits = () => withIndex(lib, undefined, i => i.search("Honeycrisp").map(h => h.kind).sort());
  expect(hits()).toEqual([]);
  const other = await createItem(await tempLibrary(), { type: "markdown", title: "Peaches", body: "Stone fruit." });
  copyFileSync(other.docPath, old.docPath);
  dueQueue(lib);
  rmSync(old.dir, { recursive: true });
  expect(hits()).toEqual([]);
});

// F-new-index-ownership-race. Finder replaces doc.md between checking the
// document and checking its note. The next scan must agree with a rebuild.
for (const first of ["new", "warm", "deferred"]) for (const removed of [false, true])
test(`a document replaced during search leaves one set of hits or none after removal (${first}, ${removed ? "gone" : "kept"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Oranges", body: "Citrus." });
  const other = await createItem(await tempLibrary(), { type: "markdown", title: "Tangerine", body: "Seeds." });
  if (first === "warm") withIndex(lib, undefined, i => i.items());
  addHighlight(item, { exact: "Citrus.", intent: "keep", note: "Tangerine season." });
  const note = join(item.dir, "notes.md");
  writeFileSync(note, "Tangerine tasting.");
  const { result } = readProbe(lib, `
    if (${first === "deferred"}) process.env.ORE_SEARCH_LATER = "1";
    let replaced = false;
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (!replaced && p === ${JSON.stringify(note)}) {
        replaced = true;
        fs.copyFileSync(${JSON.stringify(other.docPath)}, ${JSON.stringify(item.docPath)});
      }
      return stat(p, ...args);
    }}));
    const { withIndex } = await import(core + "db.ts");
    const hits = () => withIndex(lib, undefined, i => i.search("Tangerine").map(h => [h.kind, h.item]).sort());
    hits();
    if (${removed}) fs.rmSync(${JSON.stringify(item.dir)}, { recursive: true });
    const result = { replaced, current: hits() };
  `);
  const current = removed ? [] : ["annotation", "item", "notes"].map(kind => [kind, other.meta.id]);
  expect(result).toEqual({ replaced: true, current });
});

// F-new-index-blocked-title. The document is readable while the listing of
// its device logs is temporarily unavailable. The logs themselves never change.
for (const replaced of [false, true]) test(`a blocked highlight listing recovers after a source ${replaced ? "replacement" : "rename"}`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  addHighlight(item, { exact: "Town map.", intent: "keep", note: "Amberstone hill." });
  expect(withIndex(lib, undefined, i => i.search("Amberstone").map(h => h.title))).toEqual(["keep: Atlas"]);
  let id = item.meta.id;
  if (replaced) {
    const next = await createItem(await tempLibrary(), { type: "markdown", title: "Hills", body: "Town map." });
    copyFileSync(next.docPath, item.docPath);
    id = next.meta.id;
  } else await renameItem(lib, id, "Hills");
  const { result } = readProbe(lib, `
    const list = fs.readdirSync;
    let busy = true;
    mock.module("node:fs", () => ({ ...fs, readdirSync(p, ...args) {
      if (busy && p === ${JSON.stringify(item.dir)}) throw Object.assign(new Error("Downloading"), { code: "EBUSY" });
      return list(p, ...args);
    }}));
    const { syncIndex, withIndex } = await import(core + "db.ts");
    const scan = syncIndex(lib);
    scan.index.close();
    busy = false;
    const hits = () => withIndex(lib, undefined, i => i.search("Amberstone").map(h => [h.item, h.title]));
    const result = { warnings: scan.report.errors.length, recovered: hits(), again: hits() };
  `);
  const hits = [[id, "keep: Hills"]];
  expect(result).toEqual({ warnings: 1, recovered: hits, again: hits });
});

// F-new-index-copy-offloaded
test("a Finder copy cannot displace the indexed source while its document is downloading", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Forests", body: "Conifers." });
  const copy = item.dir + " copy";
  await setItemPriority(lib, item.meta.id, "P3");
  cpSync(item.dir, copy, { recursive: true });
  writeFileSync(join(copy, "doc.md"), readFileSync(item.docPath, "utf8").replace("priority: P3", "priority: P1"));
  const look = () => withIndex(lib, undefined, i => ({
    priority: i.items().map(r => r.priority),
    results: i.search("Conifers").map(h => h.title),
  }));
  expect(look()).toEqual({ priority: ["P3"], results: ["Forests"] });
  const placeholder = join(item.dir, ".doc.md.icloud");
  renameSync(item.docPath, placeholder);
  expect(look()).toEqual({ priority: ["P3"], results: ["Forests"] });
  renameSync(placeholder, item.docPath);
  expect(look()).toEqual({ priority: ["P3"], results: ["Forests"] });
});

// F2225, F-new-index-upgrade-offload. Earlier hits may outlive both their owner and its file stamps.
test("opening an old index clears orphan notes without forgetting a downloading source", async () => {
  const lib = await tempLibrary();
  const saved = await createItem(lib, { type: "markdown", title: "Forest", body: "Chestnut trees." });
  await setItemPriority(lib, saved.meta.id, "P3");
  const read = () => withIndex(lib, undefined, i => ({
    priority: i.items().map(m => m.priority),
    titles: i.search("Chestnut").map(h => h.title),
    notes: i.notesMatching(["Orphaned"], 10),
    matches: i.search("Orphaned"),
  }));
  const expected: ReturnType<typeof read> = { priority: ["P3"], titles: ["Forest"], notes: [], matches: [] };
  expect(read()).toEqual(expected);
  const old = new Database(paths.index(lib));
  try {
    old.run("update meta set value = '14' where key = 'schema'");
    old.run("insert into fts(kind, ref, item, title, body, chars) values ('notes', 'gone', 'gone', 'Orphaned', 'Old note', '')");
    // A warm index could drop the extra document but leave its note under the surviving id.
    old.run("insert into fts(kind, ref, item, title, body, chars) values ('notes', ?, ?, 'Orphaned', 'Copy only', '')", [saved.meta.id, saved.meta.id]);
  } finally { old.close(); }
  renameSync(saved.docPath, join(saved.dir, ".doc.md.icloud"));
  expect(read()).toEqual(expected);
});

// F-new-index-legacy-note-race. A previous warm scan could duplicate only
// the note and highlight. Their source's own hit is still good while offline.
for (const offline of [false, true]) test(`opening an old index with doubled note and highlight hits (${offline ? "downloading" : "local"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Orange", body: "Citrus." });
  addHighlight(item, { exact: "Citrus.", intent: "keep", note: "Orange season." });
  writeFileSync(join(item.dir, "notes.md"), "Orange tasting.");
  const hits = () => withIndex(lib, undefined, i => i.search("Orange").map(h => h.kind).sort());
  expect(hits()).toEqual(["annotation", "item", "notes"]);
  const old = new Database(paths.index(lib));
  try {
    old.run("update meta set value = '14' where key = 'schema'");
    old.run("insert into fts select * from fts where kind in ('notes','annotation')");
  } finally { old.close(); }
  if (offline) {
    const placeholder = join(item.dir, ".doc.md.icloud");
    renameSync(item.docPath, placeholder);
    expect(hits().filter(kind => kind === "item")).toEqual(["item"]);
    renameSync(placeholder, item.docPath);
  }
  expect(hits()).toEqual(["annotation", "item", "notes"]);
});

// F-new-index-legacy-duplicate. An old initial scan gave both sets of text one source row.
test("opening an old index after removing a duplicate leaves only the surviving document", async () => {
  const lib = await tempLibrary();
  const saved = await createItem(lib, { type: "markdown", title: "Valley", body: "Cypress." });
  const offline = await createItem(lib, { type: "markdown", title: "Mountain", body: "Cypress." });
  const read = () => withIndex(lib, undefined, i => i.search("Cypress").map(h => h.title).sort());
  expect(read()).toEqual(["Mountain", "Valley"]);
  const old = new Database(paths.index(lib));
  try {
    old.run("update meta set value = '14' where key = 'schema'");
    old.run("insert into files values (?, 'doc', 'earlier')", ["items/2026/copy-" + saved.meta.id + "/doc.md"]);
    old.run("insert into fts(kind, ref, item, title, body, chars) values ('item', ?, ?, 'Earlier', 'Cypress', '')", [saved.meta.id, saved.meta.id]);
  } finally { old.close(); }
  renameSync(offline.docPath, join(offline.dir, ".doc.md.icloud"));
  expect(read()).toEqual(["Mountain", "Valley"]);
});

// F-new-index-upgrade-missing-hits. V14 removed hits by a folder name as
// well as by the document ID, but left the other source's file stamps valid.
test("opening an old index with missing hits restores only the lost notes and highlights", async () => {
  const lib = await tempLibrary();
  const atlas = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  const breeze = await createItem(lib, { type: "markdown", title: "Breeze", body: "Town map." });
  const held = await createItem(lib, { type: "markdown", title: "Held", body: "Town map." });
  await setItemPriority(lib, held.meta.id, "P3");
  writeNewCard(lib, { kind: "card", item: held.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Where?", answer: "Town", rubric: [] });
  for (const item of [atlas, breeze, held]) {
    writeFileSync(join(item.dir, "notes.md"), "Amberstone park.");
    addHighlight(item, { exact: "Town map.", intent: "keep", note: "Amberstone park." });
  }
  renameSync(breeze.dir, join(dirname(breeze.dir), "custom-" + atlas.meta.id));
  const read = () => {
    const { index, report } = syncIndex(lib);
    try {
      const hits = index.search("Amberstone").map(h => h.title).sort();
      return { hits, changed: report.changed };
    } finally { index.close(); }
  };
  const { hits } = read();
  expect(hits).toHaveLength(6);
  const old = new Database(paths.index(lib));
  try {
    old.run("update meta set value = '14' where key = 'schema'");
    old.run("delete from fts where kind in ('notes','annotation') and item = ?", [atlas.meta.id]);
  } finally { old.close(); }
  renameSync(held.docPath, join(held.dir, ".doc.md.icloud"));
  expect(dueQueue(lib, new Date(), { newLimit: false }).map(c => c.priority)).toEqual(["P3"]);
  expect(read()).toEqual({ hits, changed: 2 });
  expect(read()).toEqual({ hits, changed: 0 });
});

// F-new-index-upgrade-deleted. V14 trusted both folder suffixes. On a
// deletion it cleared the other source's matches and kept this one.
test("an old index with exchanged folder IDs forgets a single deleted highlight", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  const b = await createItem(lib, { type: "markdown", title: "Bridge", body: "Steel bridge." });
  const moved = join(dirname(a.dir), "atlas-" + b.meta.id);
  renameSync(a.dir, moved);
  renameSync(b.dir, join(dirname(b.dir), "bridge-" + a.meta.id));
  const source = readItemDir(moved);
  const mark = addHighlight(source, { exact: "Town map.", intent: "keep", note: "Amberstone" });
  reviseAnnotation(source, mark, { status: "deleted" });
  const hits = () => withIndex(lib, undefined, i => [i.search("Amberstone"), i.notesMatching(["Amberstone"], 10)]);
  expect(hits()).toEqual([[], []]);
  const old = new Database(paths.index(lib));
  try {
    old.run("update meta set value = '14' where key = 'schema'");
    old.run("insert into fts values ('annotation', ?, ?, 'keep: Atlas', 'Town map. Amberstone', '')", [mark.id, a.meta.id]);
  } finally { old.close(); }
  expect(hits()).toEqual([[], []]);
  expect(hits()).toEqual([[], []]);
});

test("an old index awaiting its first phone search has no missing hits to repair", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  writeFileSync(join(item.dir, "notes.md"), "Amberstone park.");
  addHighlight(item, { exact: "Town map.", intent: "keep", note: "Amberstone park." });
  const { result } = readProbe(lib, `
    process.env.ORE_SEARCH_LATER = "1";
    const { openIndex, syncIndex } = await import(core + "db.ts");
    const old = openIndex(lib);
    old.db.run("update meta set value = '14' where key = 'schema'");
    old.close();
    const { index, report } = syncIndex(lib);
    const result = { changed: report.changed, hits: index.search("Amberstone").map(h => h.kind).sort() };
    index.close();
  `);
  expect(result).toEqual({ changed: 0, hits: ["annotation", "notes"] });
});

// F-new-index-folder-moving. Finder can move the source after the directory
// was listed, even between seeing notes.md and reading its timestamp.
for (const first of ["Review", "Search", "cold search", "note stat"]) test(`the folder moves during the scan (${first})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  await setItemPriority(lib, item.meta.id, "P3");
  writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "Where?", answer: "Town", rubric: [] });
  const note = join(item.dir, "notes.md");
  writeFileSync(note, "Amberstone hill.");
  if (first !== "cold search") syncIndex(lib).index.close();
  const { result } = readProbe(lib, `
    let moved = false;
    const dir = ${JSON.stringify(item.dir)};
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (!moved && p === ${JSON.stringify(first === "note stat" ? note : item.docPath)}) {
        moved = true;
        fs.renameSync(dir, dir + " moved");
        // Make the directory change visible even on a coarse test volume.
        fs.utimesSync(${JSON.stringify(dirname(item.dir))}, 1, 1);
      }
      return stat(p, ...args);
    }}));
    const { dueQueue } = await import(core + "study.ts");
    const { withIndex } = await import(core + "db.ts");
    const queue = () => dueQueue(lib, new Date(), { newLimit: false }).map(c => c.priority);
    const search = () => withIndex(lib, undefined, i => i.search("Amberstone").map(h => h.title));
    const rows = ${first === "Review"} ? { priority: queue(), hits: search() } : { hits: search(), priority: queue() };
    const result = { moved, ...rows };
  `);
  expect(result).toEqual({ moved: true, priority: ["P3"], hits: ["My notes: Atlas"] });
});

// F-new-index-items-offload
test("an items folder placeholder keeps the last known priority and searchable notes", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  await setItemPriority(lib, item.meta.id, "P3");
  writeFileSync(join(item.dir, "notes.md"), "Amberstone hill.");
  const read = () => withIndex(lib, undefined, i => ({ sources: i.items().map(s => s.priority), hits: i.search("Amberstone").map(h => h.title) }));
  const ready = read();
  expect(ready).toEqual({ sources: ["P3"], hits: ["My notes: Atlas"] });
  const away = join(lib.root, "away"), marker = join(lib.root, ".items.icloud");
  renameSync(paths.items(lib), away);
  writeFileSync(marker, "");
  expect(read()).toEqual(ready);
  rmSync(marker);
  renameSync(away, paths.items(lib));
  expect(read()).toEqual(ready);
});

test("a folder moving twice stops the scan without replacing the last complete index", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Atlas", body: "Town map." });
  await setItemPriority(lib, item.meta.id, "P3");
  writeFileSync(join(item.dir, "notes.md"), "Amberstone hill.");
  syncIndex(lib).index.close();
  const { result } = readProbe(lib, `
    let dir = ${JSON.stringify(item.dir)}, moves = 0;
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (moves < 2 && p === dir + "/doc.md") {
        fs.renameSync(dir, dir + " moved");
        dir += " moved";
        moves++;
        fs.utimesSync(${JSON.stringify(dirname(item.dir))}, moves, moves);
      }
      return stat(p, ...args);
    }}));
    const { withIndex, openDb } = await import(core + "db.ts");
    const hits = () => withIndex(lib, undefined, i => i.search("Amberstone").map(h => h.title));
    let stopped;
    try { hits(); } catch (error) { stopped = error.message; }
    const db = openDb(lib);
    const prior = db.query("select priority from sources where indexed = 1").get();
    const note = db.query("select title from fts where kind = 'notes'").get();
    db.close();
    const result = { moves, stopped, prior, note, after: hits() };
  `);
  expect(result).toEqual({
    moves: 2, stopped: expect.stringContaining("source folders are still changing"),
    prior: { priority: "P3" }, note: { title: "My notes: Atlas" }, after: ["My notes: Atlas"],
  });
});
