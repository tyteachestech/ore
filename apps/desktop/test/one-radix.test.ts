import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Radix keeps "which layer is on top" and "which focus trap is live" in a module's own list. Two installed copies of
// that module are two lists: a menu opened over Settings pauses a trap in its copy while Settings' trap, in the other,
// pulls the keys straight back (F1112's journey failed this way for a week of dependency updates: the menus moved to
// focus-scope 1.3.4, Ore's own import and the ⌘K palette's dialog stayed on 1.3.1). A bump that splits one fails here,
// in seconds, and says which: move the stragglers too (an `overrides` entry for one a dependency brings).
test("one copy of each Radix part that keeps a list: focus traps, layers, portals' guards (F-new-two-radix-copies)", () => {
  const lock = readFileSync(join(import.meta.dir, "../../../bun.lock"), "utf8");
  for (const part of ["react-focus-scope", "react-dismissable-layer", "react-focus-guards"]) {
    const versions = [...new Set([...lock.matchAll(new RegExp(`"@radix-ui/${part}@(\\d[^"]*)"`, "g"))].map((m) => m[1]))];
    expect({ part, versions }).toEqual({ part, versions: [versions[0]!] });
  }
});
