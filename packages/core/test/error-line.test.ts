import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errorLine } from "../src/fsutil";

// A library he can't write to (a restored backup, a folder shared read-only, a locked disk): Home's `ore today`
// answered "attempt to write a readonly database", SQLite's words for the index (F-new-readonly-library-words).
test("a library that can't be written says so with the next step, not SQLite's or the system's code", () => {
  const path = join(mkdtempSync(join(tmpdir(), "ore-ro-")), "index.sqlite");
  new Database(path).run("create table t (a)");
  const db = new Database(path, { readonly: true });
  let caught: unknown;
  try {
    db.run("insert into t values (1)");
  } catch (e) {
    caught = e;
  }
  expect(String(caught)).toContain("readonly database");
  expect(errorLine(caught)).toBe("Ore can’t write to your library folder: check its permissions in Finder › Get Info (Sharing & Permissions)");
  // A disk mounted read-only names the file, as a folder without permission does.
  expect(errorLine(Object.assign(new Error("EROFS: read-only file system, open '/Volumes/Old/Ore/cards/a.md'"), { code: "EROFS", path: "/Volumes/Old/Ore/cards/a.md" }))).toBe("Ore can’t write to /Volumes/Old/Ore/cards/a.md: its disk is read-only");
  expect(errorLine(Object.assign(new Error("EACCES: permission denied, open '/x/Ore/cards/a.md.tmp'"), { code: "EACCES", path: "/x/Ore/cards/a.md.tmp" }))).toBe("Ore doesn’t have permission to use /x/Ore/cards: check its permissions in Finder › Get Info (Sharing & Permissions)");
});
