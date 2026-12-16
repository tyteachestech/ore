import { expect } from "bun:test";
import { cpSync, readdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { addHighlight, reviseAnnotation } from "../../src/annotations.ts";
import { sourceCatalog } from "../../src/catalog.ts";
import { ulid } from "../../src/ids.ts";
import { createItem, readItemDir } from "../../src/items.ts";
import { tempLibrary } from "../helpers.ts";

/** Only the original receives the second revision. The copy wins the normal
 *  listing order, by path or by having the source ID on its folder. */
export async function copiedQuestion(
  listing: "cold" | "listed" | "both listed",
  copyName: "Earlier" | "capture" | "same ID" = "Earlier",
  originalName: "other ID" | "My book" = "other ID",
) {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
  const mark = addHighlight(item, { exact: "Recall improves", intent: "question" });
  const id = item.meta.id, year = dirname(item.dir);
  const original = join(year, originalName === "other ID" ? "zzz-" + ulid() : originalName);
  const copy = copyName === "capture" ? item.dir : join(year, copyName === "same ID" ? "earlier-" + id : copyName);
  renameSync(item.dir, original);
  if (listing === "listed") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([original]);
  cpSync(original, copy, { recursive: true });
  if (listing === "both listed") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([copy]);
  reviseAnnotation(readItemDir(original), mark, { note: "A newer question." });
  return { lib, id, mark, original, copy };
}

export function offloadQuestion(dir: string) {
  const log = readdirSync(dir).find(file => file.endsWith(".jsonl"))!;
  for (const file of ["doc.md", log]) renameSync(join(dir, file), join(dir, "." + file + ".icloud"));
  return log;
}
