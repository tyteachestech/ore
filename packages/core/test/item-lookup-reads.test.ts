import { expect, test } from "bun:test";
import { cpSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addHighlight } from "../src/annotations.ts";
import { sourceCatalog } from "../src/catalog.ts";
import { createItem, findItem, findItemDir, itemsForChange, listItems } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";
import { readProbe } from "./helpers/read-probe.ts";

for (const operation of ["notes", "directory"]) test(`${operation} lookup checks only matching source documents`, async () => {
  const lib = await tempLibrary();
  const target = await createItem(lib, { type: "snippet", title: "Target", body: "A thought." });
  const other = await createItem(lib, { type: "snippet", title: "Other", body: "Another thought." });
  const probe = readProbe(lib, operation === "notes" ? `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.notes.run([${JSON.stringify(target.meta.id)}], { set: "My note" })).data;
  ` : `
    const { findItemDir } = await import(core + "items.ts");
    active = true;
    const result = findItemDir(lib, ${JSON.stringify(target.meta.id.toLowerCase())});
  `);
  expect(probe.checks.filter((p) => p === other.docPath)).toEqual([]);
  expect(probe.checks.filter((p) => p.endsWith("/doc.md")).every((p) => p === target.docPath)).toBe(true);
  if (operation === "directory") {
    expect(probe.result).toBe(target.dir);
    expect(probe.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([]);
  }
});

test("filtered lookup keeps copy selection, prefix ambiguity, empty folders and renamed fallbacks", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "snippet", title: "First", body: "A thought." });
  const b = await createItem(lib, { type: "snippet", title: "Second", body: "Another thought." });
  mkdirSync(join(dirname(a.dir), `empty-${a.meta.id}`));
  expect(findItem(lib, a.meta.id).dir).toBe(a.dir);
  cpSync(a.dir, join(dirname(a.dir), `copy-${a.meta.id}`), { recursive: true });
  const listed = listItems(lib).find((i) => i.meta.id === a.meta.id)!;
  expect(findItem(lib, a.meta.id).dir).toBe(listed.dir);
  expect(findItemDir(lib, a.meta.id)).toBe(listed.dir);
  expect(findItem(lib, a.meta.id.slice(-8)).dir).toBe(listed.dir);
  expect(() => findItem(lib, a.meta.id.slice(0, 2))).toThrow(/matches.*items/);
  const renamed = join(dirname(b.dir), "My renamed source");
  renameSync(b.dir, renamed);
  expect(findItem(lib, b.meta.id).dir).toBe(renamed);
  expect(findItemDir(lib, b.meta.id)).toBe(renamed);
});

test("a cold list, review folder and filing receipt cannot use a copy in place of a blocked year", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "First", body: "A thought." });
  const year = dirname(a.dir);
  const copy = join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir));
  cpSync(a.dir, copy, { recursive: true });
  renameSync(year, join(dirname(year), "." + basename(year) + ".icloud"));
  const rows = sourceCatalog(lib);
  const id = a.meta.id;
  expect(rows.filter(row => !row.unavailable)).toEqual([]);
  expect(() => findItemDir(lib, id)).toThrow(/iCloud.*Finder/);
  expect(() => itemsForChange(lib, new Set([id]))).toThrow(/iCloud.*Finder/);
});

test("a renamed article stays usable beside unrelated damage and an unavailable year", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "First", body: "A thought." });
  const year = dirname(a.dir);
  const renamed = join(year, "Chapter 2");
  renameSync(a.dir, renamed);
  mkdirSync(join(dirname(year), ".2001.icloud"));
  const other = join(year, "Other");
  mkdirSync(other);
  writeFileSync(join(other, "doc.md"), "---\ntitle: [\n---\n");
  expect(findItem(lib, a.meta.id).dir).toBe(renamed);
  expect(itemsForChange(lib, new Set([a.meta.id]))[0]!.dir).toBe(renamed);
  expect(sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir)).toEqual([renamed]);
});

for (const warm of [true, false]) test(`the name Chapter 2 does not make it a copy of another source (${warm ? "listed" : "cold"})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const b = await createItem(lib, { type: "article", title: "Two", body: "Another thought." });
  const first = join(dirname(a.dir), "Chapter"), second = first + " 2";
  if (!warm) addHighlight(a, { exact: a.body, intent: "keep" });
  renameSync(a.dir, first);
  renameSync(b.dir, second);
  if (warm) expect(sourceCatalog(lib)).toHaveLength(2);
  renameSync(join(first, "doc.md"), join(first, ".doc.md.icloud"));
  expect(findItem(lib, b.meta.id).dir).toBe(second);
  expect(itemsForChange(lib, new Set([b.meta.id]))[0]?.dir).toBe(second);
  expect(sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir)).toEqual([second]);
});

test("a damaged original cannot be replaced by the same folder name in another year on a cold start", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const year = dirname(a.dir);
  cpSync(a.dir, join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir)), { recursive: true });
  writeFileSync(a.docPath, "---\ntitle: [\n---\n");
  expect(() => findItem(lib, a.meta.id, { readOnly: true })).toThrow(/doc.md/);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
});
