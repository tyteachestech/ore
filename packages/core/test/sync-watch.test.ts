// The Mac's folder watch for Ore Sync (packages/core/src/sync/watch.ts): a change to a synced file asks for one sync
// once the folder is quiet; what never syncs (.index, .ore, .git, a write midway, iCloud's stand-ins) asks for none.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { watchLibrary, worthSyncing } from "../src/sync/watch.ts";

const QUIET = 150;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let root = "";
let stop = () => {};
afterEach(() => {
  stop();
  rmSync(root, { recursive: true, force: true });
});

function watched() {
  root = mkdtempSync(join(tmpdir(), "ore-watch-"));
  for (const d of [".index", ".ore", ".git", "items/a"]) mkdirSync(join(root, d), { recursive: true });
  const asked: number[] = [];
  stop = watchLibrary(root, () => asked.push(Date.now()), QUIET);
  return asked;
}

test("a burst of writes to synced files asks for one sync, once the folder is quiet", async () => {
  const asked = watched();
  await wait(50);
  writeFileSync(join(root, "items/a/doc.md"), "one");
  await wait(40);
  writeFileSync(join(root, "items/a/notes.md"), "two");
  mkdirSync(join(root, "items/b"));
  writeFileSync(join(root, "items/b/doc.md"), "a new folder's file");
  await wait(QUIET / 2);
  expect(asked.length).toBe(0);
  await wait(QUIET * 2);
  expect(asked.length).toBe(1);
});

test("what never syncs asks for nothing", async () => {
  const asked = watched();
  await wait(50);
  writeFileSync(join(root, ".index/ore.sqlite"), "x");
  writeFileSync(join(root, ".ore/lock"), "x");
  writeFileSync(join(root, ".git/HEAD"), "x");
  writeFileSync(join(root, "items/a/.doc.md.tmp"), "midway");
  writeFileSync(join(root, "items/a/.doc.md.icloud"), "stand-in");
  writeFileSync(join(root, ".DS_Store"), "x");
  await wait(QUIET * 3);
  expect(asked.length).toBe(0);
});

test("stopped, it asks for nothing more", async () => {
  const asked = watched();
  await wait(50);
  stop();
  writeFileSync(join(root, "items/a/doc.md"), "after");
  await wait(QUIET * 3);
  expect(asked.length).toBe(0);
});

test("a name the system gives whole is read from the library's own path, or its path with links resolved", () => {
  expect(worthSyncing("/Users/t/Ore", "/Users/t/Ore/items/a/doc.md")).toBe(true);
  expect(worthSyncing("/Users/t/Ore", "/Users/t/Ore/.git/objects/ab")).toBe(false);
  expect(worthSyncing("/Users/t/Ore", "/private/real/Ore/.index/ore.sqlite", "/private/real/Ore")).toBe(false);
  expect(worthSyncing("/Users/t/Ore", "/private/real/Ore/notes.md", "/private/real/Ore")).toBe(true);
  expect(worthSyncing("/Users/t/Ore", "/elsewhere/x.md")).toBe(false);
  expect(worthSyncing("/Users/t/Ore", null)).toBe(true);
});
