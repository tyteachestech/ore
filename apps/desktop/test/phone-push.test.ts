import { expect, test } from "bun:test";

// The iPhone telling Ore Sync its push token (src/phone/sync.ts `registerPush`): once iOS has given it, at each
// launch (the server may have let it go); leaving Ore Sync takes it off there, or tries again later when it can't.
// Run in its own process, so the mocks never reach another test.
test("the push token is told once, its id goes with the writes, and leaving takes it off", async () => {
  const script = `
    import { mock } from "bun:test";
    const store = new Map();
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    const calls = [];
    let token = null;
    let asks = 0;
    mock.module("@tauri-apps/api/core", () => ({
      invoke: async (cmd, body, opts) => {
        if (cmd === "push_token") return (++asks >= 2 ? token : null);
        if (cmd === "sync_set_key") return true;
        if (cmd === "sync_call") {
          const h = opts.headers;
          const path = decodeURIComponent(h["x-path"]);
          calls.push(h["x-method"] + " " + path + (body?.length ? " " + new TextDecoder().decode(body) : ""));
          if (offline) throw new Error("offline");
          const reply = new TextEncoder().encode(JSON.stringify({ device: "dev-1" }));
          const out = new Uint8Array(2 + reply.length); out[0] = 0; out[1] = 200; out.set(reply, 2);
          return out.buffer;
        }
        throw new Error("unexpected " + cmd);
      },
    }));
    let offline = false;
    const { registerPush, leaveSync, forgetPush } = await import("./src/phone/sync.ts");
    token = "ab".repeat(32);
    const first = await registerPush(5, 1);
    const again = await registerPush(5, 1);
    token = "cd".repeat(32);
    const changed = await registerPush(5, 1);
    offline = true;
    await leaveSync();
    const kept = store.get("ore.sync-push") ?? null;
    offline = false;
    await forgetPush();
    const none = await (async () => { token = null; return registerPush(2, 1); })();
    console.log(JSON.stringify({ first, again, changed, none, calls, kept, left: store.get("ore.sync-push") ?? null }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  const r = JSON.parse(out);
  expect(r.first).toBe("dev-1");
  expect(r.again).toBe("dev-1");
  expect(r.changed).toBe("dev-1");
  expect(r.none).toBeNull();
  const ab = `POST /sync/devices {"token":"${"ab".repeat(32)}"}`;
  expect(r.calls).toEqual([ab, ab, `POST /sync/devices {"token":"${"cd".repeat(32)}"}`, "DELETE /sync/devices/dev-1", "DELETE /sync/devices/dev-1"]);
  expect(JSON.parse(r.kept)).toEqual({ token: "cd".repeat(32), device: "dev-1" });
  expect(r.left).toBeNull();
});
