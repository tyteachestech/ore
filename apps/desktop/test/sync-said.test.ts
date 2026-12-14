// What Ore Sync says after each sync, on the Mac and the iPhone (src/sync-said.ts).
import { expect, test } from "bun:test";
import { syncProblem, syncTeller } from "../src/sync-said";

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

// Tyler, 2026-12-14 (D-new-offline-sync-quiet): being offline is ordinary and loses nothing, so it is no toast.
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
