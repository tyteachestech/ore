// What Ore Sync says after each sync, on the Mac and the iPhone (src/sync-said.ts).
import { expect, test } from "bun:test";
import { syncEmptied, syncProblem, syncTeller } from "../src/sync-said";

test("a refusal or failure is said once while it lasts, and again once it comes back after a good sync", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  const over = { changed: 0, conflicts: [], refused: "Over the free 1 GB." };
  tell(over);
  tell(over);
  tell({ changed: 0, conflicts: [] });
  tell(over);
  tell(new Error("offline"));
  tell(new Error("offline"));
  tell({ changed: 1, conflicts: ["items/a/notes.md"] });
  tell(new Error("offline"));
  expect(said).toEqual([
    "Over the free 1 GB.",
    "Over the free 1 GB.",
    "Ore Sync couldn’t sync: offline",
    "Both devices edited this note. See Note history in Settings › Ore Cloud.",
    "Ore Sync couldn’t sync: offline",
  ]);
});

test("a folder found empty is said once, with where to choose, until a sync goes through (F2162)", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  const gone = { changed: 0, conflicts: [], emptied: [{ folder: "cards", count: 40 }] };
  tell(gone);
  tell(gone);
  expect(said).toEqual(["40 exercises are gone from this device’s library. Sync is paused, so your other devices keep them. Put them back, or delete them everywhere. You can choose in Settings › Ore Cloud."]);
  expect(syncEmptied()).toEqual(gone.emptied);
  tell({ changed: 0, conflicts: [] });
  expect(syncEmptied()).toBeUndefined();
  expect(syncProblem()).toBe("");
  tell(gone);
  expect(said).toHaveLength(2);
  // His answer lost with the line, or another folder found empty too: said again.
  tell(new Error("Can’t reach Ore Cloud. Check your connection."));
  tell(gone);
  tell({ ...gone, emptied: [{ folder: "items", count: 1200 }, ...gone.emptied] });
  expect(said).toHaveLength(4);
  expect(said[3]).toStartWith("1,200 sources and 40 exercises are gone");
});

test("a failure that follows another is said too, so a library that can't be verified is never hidden behind an earlier wait (F2479)", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  for (const m of ["busy", "no library", "busy", "no library"]) tell(new Error(m));
  expect(said).toEqual(["Ore Sync couldn’t sync: busy", "Ore Sync couldn’t sync: no library"]);
  // The same failure names another temporary file each time.
  for (const m of ["open '/a/.Tyler's chart.png.1.tmp'", "open '/a/.Tyler's chart.png.2.tmp'"]) tell(new Error(m));
  expect(said).toHaveLength(3);
  // A sync that is still waiting is no good sync yet.
  tell({ changed: 0, conflicts: [], pending: true });
  tell(new Error("busy"));
  expect(said).toHaveLength(4);
});

test("pending sync is announced once and resets after a completed sync", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (text) => said.push(text));
  const waiting = { changed: 0, conflicts: [], pending: true };
  tell(waiting);
  tell(waiting);
  expect(said).toHaveLength(1);
  tell({ changed: 1, conflicts: [] });
  tell(waiting);
  expect(said).toHaveLength(2);
});

// Tyler, 2026-12-14 (D422): being offline is ordinary and loses nothing, so it is no toast.
test("no way to Ore Cloud says nothing in a toast; Settings still has it, and a failure while online is said", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  tell(new Error("Can’t reach Ore Cloud. Check your connection."));
  expect(said).toEqual([]);
  expect(syncProblem()).toBe("Can’t reach Ore Cloud. Check your connection.");
  tell(new Error("Ore Sync answered 503."));
  expect(said).toEqual(["Ore Sync couldn’t sync: Ore Sync answered 503."]);
  tell({ changed: 0, conflicts: [] });
  expect(syncProblem()).toBe("");
});

test("a copy this device held with no shared history is said once, with where it was set aside (F2163)", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  tell({ changed: 1, conflicts: [], replaced: ["items/a/meta.json"] });
  expect(said).toEqual(["The synced copy of meta.json replaced the one on this Mac. This Mac’s copy is set aside in the library’s .ore/conflicts folder."]);
  said.length = 0;
  tell({ changed: 3, conflicts: [], replaced: ["items/a/meta.json", "items/b/doc.md", "skills.yaml"] });
  expect(said).toEqual(["The synced copies of 3 files replaced the ones on this Mac. This Mac’s copies are set aside in the library’s .ore/conflicts folder."]);
  said.length = 0;
  syncTeller("this iPhone", (t) => said.push(t))({ changed: 1, conflicts: [], replaced: ["n.md"] });
  expect(said).toEqual(["The synced copy of n.md replaced the one on this iPhone. This iPhone’s copy is set aside on this iPhone."]);
});

test("many files changed on both devices are said in one line", () => {
  const said: string[] = [];
  const tell = syncTeller("this Mac", (t) => said.push(t));
  tell({ changed: 4, conflicts: ["cards/a.md", "cards/b.md", "cards/c.md", "cards/d.md"] });
  expect(said).toEqual(["4 files changed on both devices: kept this Mac’s, the others are versions."]);
});
