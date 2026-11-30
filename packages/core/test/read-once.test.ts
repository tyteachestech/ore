import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { createItem, findItem, listItems, readItemDir, setItemStatus } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";

// readItemDir keeps each doc.md's parse while the file is unchanged (F931: the iPhone parsed 1,900 sources'
// frontmatter again on every command).
test("a source read again is the same parse; a save, a hand edit and a patch that changes its copy in place are all seen", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Spacing", body: "# Spacing\n\nText.\n" });
  expect(readItemDir(a.dir).meta).toBe(readItemDir(a.dir).meta);
  await setItemStatus(lib, a.meta.id, "reading");
  expect(findItem(lib, a.meta.id).meta.status).toBe("reading");
  // A hand edit of the same length, at once: the file's time tells it apart.
  writeFileSync(a.docPath, readFileSync(a.docPath, "utf8").replace("title: Spacing", "title: Spacers"));
  expect(listItems(lib)[0]!.meta.title).toBe("Spacers");
  // What a read hands out is never changed by a write's patch, even one that edits its argument.
  const before = readItemDir(a.dir).meta;
  const { updateItemMeta } = await import("../src/items.ts");
  await updateItemMeta(lib, a.meta.id, (m) => (m.skills.push("learning"), m));
  expect(before.skills).toEqual([]);
  expect(findItem(lib, a.meta.id).meta.skills).toEqual(["learning"]);
});
