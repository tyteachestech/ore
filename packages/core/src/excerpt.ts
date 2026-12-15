import { closeSync, openSync, readSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter.ts";
import { isUlid } from "./ids.ts";
import type { ItemMeta } from "./items.ts";
import type { Library } from "./library.ts";
import { passageText } from "./text-map.ts";

/** The path from a list row already names the right copy, even in a renamed folder. Previewing it
 *  needn't walk the library, refresh its index, anchor highlights or read the rest of a long book. */
export function sourceExcerpt(lib: Library, path: string) {
  if (!/^items\/[^./][^/]*\/[^./][^/]*\/doc\.md$/.test(path)) return;
  try {
    const file = join(realpathSync(lib.root), path);
    if (realpathSync(file) !== file || !statSync(file).isFile()) return;
    const bytes = new Uint8Array(32 * 1024);
    const fd = openSync(file, "r");
    let count: number;
    try {
      count = readSync(fd, bytes, 0, bytes.length, 0);
    } finally {
      closeSync(fd);
    }
    const { data, body } = parseFrontmatter<ItemMeta>(new TextDecoder().decode(bytes.subarray(0, count), { stream: count === bytes.length }));
    if (!isUlid(data.id) || data.preview || data.archived_at) return;
    const opening = body.slice(0, 8192).replace(/^ {0,3}#{1,6}[ \t]+.*$/gm, "");
    for (const block of opening.split(/\n[ \t]*\n/)) {
      const text = passageText(block);
      if (!text) continue;
      const chars = Array.from(text);
      return { id: data.id, text: chars.length <= 360 ? text : chars.slice(0, 360).join("") + "…" };
    }
  } catch {
    // A source may be moving, unavailable on this device or have a header longer than the preview.
  }
}
