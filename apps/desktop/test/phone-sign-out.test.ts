import { expect, test } from "bun:test";

// Signing out on the iPhone (src/phone/sync.ts): this phone comes off Ore Sync's silent push while the session
// that can take it off is still held; signed in again, it is told to the push at once. Run in its own process, so
// the mocks never reach another test.
test("signing out on the iPhone takes it off the silent push first; signing in again puts it back (F1298)", async () => {
  const script = `
    import { mock } from "bun:test";
    const store = new Map([["ore.sync-push", JSON.stringify({ token: "ab", device: "dev1" })]]);
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
    const calls = [];
    const answer = (status, body) => { const b = new TextEncoder().encode(JSON.stringify(body)); const out = new Uint8Array(b.length + 2); out[0] = status >> 8; out[1] = status & 255; out.set(b, 2); return out.buffer; };
    mock.module("@tauri-apps/api/core", () => ({
      isTauri: () => true,
      invoke: async (cmd, _body, opts) => {
        if (cmd === "sync_key") return "a-code";
        if (cmd === "push_token") return "ab";
        if (cmd === "sync_call") {
          const h = opts.headers;
          calls.push(h["x-method"] + " " + decodeURIComponent(h["x-path"]));
          return answer(200, h["x-method"] === "POST" ? { device: "dev2" } : { removed: true });
        }
        return null;
      },
    }));
    const { signOutHere, signedInHere } = await import("./src/phone/sync.ts");
    await signOutHere(async () => void calls.push("sign out"));
    const out = { calls: [...calls], kept: store.has("ore.sync-push") };
    await signedInHere();
    console.log(JSON.stringify({ out, calls, now: store.get("ore.sync-push") }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  const r = JSON.parse(out);
  expect(r.out).toEqual({ calls: ["DELETE /sync/devices/dev1", "sign out"], kept: false });
  expect(r.calls.slice(2)).toEqual(["POST /sync/devices"]);
  expect(JSON.parse(r.now)).toEqual({ token: "ab", device: "dev2" });
});

test("a sign-out still waiting on the network can't undo the sign-in after it (F-new-sign-out-undoes-sign-in)", async () => {
  const script = `
    import { mock } from "bun:test";
    const store = new Map([["ore.sync-push", JSON.stringify({ token: "ab", device: "dev1" })]]);
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
    const calls = [];
    const answer = (status, body) => { const b = new TextEncoder().encode(JSON.stringify(body)); const out = new Uint8Array(b.length + 2); out[0] = status >> 8; out[1] = status & 255; out.set(b, 2); return out.buffer; };
    mock.module("@tauri-apps/api/core", () => ({
      isTauri: () => true,
      invoke: async (cmd, _body, opts) => {
        if (cmd === "sync_key") return "a-code";
        if (cmd === "push_token") return "ab";
        if (cmd === "sync_call") {
          const m = opts.headers["x-method"];
          if (m === "DELETE") await new Promise((r) => setTimeout(r, 300));
          calls.push(m);
          // The server knows the token, so the phone gets its old id back.
          return answer(200, m === "POST" ? { device: "dev1" } : { removed: true });
        }
        return null;
      },
    }));
    const { signOutHere, signedInHere } = await import("./src/phone/sync.ts");
    await signOutHere(async () => {}, 50);
    await signedInHere();
    await new Promise((r) => setTimeout(r, 500));
    console.log(JSON.stringify({ calls, now: store.get("ore.sync-push") }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ err, code }).toEqual({ err: "", code: 0 });
  const r = JSON.parse(out);
  // Taken off first, then put back: the phone ends on the list with its mark.
  expect(r.calls).toEqual(["DELETE", "POST"]);
  expect(JSON.parse(r.now)).toEqual({ token: "ab", device: "dev1" });
});

test("Sign out on a network that never answers still signs out after a moment, not after the call's two minutes", async () => {
  const script = `
    import { mock } from "bun:test";
    const store = new Map([["ore.sync-push", JSON.stringify({ token: "ab", device: "dev1" })]]);
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
    mock.module("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: (cmd) => (cmd === "sync_call" ? new Promise(() => {}) : Promise.resolve(null)) }));
    const { signOutHere } = await import("./src/phone/sync.ts");
    const t0 = Date.now();
    let out = false;
    await Promise.race([signOutHere(async () => void (out = true), 50), new Promise((r) => setTimeout(r, 1500))]);
    console.log(JSON.stringify({ out, quick: Date.now() - t0 < 1000, kept: store.has("ore.sync-push") }));
    process.exit(0);
  `;
  const p = Bun.spawn([process.execPath, "-e", script], { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect({ err, code }).toEqual({ err: "", code: 0 });
  // The mark stays, so the next launch or sign-in knows this phone is still on the list.
  expect(JSON.parse(out)).toEqual({ out: true, quick: true, kept: true });
});
