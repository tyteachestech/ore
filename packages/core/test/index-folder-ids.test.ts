import { expect, test } from "bun:test";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { syncIndex } from "../src/db";
import { paths } from "../src/library";
import { createItem } from "../src/items";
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
