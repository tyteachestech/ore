// A source's folder stands under the year it was captured (items.ts), and the seeds backdate sources after making
// them. Left under this year, they read as moved by hand, and every `ore` call checks each one: on 1 January 2027
// the seeded libraries got 2 to 5 times slower, and CI went red, with no change to Ore.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

export function fileByYear(root: string) {
  const items = join(root, "items");
  for (const year of readdirSync(items).filter((y) => /^\d{4}$/.test(y)))
    for (const folder of readdirSync(join(items, year))) {
      let at: string | undefined;
      try { at = /^captured_at: ["']?(\d{4})-/m.exec(readFileSync(join(items, year, folder, "doc.md"), "utf8"))?.[1]; } catch { /* not a source */ }
      if (!at || at === year) continue;
      mkdirSync(join(items, at), { recursive: true });
      renameSync(join(items, year, folder), join(items, at, folder));
    }
  rmSync(join(root, ".index"), { recursive: true, force: true }); // it named the old folders; the next call makes it again
}
