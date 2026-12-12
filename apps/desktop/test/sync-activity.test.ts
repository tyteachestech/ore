import { expect, test } from "bun:test";
import { join } from "node:path";

// Settings › Ore Cloud with Ore Sync on (F-new-sync-rows-untested): each case renders the rows alone, in its own
// process (fixtures/sync-activity.tsx), since no journey has a signed-in Ore Sync to open them on.
for (const [mode, name] of [
  ["status", "Sync status says when the last whole sync was; Sync now asks once and waits for its answer"],
  ["never", "a device that has never synced whole says so"],
  ["history", "Note history lists each version, previews one read-only, copies it, and says when one is gone"],
  ["signed-out", "signed out, Sync status says to sign in, not to check the connection (F-new-sync-history-signed-out)"],
] as const) test(name, async () => {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "fixtures/sync-activity.tsx"), mode], { env: { ...process.env, VITE_PHONE: "0" }, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ code, output: code ? out + err : "" }).toEqual({ code: 0, output: "" });
});
