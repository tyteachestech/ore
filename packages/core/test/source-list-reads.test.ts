import { expect, test } from "bun:test";
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rebuildIndex } from "../src/db";
import { paths } from "../src/library";
import { createItem, renameItem, setItemArchived } from "../src/items";
import type { Library } from "../src/library";
import { tempLibrary } from "./helpers";
import { readProbe } from "./helpers/read-probe";

const listing = (lib: Library, options: object) => readProbe(lib, `
  const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
  active = true;
  const result = (await itemCommands.ls.run([], ${JSON.stringify(options)})).data;
`);

test("the last list is scoped to its library, never scans the sources, and is disposable", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Before", body: "A few words." });
  const cached = { all: true, cached: true };
  expect(listing(lib, cached).result).toBeNull();
  listing(lib, { all: true });
  await renameItem(lib, a.meta.id, "After");
  const last = listing(lib, cached);
  expect(last.result.items).toMatchObject([{ title: "Before" }]);
  expect([...last.reads, ...last.checks].filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
  expect(listing(await tempLibrary(), cached).result).toBeNull();
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  rebuildIndex(lib);
  expect(listing(lib, cached).result).toBeNull();
  writeFileSync(paths.index(lib), "not a database");
  expect(listing(lib, cached).result).toBeNull();
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  rmSync(paths.index(lib));
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  expect(listing(lib, cached).result.items).toMatchObject([{ title: "After" }]);
});

test("one catalog lists active and archived sources across processes and rereads only changed text", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Keep", body: "One two three" });
  const b = await createItem(lib, { type: "markdown", title: "Old", body: "Four five" });
  await setItemArchived(lib, b.meta.id, true);
  const first = listing(lib, { all: true });
  expect(first.result.items.map((i: { title: string }) => i.title).sort()).toEqual(["Keep", "Old"]);
  expect(first.result.items.find((i: { id: string }) => i.id === b.meta.id).archived_at).toBeTruthy();
  expect(first.reads.filter((p) => p.endsWith("/doc.md")).sort()).toEqual([a.docPath, b.docPath].sort());
  const active = listing(lib, {});
  expect(active.result).toMatchObject([{ title: "Keep", words: 3 }]);
  expect(active.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([]);
  await renameItem(lib, b.meta.id, "New");
  const gone = listing(lib, { archived: true });
  expect(gone.result).toMatchObject([{ title: "New" }]);
  expect(gone.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([b.docPath]);
});

test("one unavailable source retains its last title and retry information without hiding its neighbors", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Available", body: "My text." });
  const b = await createItem(lib, { type: "markdown", title: "Waiting", body: "Its text." });
  const waiting = join(b.dir, ".doc.md.icloud");
  listing(lib, { all: true });
  renameSync(b.docPath, waiting);
  const result = listing(lib, { all: true }).result;
  expect(result.items).toMatchObject([{ id: a.meta.id }, { id: b.meta.id, title: "Waiting", unavailable: expect.stringMatching(/iCloud.*Finder/) }]);
  expect(listing(lib, {}).result).toMatchObject([{ id: a.meta.id }]);
  expect(listing(lib, { all: true, cached: true }).result.items).toHaveLength(2);
  rmSync(paths.index(lib));
  expect(listing(lib, { all: true }).result.unavailable).toEqual([expect.stringMatching(/iCloud.*Finder/)]);
  renameSync(waiting, b.docPath);
  const back = listing(lib, { all: true }).result;
  expect(back.items[1].title).toBe("Waiting");
  expect(back.items[1].unavailable).toBeUndefined();
  expect(back.unavailable).toEqual([]);
  const text = readFileSync(b.docPath, "utf8");
  writeFileSync(b.docPath, "---\ntitle: [oops\n---\n");
  expect(listing(lib, { all: true }).result.items[1].unavailable).toContain("doc.md");
  writeFileSync(b.docPath, text);
  expect(listing(lib, { all: true }).result.items[1].unavailable).toBeUndefined();
});

test("a copied index cannot show another library's sources, and direct edits and moves are picked up", async () => {
  const lib = await tempLibrary();
  const other = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "First", body: "My text." });
  listing(lib, { all: true });
  mkdirSync(join(other.root, ".index"), { recursive: true });
  copyFileSync(paths.index(lib), paths.index(other));
  expect(listing(other, { all: true, cached: true }).result).toBeNull();
  expect(listing(other, { all: true }).result.items).toEqual([]);
  writeFileSync(a.docPath, readFileSync(a.docPath, "utf8").replace("First", "Third"));
  expect(listing(lib, {}).result).toMatchObject([{ title: "Third" }]);
  const moved = join(a.dir, "..", "Renamed in Finder");
  renameSync(a.dir, moved);
  writeFileSync(join(moved, "notes.md"), "Making connections.");
  expect(listing(lib, {}).result).toMatchObject([{ title: "Third", dir: moved, has_notes: true }]);
  rmSync(moved, { recursive: true });
  expect(listing(lib, {}).result).toEqual([]);
  expect(listing(lib, { all: true, cached: true }).result.items).toEqual([]);
});

test("F294: targeted listing reads a changed archived row without reading unrelated sources", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "snippet", title: "Archived source", body: "Its text." });
  const b = await createItem(lib, { type: "snippet", title: "Untouched source", body: "Other text." });
  await setItemArchived(lib, a.meta.id, true);
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.ls.run([], { ids: ${JSON.stringify(a.meta.id)} })).data;
  `);
  expect(probe.result.map((i: { id: string }) => i.id)).toEqual([a.meta.id]);
  expect(probe.result[0].archived_at).toBeTruthy();
  expect(probe.reads.filter((p) => p === b.docPath)).toHaveLength(0);
  expect(probe.reads.filter((p) => p === a.docPath)).toHaveLength(1);
});
