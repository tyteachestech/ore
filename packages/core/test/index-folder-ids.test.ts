import { expect, test } from "bun:test";
import { copyFileSync, cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { syncIndex } from "../src/db";
import { paths } from "../src/library";
import { dueQueue } from "../src/study";
import { addHighlight } from "../src/annotations";
import { createItem, setItemArchived } from "../src/items";
import type { Library } from "../src/library";
import { tempLibrary } from "./helpers";

// The index matches a source folder to its source by the id its name ends in (second review of #860).
const search = (lib: Library, q: string) => { const { index } = syncIndex(lib); try { return index.search(q); } finally { index.close(); } };
const queued = (lib: Library) => { const { index } = syncIndex(lib); try { return index.items().map((i) => i.id); } finally { index.close(); } };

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
  writeFileSync(old.docPath, readFileSync(other.docPath, "utf8"));
  dueQueue(lib);
  rmSync(old.dir, { recursive: true });
  expect(search(lib, "Pangolin")).toEqual([]);
});
