import { expect, test } from "bun:test";
import { copyFileSync, cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { syncIndex, withIndex } from "../src/db";
import { cachedCatalog, sourceCatalog } from "../src/catalog";
import { readProbe } from "./helpers/read-probe";
import { paths } from "../src/library";
import { retrieve } from "../src/ai/ask";
import { dueQueue } from "../src/study";
import { addHighlight } from "../src/annotations";
import { createItem, setItemArchived } from "../src/items";
import type { Library } from "../src/library";
import { tempLibrary } from "./helpers";

// The index matches a source folder to its source by the id its name ends in (second review of #860).
const search = (lib: Library, q: string) => withIndex(lib, undefined, (i) => i.search(q));
const queued = (lib: Library) => withIndex(lib, undefined, (i) => i.items().map((x) => x.id));

test("F2221: removing one of two folders ending in the same source id keeps the other in the queue and search", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Capybara notes", body: "Large rodents." });
  // The same source in another year's folder, as a restore or a sync from another device can leave it.
  const twin = join(paths.items(lib), "2019", "capybara-notes-" + a.meta.id);
  mkdirSync(dirname(twin), { recursive: true });
  cpSync(a.dir, twin, { recursive: true });
  expect(queued(lib)).toEqual([a.meta.id]);
  rmSync(twin, { recursive: true });
  expect(queued(lib)).toEqual([a.meta.id]);
  expect(search(lib, "Capybara").filter((h) => h.kind === "item").map((h) => h.ref)).toEqual([a.meta.id]);
  // And on every later sync, though the surviving doc.md never changed.
  expect(queued(lib)).toEqual([a.meta.id]);
});

test("F2221: a source held by another source's folder stays when the folder named after it goes", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Axolotl notes", body: "Gills outside." });
  const b = await createItem(lib, { type: "markdown", title: "Bonobo notes", body: "Close cousins." });
  const c = await createItem(lib, { type: "markdown", title: "Cassowary notes", body: "Big birds." });
  const d = await createItem(lib, { type: "markdown", title: "Dugong notes", body: "Sea grass." });
  // Each document sits in the next one's folder: C's in D's, A's in C's, B's in A's. Then the folder named after A goes.
  copyFileSync(c.docPath, d.docPath);
  copyFileSync(a.docPath, c.docPath);
  renameSync(b.docPath, a.docPath);
  rmSync(b.dir, { recursive: true });
  expect(queued(lib).sort()).toEqual([a.meta.id, b.meta.id, c.meta.id].sort());
  // C's folder can't be read as the first folder goes (iCloud, EBUSY): what it holds stays all the same.
  rmSync(a.dir, { recursive: true });
  expect(readProbe(lib, `
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (String(p) === ${JSON.stringify(c.docPath)}) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" });
      return stat(p, ...args);
    } }));
    const { syncIndex } = await import(core + "db.ts");
    const { index, report } = syncIndex(lib);
    index.close();
    const result = report.errors.length;
  `).result).toBe(1);
  expect(queued(lib).sort()).toEqual([a.meta.id, c.meta.id].sort());
  for (const [q, id] of [["Axolotl", a.meta.id], ["Cassowary", c.meta.id]] as const) expect(search(lib, q).map((h) => h.ref)).toEqual([id]);
});

test("F2221: sources each held by the next one's folder stay when the first folder goes", async () => {
  const lib = await tempLibrary();
  const [a, b, c, d] = await Promise.all(["Axolotl", "Bonobo", "Cassowary", "Dugong"].map((title) => createItem(lib, { type: "markdown", title, body: "A note." })));
  copyFileSync(c!.docPath, d!.docPath);
  copyFileSync(a!.docPath, c!.docPath);
  renameSync(b!.docPath, a!.docPath);
  rmSync(b!.dir, { recursive: true });
  syncIndex(lib).index.close();
  rmSync(a!.dir, { recursive: true });
  expect(queued(lib).sort()).toEqual([a!.meta.id, c!.meta.id].sort());
});

test("F2221: a document moved into another folder keeps its source when its old folder goes", async () => {
  const lib = await tempLibrary();
  const [a, b, c, d] = await Promise.all(["Axolotl", "Bonobo", "Cassowary", "Dugong"].map((title) => createItem(lib, { type: "markdown", title, body: "A note." })));
  copyFileSync(c!.docPath, b!.docPath);
  copyFileSync(d!.docPath, c!.docPath);
  rmSync(d!.dir, { recursive: true });
  syncIndex(lib).index.close();
  copyFileSync(b!.docPath, a!.docPath);
  rmSync(b!.dir, { recursive: true });
  expect(queued(lib).sort()).toEqual([c!.meta.id, d!.meta.id].sort());
});

test("F2224: two documents swapped by hand, then put back, each show once in search", async () => {
  const lib = await tempLibrary();
  const [a, b] = await Promise.all(["Axolotl", "Bonobo"].map((title) => createItem(lib, { type: "markdown", title, body: "A note." })));
  for (let i = 0; i < 2; i++) {
    const [x, y] = [readFileSync(a!.docPath, "utf8"), readFileSync(b!.docPath, "utf8")];
    writeFileSync(a!.docPath, y);
    writeFileSync(b!.docPath, x);
    syncIndex(lib).index.close();
  }
  for (const x of [a!, b!]) expect(search(lib, x.meta.title).map((h) => h.ref)).toEqual([x.meta.id]);
});

test("F2221: a review opened after one of two copies goes leaves the other's notes and highlights for search", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Capybara notes", body: "Large rodents." });
  addHighlight(a, { exact: "Large rodents.", intent: "question", note: "Capybara size?" });
  writeFileSync(join(a.dir, "notes.md"), "Capybara notes.");
  const twin = join(paths.items(lib), "2019", "capybara-notes-" + a.meta.id);
  mkdirSync(dirname(twin), { recursive: true });
  cpSync(a.dir, twin, { recursive: true });
  syncIndex(lib).index.close();
  rmSync(twin, { recursive: true });
  dueQueue(lib);
  expect(search(lib, "Capybara").map((h) => h.kind).sort()).toEqual(["annotation", "item", "notes"]);
});

test("F2224: a doc.md moved by hand into another source's folder stays in the index", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Axolotl notes", body: "Gills outside." });
  const b = await createItem(lib, { type: "markdown", title: "Bonobo notes", body: "Close cousins." });
  const elsewhere = await tempLibrary();
  const c = await createItem(elsewhere, { type: "markdown", title: "Cassowary notes", body: "Big birds." });
  syncIndex(lib).index.close();
  // B's doc.md goes into A's folder; B's folder is renamed in Finder and gets a third document.
  copyFileSync(b.docPath, a.docPath);
  const renamed = join(dirname(b.dir), "Renamed in Finder");
  renameSync(b.dir, renamed);
  copyFileSync(c.docPath, join(renamed, "doc.md"));
  expect(queued(lib).sort()).toEqual([b.meta.id, c.meta.id].sort());
  expect(search(lib, "Bonobo").filter((h) => h.kind === "item").map((h) => h.ref)).toEqual([b.meta.id]);
});

test("F2225: a replaced archived document whose folder is then deleted leaves none of its notes or highlights in search", async () => {
  const lib = await tempLibrary();
  const old = await createItem(lib, { type: "markdown", title: "Pangolin facts", body: "Scaly anteaters." });
  addHighlight(old, { exact: "Scaly anteaters.", intent: "question", note: "Pangolin scales?" });
  writeFileSync(join(old.dir, "notes.md"), "Pangolin notes.");
  await setItemArchived(lib, old.meta.id, true);
  syncIndex(lib).index.close();
  const elsewhere = await tempLibrary();
  const other = await createItem(elsewhere, { type: "markdown", title: "Tapir tracks", body: "Long noses." });
  copyFileSync(other.docPath, old.docPath);
  dueQueue(lib);
  rmSync(old.dir, { recursive: true });
  expect(search(lib, "Pangolin")).toEqual([]);
});

// A list walk reads each folder, then saves what it read under the index's lock.
test("F2222: a folder deleted by another process during a list walk is not kept in the saved list", async () => {
  const lib = await tempLibrary();
  await createItem(lib, { type: "markdown", title: "Stays", body: "Kept." });
  const gone = await createItem(lib, { type: "markdown", title: "Deleted meanwhile", body: "Gone." });
  sourceCatalog(lib);
  writeFileSync(gone.docPath, readFileSync(gone.docPath, "utf8") + "\nEdited.");
  // Another process deletes the folder just after this walk has read its doc.md.
  readProbe(lib, `
    let done = false;
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      const out = read(p, ...args);
      if (!done && String(p) === ${JSON.stringify(gone.docPath)}) { done = true; fs.rmSync(${JSON.stringify(gone.dir)}, { recursive: true }); }
      return out;
    } }));
    const { sourceCatalog } = await import(core + "catalog.ts");
    sourceCatalog(lib);
    const result = done;
  `);
  expect(cachedCatalog(lib)?.map((r) => r.meta.title)).toEqual(["Stays"]);
});

test("F2377: a source whose folder was copied beside itself is found once, and read once by Ask your library", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Quagga", body: "A zebra with fewer stripes." });
  writeFileSync(join(a.dir, "notes.md"), "Quagga stripes fade toward the tail.");
  const copy = join(dirname(a.dir), `copy-${basename(a.dir)}`);
  cpSync(a.dir, copy, { recursive: true });
  expect(search(lib, "zebra").map((h) => h.ref)).toEqual([a.meta.id]);
  expect(retrieve(lib, "zebra stripes").map((p) => [p.item, p.from])).toEqual([[a.meta.id, undefined], [a.meta.id, "note"]]);
  // A copy that reads differently has words of its own to find: both are listed.
  const lib2 = await tempLibrary();
  const b = await createItem(lib2, { type: "markdown", title: "Quagga", body: "A zebra with fewer stripes." });
  const other = join(dirname(b.dir), `copy-${basename(b.dir)}`);
  cpSync(b.dir, other, { recursive: true });
  writeFileSync(join(other, "doc.md"), readFileSync(join(other, "doc.md"), "utf8").replace("A zebra with fewer stripes.", "Written in C++, this zebra."));
  expect(search(lib2, "zebra")).toHaveLength(2);
  expect(search(lib2, "c++").map((h) => h.snippet)).toEqual([expect.stringContaining("Written in")]);
});

// F1294: a book's own highlights took every place ⌘K asks for.
test("a folded search gives a source one place, its best match and how many it has, so one with many never hides the others", async () => {
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "A long book", body: Array.from({ length: 30 }, (_, i) => `Quernstone ${i}.`).join(" ") });
  for (let i = 0; i < 30; i++) addHighlight(book, { intent: "card", exact: `Quernstone ${i}.` });
  const essay = await createItem(lib, { type: "article", title: "Essay", body: "A long day at the mill, and then one quernstone among many other things that were lying about there." });
  // Copied in Finder: the same places a second time, which are not more of them.
  cpSync(book.dir, `${book.dir} copy`, { recursive: true });
  const search = (limit: number, one?: { fold?: boolean; only?: string }) => withIndex(lib, undefined, (i) => i.search("quernstone", limit, false, undefined, undefined, one));
  expect(search(20).map((h) => h.item)).not.toContain(essay.meta.id);
  expect(search(20, { fold: true }).map((h) => [h.item, h.matches])).toEqual([[book.meta.id, 31], [essay.meta.id, 1]]);
  const own = search(500, { only: book.meta.id });
  expect(own).toHaveLength(31);
  expect(new Set(own.map((h) => h.item))).toEqual(new Set([book.meta.id]));
  // A highlight is listed under its source's title: that word is the source's one match, not one in every highlight.
  const called = (query: string, one: { fold?: boolean; only?: string }) => withIndex(lib, undefined, (i) => i.search(query, 500, false, undefined, undefined, one));
  expect(called("long book", { fold: true }).map((h) => [h.item, h.matches])).toEqual([[book.meta.id, 1]]);
  // Each says its own passage, not the title they share.
  const passages = called("book quernstone", { only: book.meta.id }).filter((h) => h.kind === "annotation").map((h) => h.snippet);
  expect(passages).toHaveLength(30);
  expect(new Set(passages).size).toBe(30);
});

for (const first of ["search", "Review"]) test(`F-new-moved-doc-reused-folder: a source moved by hand out of a renamed folder keeps its hits when another takes that folder (${first} first)`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Axolotl notes", body: "Gills outside." });
  const b = await createItem(lib, { type: "markdown", title: "Bonobo notes", body: "Close cousins." });
  const c = await createItem(await tempLibrary(), { type: "markdown", title: "Cassowary notes", body: "Big birds." });
  // B's folder was renamed in Finder before Ore last read the library.
  const renamed = join(dirname(b.dir), "Renamed in Finder");
  renameSync(b.dir, renamed);
  writeFileSync(join(renamed, "notes.md"), "Bonobo grooming.");
  const found = (word: string) => search(lib, word).map((h) => [h.kind, h.item ?? h.ref]).sort();
  expect(found("Bonobo")).toEqual([["item", b.meta.id], ["notes", b.meta.id]]);
  // B's doc.md and note go into A's folder, and a third document takes the folder they left.
  renameSync(join(renamed, "doc.md"), a.docPath);
  renameSync(join(renamed, "notes.md"), join(a.dir, "notes.md"));
  copyFileSync(c.docPath, join(renamed, "doc.md"));
  writeFileSync(join(renamed, "notes.md"), "Cassowary casque.");
  if (first === "Review") dueQueue(lib);
  expect(found("Bonobo")).toEqual([["item", b.meta.id], ["notes", b.meta.id]]);
  expect(found("Cassowary")).toEqual([["item", c.meta.id], ["notes", c.meta.id]]);
  expect(found("Axolotl")).toEqual([]);
  expect(queued(lib).sort()).toEqual([b.meta.id, c.meta.id].sort());
});
