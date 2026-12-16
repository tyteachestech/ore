import { expect, test } from "bun:test";
import { readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openIndex, syncIndex } from "../src/db.ts";
import { addText } from "../src/ingest/index.ts";
import { paths } from "../src/library.ts";
import { tempLibrary } from "./helpers.ts";

for (const damage of ["junk", "truncated"]) test(`search rebuilds a ${damage} index without changing its source`, async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Index\n\nUniquequartz is preserved.");
  const source = readFileSync(item.docPath, "utf8");
  openIndex(lib).close();
  const path = paths.index(lib);
  writeFileSync(path, damage === "junk" ? "broken cache" : readFileSync(path).subarray(0, 100));
  const index = openIndex(lib);
  try { expect(index.search("Uniquequartz").some(r => r.ref === item.meta.id)).toBe(true); }
  finally { index.close(); }
  expect(readFileSync(item.docPath, "utf8")).toBe(source);
});

// F-new-index-alias
test("a linked library and its real folder share an index and see each other's edits", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Index\n\nUniquequartz is preserved.");
  const link = { root: join((await tempLibrary()).root, "linked-library") };
  symlinkSync(lib.root, link.root, "dir");
  openIndex(lib).close();
  const onLink = syncIndex(link);
  try {
    expect(onLink.report).toEqual({ changed: 0, removed: 0, errors: [] });
    expect(onLink.index.unindexedDocs()).toEqual([]);
    expect(onLink.index.search("Uniquequartz").map((r) => r.ref)).toEqual([item.meta.id]);
  } finally { onLink.index.close(); }
  writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace("Uniquequartz", "Indigomarble"));
  const after = syncIndex(link);
  try { expect(after.report).toEqual({ changed: 1, removed: 0, errors: [] }); }
  finally { after.index.close(); }
  const here = syncIndex(lib);
  try {
    expect(here.report.changed).toBe(0);
    expect(here.index.search("Uniquequartz")).toEqual([]);
    expect(here.index.search("Indigomarble").map((r) => r.ref)).toEqual([item.meta.id]);
  } finally { here.index.close(); }
});
