// Ore Sync's Library object as Cloudflare runs it (workerd through `wrangler dev`): its log in the object's own
// SQLite, sealed files in R2, driven by the devices' own sync code. A Worker of the tests' own reaches it without
// a session (test/library-worker/); worker.test.ts checks the real Worker wants one.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Subprocess } from "bun";
import { emptyState, sync, type Device, type Files } from "@ore/core/sync/client";
import { fileId, keysFrom, newLibraryKey } from "@ore/core/sync/crypto";
import { httpRemote } from "@ore/core/sync/http";

const dir = join(import.meta.dir, "..");
const node = !!Bun.which("node");
if (!node) console.warn("library-worker.test.ts skipped: wrangler needs Node.js on PATH");
let dev: Subprocess;
let base = "";
const enc = new TextEncoder();
const dec = new TextDecoder();

describe.skipIf(!node)("Ore Sync's Library in Cloudflare's runtime", () => {
  beforeAll(async () => {
    const free = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
    const port = free.port;
    free.stop(true);
    base = `http://127.0.0.1:${port}`;
    const vars = join(mkdtempSync(join(tmpdir(), "ore-lib-")), ".dev.vars");
    writeFileSync(vars, "");
    const state = mkdtempSync(join(tmpdir(), "ore-lib-state-"));
    dev = Bun.spawn([join(dir, "node_modules/.bin/wrangler"), "dev", "-c", "test/library-worker/wrangler.jsonc", "--ip", "127.0.0.1", "--port", String(port), "--env-file", vars, "--persist-to", state, "--log-level", "error", "--show-interactive-dev-session=false"], { cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdout: "ignore", stderr: "inherit" });
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(`${base}/sync/changes?since=0`)).ok) return;
      } catch {}
      await Bun.sleep(500);
    }
    throw new Error("wrangler dev didn't answer in a minute");
  }, 70_000);

  afterAll(() => dev?.kill());

  const as = (library: string) => ((input: string | URL | Request, init?: RequestInit) => fetch(input, { ...init, headers: { ...init?.headers, "x-library": library } })) as typeof fetch;
  const device = (keys: Awaited<ReturnType<typeof keysFrom>>, library: string, start: Record<string, string> = {}) => {
    const map = new Map<string, Uint8Array>(Object.entries(start).map(([k, v]) => [k, enc.encode(v)]));
    const files: Files = { list: async () => [...map.keys()], read: async (p) => map.get(p) ?? null, write: async (p, b) => void map.set(p, b), remove: async (p) => void map.delete(p), keep: async () => {} };
    const d: Device = { keys, remote: httpRemote(base, "test", as(library)), files, state: emptyState() };
    return { map, d };
  };

  test("two devices edit one note and agree, through the Durable Object's SQLite and R2", async () => {
    const keys = await keysFrom(newLibraryKey());
    const mac = device(keys, "two", { "n.md": "a\nb\nc", "p.bin": "\x00\x01" });
    const phone = device(keys, "two");
    await sync(mac.d);
    await sync(phone.d);
    mac.map.set("n.md", enc.encode("A\nb\nc"));
    phone.map.set("n.md", enc.encode("a\nb\nC"));
    await sync(mac.d);
    expect((await sync(phone.d)).conflicts).toEqual([]);
    await sync(mac.d);
    expect(dec.decode(mac.map.get("n.md")!)).toBe("A\nb\nC");
    expect(dec.decode(phone.map.get("n.md")!)).toBe("A\nb\nC");
    expect(phone.map.get("p.bin")).toEqual(enc.encode("\x00\x01"));
  });

  test("writes of one file at once get versions in order, each one once", async () => {
    const keys = await keysFrom(newLibraryKey());
    const id = await fileId(keys, "x.md");
    const put = (b: number) => fetch(`${base}/sync/files/${id}?base=${b}`, { method: "PUT", body: new Uint8Array(64), headers: { "x-library": "race" } });
    const all = await Promise.all(Array.from({ length: 8 }, () => put(0)));
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409, 409, 409]);
    const log = (await (await fetch(`${base}/sync/changes?since=0`, { headers: { "x-library": "race" } })).json()) as { entries: { version: number }[]; seq: number };
    expect(log.entries.map((e) => e.version)).toEqual([1]);
    expect(log.seq).toBe(1);
  });

  test("libraries are apart: one never sees another's log", async () => {
    const keys = await keysFrom(newLibraryKey());
    await sync(device(keys, "mine", { "a.md": "a" }).d);
    const log = (await (await fetch(`${base}/sync/changes?since=0`, { headers: { "x-library": "someone-else" } })).json()) as { entries: unknown[] };
    expect(log.entries).toEqual([]);
  });

  test("the live line says the log's newest sequence on opening and after each write", async () => {
    const keys = await keysFrom(newLibraryKey());
    const mac = device(keys, "live", { "a.md": "one" });
    const heard: number[] = [];
    const line = new WebSocket(`${base.replace("http", "ws")}/sync/live`, { headers: { "x-library": "live" } } as unknown as string[]);
    line.onmessage = (e) => heard.push((JSON.parse(String(e.data)) as { seq: number }).seq);
    await new Promise((r) => (line.onopen = r));
    for (let i = 0; i < 40 && !heard.length; i++) await Bun.sleep(25);
    await sync(mac.d);
    mac.map.set("a.md", enc.encode("two"));
    await sync(mac.d);
    for (let i = 0; i < 40 && heard.length < 3; i++) await Bun.sleep(25);
    line.close();
    expect(heard).toEqual([0, 1, 2]);
    // Asked for as a plain request, it says how to ask.
    expect((await fetch(`${base}/sync/live`, { headers: { "x-library": "live" } })).status).toBe(426);
  });

  test("an iPhone's push token is kept as a device, the same token as the same one, and it can leave", async () => {
    const at = (path: string, init: RequestInit = {}) => fetch(`${base}${path}`, { ...init, headers: { ...init.headers, "x-library": "push" } });
    const token = "ab".repeat(32);
    const one = (await (await at("/sync/devices", { method: "POST", body: JSON.stringify({ token }) })).json()) as { device: string };
    const two = (await (await at("/sync/devices", { method: "POST", body: JSON.stringify({ token: token.toUpperCase() }) })).json()) as { device: string };
    expect(one.device).toMatch(/^[\w-]{16}$/);
    expect(two.device).toBe(one.device);
    expect((await at("/sync/devices", { method: "POST", body: JSON.stringify({ token: "not hex" }) })).status).toBe(400);
    // F1383: a push token is a few hundred bytes, and no more than that is read.
    expect((await at("/sync/devices", { method: "POST", body: JSON.stringify({ token, pad: "x".repeat(100_000) }) })).status).toBe(413);
    // Its writes name it, and go through as any write does (no push key here: nobody is woken).
    const keys = await keysFrom(newLibraryKey());
    const files: Files = { list: async () => ["a.md"], read: async () => enc.encode("a"), write: async () => {}, remove: async () => {}, keep: async () => {} };
    const d: Device = { keys, remote: httpRemote(base, "test", as("push"), one.device), files, state: emptyState() };
    await sync(d);
    expect(d.state.seq).toBe(1);
    expect((await (await at(`/sync/devices/${one.device}`, { method: "DELETE" })).json()) as unknown).toEqual({ removed: true });
  });
});
