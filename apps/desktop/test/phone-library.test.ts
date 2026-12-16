import { expect, test } from "bun:test";

// A fresh page and the real disk queue. No Keychain, session, push token or network.
async function phone(scenario: string) {
  const script = `
    import { mock } from "bun:test";
    const store = new Map([["ore.sync-state", "keep me"]]);
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
    const calls = [];
    let accepts = true, full = false;
    const { recoveryCode, keysFrom, fileId, seal } = await import("../../packages/core/src/sync/crypto.ts");
    const raw = new Uint8Array(32);
    let remote;
    const invoke = async (cmd, args, opts) => {
      if (cmd === "sync_key") return recoveryCode(raw);
      if (cmd === "sync_call") {
        const body = await remote(decodeURIComponent(opts.headers["x-path"]));
        return new Uint8Array([0, 200, ...body]).buffer;
      }
      if (cmd === "library_scan") return { files: [], waiting: [] };
      if (cmd === "library_apply") {
        if (full) throw new Error("out of space");
        calls.push(args.ops[0][1]);
        return [];
      }
      if (cmd === "sync_set_key") {
        calls.push(args.code ? "on" : "off");
        return accepts;
      }
      throw new Error("unexpected " + cmd);
    };
    mock.module("@tauri-apps/api/core", () => ({ invoke }));
    const { mountDisk, writeFileSync } = await import("./src/phone/fs.ts");
    await mountDisk("/lib", "/folder", invoke, { local: true, syncing: true });
    const { leaveSync, joinSync, syncNow } = await import("./src/phone/sync.ts");
    const run = () => syncNow("/lib", f => f());
    globalThis.dispatchEvent = () => true;
    const stop = () => leaveSync().then(() => true, () => false);
    const state = () => store.get("ore.sync-state");
    ${scenario}
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  return JSON.parse(out);
}

test("turning Ore Sync off never forgets sync history or restarts if the phone refused the change", async () => {
  const out = await phone(`
    accepts = false;
    console.log(JSON.stringify({ stopped: await stop(), state: state() }));
  `);
  expect(out).toEqual({ stopped: false, state: "keep me" });
});

test("a local edit must reach disk before turning off Ore Sync can restart the phone app", async () => {
  const out = await phone(`
    full = true;
    writeFileSync("/lib/skills/one/notes.md", "My offline edit");
    const stopped = await stop(), held = state();
    full = false;
    console.log(JSON.stringify({ stopped, held, retried: await stop(), calls }));
  `);
  expect(out).toEqual({ stopped: false, held: "keep me", retried: true, calls: ["My offline edit", "off"] });
});

test("a phone cannot record a completed sync if the pulled file never reached disk", async () => {
  const out = await phone(`
    store.clear();
    const path = "items/my-file/doc.md";
    const keys = await keysFrom(raw), id = await fileId(keys, path);
    const bytes = new TextEncoder().encode("Shared offline");
    const blob = await seal(keys, id, path, bytes);
    const entry = { id, seq: 1, version: 1, size: blob.length, blob: "only" };
    remote = path => path === "/sync/blobs/only" ? blob : new TextEncoder().encode(JSON.stringify({ seq: 1, entries: [entry] }));
    full = true;
    const first = await run(), held = state() ?? null;
    full = false;
    await run();
    console.log(JSON.stringify({ first, held, calls, saved: JSON.parse(state()).seq }));
  `);
  expect(out).toEqual({ first: null, held: null, calls: ["Shared offline"], saved: 1 });
});

test("a sync response that arrives after turning sync off cannot restore old history or write a file", async () => {
  const out = await phone(`
    store.clear();
    const path = "items/late/doc.md";
    const keys = await keysFrom(raw), id = await fileId(keys, path);
    const blob = await seal(keys, id, path, new TextEncoder().encode("Late"));
    const entry = { id, seq: 1, version: 1, size: blob.length, blob: "only" };
    const requested = Promise.withResolvers(), pending = Promise.withResolvers();
    remote = async path => {
      if (path === "/sync/blobs/only") return blob;
      requested.resolve();
      await pending.promise;
      return new TextEncoder().encode(JSON.stringify({ seq: 1, entries: [entry] }));
    };
    const running = run();
    await requested.promise;
    const stopped = await stop();
    pending.resolve();
    await running;
    console.log(JSON.stringify({ stopped, calls, state: state() ?? null }));
  `);
  expect(out).toEqual({ stopped: true, calls: ["off"], state: null });
});
