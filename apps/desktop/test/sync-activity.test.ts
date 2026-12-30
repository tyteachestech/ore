import { expect, test } from "bun:test";
import { join } from "node:path";

// Settings › Ore Cloud with Ore Sync on (F1301): each case renders the rows alone, in its own
// process (fixtures/sync-activity.tsx), since no journey has a signed-in Ore Sync to open them on.
for (const [mode, name] of [
  ["status", "Sync status says when the last whole sync was; Sync now asks once and waits for its answer"],
  ["never", "a device that has never synced whole says so"],
  ["history", "Note history lists each version, previews one read-only, copies it, and says when one is gone"],
  ["signed-in", "Sync status drops the old sign-in request after signing in again (F1304)"],
  ["emptied", "a folder whose files all went offers Put back, and Delete everywhere behind one more step, until sync goes through (F2162)"],
  ["unreadable", "Sync status explains unreadable sync history and recovers on refresh (F1304)"],
  ["signed-out", "signed out, Sync status says to sign in, not to check the connection (F1302)"],
] as const) test(name, async () => {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "fixtures/sync-activity.tsx"), mode], { env: { ...process.env, VITE_PHONE: "0" }, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ code, output: code ? out + err : "" }).toEqual({ code: 0, output: "" });
});

test("iPhone retry reports unreadable history without replacing the saved state (F1304)", async () => {
  const script = `
    import { mock } from "bun:test";
    import { newLibraryKey, recoveryCode } from "../../../packages/core/src/sync/crypto";
    const code = recoveryCode(newLibraryKey());
    const store = new Map([["ore.sync-state", "{"]]);
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const messages = [];
    globalThis.dispatchEvent = e => messages.push(e.detail.text);
    mock.module("@tauri-apps/api/core", () => ({ invoke: async cmd => cmd === "sync_key" ? code : null }));
    const { syncNow, noteHistory } = await import("../src/phone/sync");
    await noteHistory().catch(e => messages.push(e.message));
    await syncNow("test", f => f(), true);
    console.log(JSON.stringify({messages, saved: store.get("ore.sync-state")}));
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: import.meta.dir, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ err, code }).toEqual({ err: "", code: 0 });
  expect(JSON.parse(out)).toEqual({ messages: [expect.stringContaining("Couldn’t read sync history"), expect.stringContaining("Couldn’t read sync history")], saved: "{" });
});
