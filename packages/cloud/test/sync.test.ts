// Ore Sync's server (docs/design/ore-sync.md): one library's log behind the routes, driven by the devices' own
// sync code over HTTP. Cloudflare's runtime runs the same routes in library-worker.test.ts.
import { describe, expect, test } from "bun:test";
import { emptyState, sync, type Device, type Files } from "@ore/core/sync/client";
import { fileId, keysFrom, newLibraryKey, seal } from "@ore/core/sync/crypto";
import { httpRemote } from "@ore/core/sync/http";
import type { Sync } from "../src/handler.ts";
import { FILES, GONE, KEEP_DAYS, library, MAX_FILE, OVER_FILES, OVER_ROOM, OVER_ROWS, OVER_WRITES, syncRoute, TOO_BIG, WRITES, type Blobs, type Library } from "../src/library.ts";
import { makeHandler } from "../src/server.ts";
import { sqlite } from "../src/sqlite.ts";
import { testAuth } from "./apple.ts";

const enc = new TextEncoder();
const dec = new TextDecoder();

function memBlobs() {
  const map = new Map<string, Uint8Array>();
  const blobs: Blobs = { put: async (n, b) => void map.set(n, b), get: async (n) => map.get(n) ?? null, remove: async (ns) => ns.forEach((n) => map.delete(n)) };
  return { map, blobs };
}

/** Each person's library on its own database, as each gets a Durable Object of its own on Cloudflare. */
function memSync(opts: Parameters<typeof library>[2] = {}) {
  const libs = new Map<string, { lib: Library; map: Map<string, Uint8Array> }>();
  const of = (person: string) => {
    if (!libs.has(person)) {
      const { map, blobs } = memBlobs();
      libs.set(person, { lib: library(sqlite(":memory:"), blobs, opts), map });
    }
    return libs.get(person)!;
  };
  const s: Sync = { route: (p, req, url) => syncRoute(of(p).lib, req, url), wipe: (p) => of(p).lib.wipe() };
  return { s, of };
}

function memFiles(start: Record<string, string> = {}) {
  const map = new Map<string, Uint8Array>(Object.entries(start).map(([k, v]) => [k, enc.encode(v)]));
  const files: Files = { list: async () => [...map.keys()], read: async (p) => map.get(p) ?? null, write: async (p, b) => void map.set(p, b), remove: async (p) => void map.delete(p), keep: async () => {} };
  return { files, map };
}

async function setup(opts: Parameters<typeof library>[2] = {}) {
  const { auth, as } = testAuth();
  const store = memSync(opts);
  const handle = makeHandler(auth, undefined, undefined, undefined, store.s);
  const go = ((input: string | URL | Request, init?: RequestInit) => handle(new Request(input, init))) as typeof fetch;
  const session = await as();
  const keys = await keysFrom(newLibraryKey());
  const device = (start: Record<string, string> = {}) => {
    const f = memFiles(start);
    const d: Device = { keys, remote: httpRemote("http://x", session, go), files: f.files, state: emptyState() };
    return { ...f, d };
  };
  return { handle, go, session, as, store, keys, device };
}

describe("Ore Sync's routes", () => {
  test("two devices in step through the server, which holds no name or word", async () => {
    const t = await setup();
    const mac = t.device({ "items/a/notes.md": "secret words", "p.png": "\x00\x01" });
    const phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    expect(dec.decode(phone.map.get("items/a/notes.md")!)).toBe("secret words");
    mac.map.set("items/a/notes.md", enc.encode("secret words, more"));
    await sync(mac.d);
    await sync(phone.d);
    expect(dec.decode(phone.map.get("items/a/notes.md")!)).toBe("secret words, more");
    const { map } = t.store.of("apple:001.abc");
    for (const b of map.values()) expect(dec.decode(b)).not.toMatch(/secret|notes|items/);
  });

  test("every Ore Sync route wants a session, and one person never reaches another's library", async () => {
    const t = await setup();
    for (const [path, method] of [["/sync/changes", "GET"], ["/sync/blobs/aaaaaaaaaaaaaaaaaaaaaa", "GET"], [`/sync/files/${"a".repeat(43)}?base=0`, "PUT"]] as const)
      expect((await t.handle(new Request(`http://x${path}`, { method, body: method === "PUT" ? "x" : undefined }))).status).toBe(401);
    const mac = t.device({ "a.md": "mine" });
    await sync(mac.d);
    const blob = [...t.store.of("apple:001.abc").map.keys()][0]!;
    const other = await t.as("002.someone");
    const as2 = (path: string) => t.handle(new Request(`http://x${path}`, { headers: { authorization: `Bearer ${other}` } }));
    expect(await (await as2("/sync/changes?since=0")).json()).toMatchObject({ entries: [], seq: 0 });
    expect((await as2(`/sync/blobs/${blob}`)).status).toBe(404);
  });

  test("a stale base is refused with the current version; bad ids, bases and bodies are refused", async () => {
    const t = await setup();
    const id = await fileId(t.keys, "a.md");
    const put = (base: string, body: Uint8Array | string = new Uint8Array(40), path = `/sync/files/${id}`) =>
      t.handle(new Request(`http://x${path}?base=${base}`, { method: "PUT", body: body as BodyInit, headers: { authorization: `Bearer ${t.session}`, "content-length": String(typeof body === "string" ? body.length : body.byteLength) } }));
    expect((await put("0")).status).toBe(200);
    const stale = await put("0");
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { current: { version: number } }).current.version).toBe(1);
    expect((await put("-1")).status).toBe(400);
    expect((await put("x")).status).toBe(400);
    expect((await put("1", "tiny")).status).toBe(400);
    expect((await put("0", undefined, "/sync/files/short")).status).toBe(400);
    expect((await put("0", undefined, "/sync/files/../../etc")).status).toBe(404);
  });

  test("past 1 GB a change is refused in words and waits; what's synced stays; old versions don't count", async () => {
    const t = await setup({ room: 400 });
    const mac = t.device({ "a.md": "a".repeat(100) });
    await sync(mac.d);
    // Edits keep replacing it: old versions pile up but the library as it stands still fits.
    for (let i = 0; i < 5; i++) {
      mac.map.set("a.md", enc.encode(String(i).repeat(100)));
      expect((await sync(mac.d)).refused).toBeUndefined();
    }
    mac.map.set("big.md", enc.encode("b".repeat(300)));
    expect((await sync(mac.d)).refused).toBe(OVER_ROOM);
    const phone = t.device();
    await sync(phone.d);
    expect([...phone.map.keys()]).toEqual(["a.md"]);
  });

  // F1386: an account can't fill its library's database with files or spend writes without end. Tyler's library
  // (about 1,000 sources) syncs a few thousand files, far under both.
  test("F1386: past its count of files or an hour's writes a change is refused in words, waits on the device and goes later", async () => {
    expect(FILES).toBeGreaterThanOrEqual(100_000);
    expect(WRITES).toBeGreaterThanOrEqual(20_000);
    let clock = 1_000_000;
    const t = await setup({ files: 3, writes: 5, now: () => clock });
    const mac = t.device({ "a.md": "a", "b.md": "b", "c.md": "c" });
    expect((await sync(mac.d)).refused).toBeUndefined();
    mac.map.set("d.md", enc.encode("d"));
    expect((await sync(mac.d)).refused).toBe(OVER_FILES);
    // An edit or a delete of a file it holds still goes.
    mac.map.set("a.md", enc.encode("a2"));
    mac.map.delete("b.md");
    mac.map.delete("d.md");
    expect((await sync(mac.d)).refused).toBeUndefined();
    // Five writes in this hour: the push stops at the next, which waits for the next hour.
    mac.map.set("c.md", enc.encode("c2"));
    mac.map.set("a.md", enc.encode("a3"));
    let asked = 0;
    const put = mac.d.remote.put;
    mac.d.remote.put = (...a) => (asked++, put(...a));
    expect((await sync(mac.d)).refused).toBe(OVER_WRITES);
    expect(asked).toBe(1);
    clock += 3600;
    // A delete made room: a new file fits again.
    mac.map.set("e.md", enc.encode("e"));
    expect((await sync(mac.d)).refused).toBeUndefined();
    // One deleted and made again is a new file too.
    mac.map.set("b.md", enc.encode("b2"));
    expect((await sync(mac.d)).refused).toBe(OVER_FILES);
    const phone = t.device();
    await sync(phone.d);
    expect([...phone.map.keys()].sort()).toEqual(["a.md", "c.md", "e.md"]);
    expect(dec.decode(phone.map.get("c.md")!)).toBe("c2");
  });

  test("F1386: the hour's writes hold through a restart, and writes sent at once can't all pass", async () => {
    const { map, blobs } = memBlobs();
    const db = sqlite(":memory:");
    const opts = { writes: 2, now: () => 1_000_000 };
    const ids = ["a", "b", "c"].map((c) => c.repeat(43));
    const sent = await Promise.all(ids.map((id) => library(db, blobs, opts).put(id, 0, new Uint8Array(40))));
    expect(sent.map((r) => (r.ok ? "taken" : "refused" in r && r.refused))).toEqual(["taken", "taken", OVER_WRITES]);
    expect(map.size).toBe(2);
    expect(await library(db, blobs, opts).put(ids[0]!, 1, null)).toEqual({ ok: false, refused: OVER_WRITES, wait: true });
  });

  test("F1386: deleted files' rows end at twice the files a library may hold", async () => {
    const lib = library(sqlite(":memory:"), memBlobs().blobs, { files: 1 });
    const [a, b, c] = ["a", "b", "c"].map((x) => x.repeat(43)) as [string, string, string];
    for (const id of [a, b]) {
      expect((await lib.put(id, 0, new Uint8Array(40))).ok).toBe(true);
      expect((await lib.put(id, 1, null)).ok).toBe(true);
    }
    expect(await lib.put(c, 0, new Uint8Array(40))).toEqual({ ok: false, refused: OVER_ROWS });
    // A file it knew before can still come back.
    expect((await lib.put(a, 2, new Uint8Array(40))).ok).toBe(true);
  });

  test("two writes of one file racing: the log takes one, the other is told to merge, and no orphan blob is left", async () => {
    const { map, blobs } = memBlobs();
    let release!: () => void;
    let calls = 0;
    // The first write's bytes take a while to land (R2), and the Durable Object lets the second in meanwhile.
    const slow: Blobs = { ...blobs, put: async (n, b) => (++calls === 1 && (await new Promise<void>((r) => (release = r))), blobs.put(n, b)) };
    const lib = library(sqlite(":memory:"), slow);
    const id = "a".repeat(43);
    const first = lib.put(id, 0, new Uint8Array(40));
    const second = await lib.put(id, 0, new Uint8Array(41));
    expect(second.ok && second.entry.version).toBe(1);
    release();
    const lost = await first;
    expect(!lost.ok && "current" in lost && lost.current.version).toBe(1);
    expect(map.size).toBe(1);
    expect(lib.changes(0).entries.map((e) => e.size)).toEqual([41]);
  });

  test("old versions go after 30 days; the newest of each file stays", async () => {
    let now = 1_000_000;
    const t = await setup({ now: () => now });
    const mac = t.device({ "a.md": "v1" });
    await sync(mac.d);
    mac.map.set("a.md", enc.encode("v2"));
    await sync(mac.d);
    const lib = t.store.of("apple:001.abc");
    expect(lib.map.size).toBe(2);
    now += (KEEP_DAYS - 1) * 86400;
    expect(await lib.lib.prune()).toBe(0);
    now += 2 * 86400;
    expect(await lib.lib.prune()).toBe(1);
    expect(lib.map.size).toBe(1);
    const phone = t.device();
    await sync(phone.d);
    expect(dec.decode(phone.map.get("a.md")!)).toBe("v2");
  });

  test("replaced and deleted versions are listed for a restore, newest first, never a file's current one, and only to their owner", async () => {
    let now = 1_000_000;
    const t = await setup({ now: () => now });
    const mac = t.device({ "a.md": "v1", "b.md": "b" });
    await sync(mac.d);
    now += 10;
    mac.map.set("a.md", enc.encode("v2"));
    await sync(mac.d);
    now += 10;
    mac.map.delete("b.md");
    await sync(mac.d);
    const list = await mac.d.remote.versions!();
    expect(list.map((v) => [v.version, v.replaced])).toEqual([[1, 1_000_020], [1, 1_000_010]]);
    expect(list.every((v) => /^[\w-]{43}$/.test(v.id) && v.size > 0)).toBe(true);
    for (const v of list) expect((await mac.d.remote.blob(v.blob)).byteLength).toBe(v.size);
    expect((await t.go("http://x/sync/versions")).status).toBe(401);
    expect((await t.go("http://x/sync/versions", { method: "POST", headers: { authorization: `Bearer ${t.session}` } })).status).toBe(405);
    const other = await t.as("002.someone");
    expect(await (await t.go("http://x/sync/versions", { headers: { authorization: `Bearer ${other}` } })).json()).toEqual({ versions: [] });
  });

  test("deleting the account deletes the library, every version, and a device that syncs after starts it again", async () => {
    const t = await setup();
    const mac = t.device({ "a.md": "a" });
    await sync(mac.d);
    const lib = t.store.of("apple:001.abc");
    expect(lib.map.size).toBe(1);
    expect((await t.handle(new Request("http://x/account", { method: "DELETE", headers: { authorization: `Bearer ${t.session}` } }))).status).toBe(200);
    expect(lib.map.size).toBe(0);
    expect(lib.lib.changes(0)).toMatchObject({ entries: [], seq: 0 });
  });

  test("a device whose server log went back (emptied) sends its whole library again", async () => {
    const t = await setup();
    const mac = t.device({ "a.md": "a", "b.md": "b" });
    await sync(mac.d);
    await t.store.of("apple:001.abc").lib.wipe();
    await sync(mac.d);
    const phone = t.device();
    await sync(phone.d);
    expect([...phone.map.keys()].sort()).toEqual(["a.md", "b.md"]);
  });

  test("a sealed file is what the server keeps, byte for byte", async () => {
    const t = await setup();
    const id = await fileId(t.keys, "a.md");
    const sealed = await seal(t.keys, id, "a.md", enc.encode("x"));
    const remote = httpRemote("http://x", t.session, t.go);
    const res = await remote.put(id, 0, sealed, sealed.byteLength);
    expect(res.ok).toBe(true);
    if (res.ok) expect(await remote.blob(res.entry.blob!)).toEqual(sealed);
  });
  test("a write that lands while the library is wiped is refused, and its bytes don't outlive the wipe", async () => {
    const { map, blobs } = memBlobs();
    let release!: () => void;
    let held = false;
    // The wipe waits on R2 while a device's write comes in.
    const slow: Blobs = { ...blobs, remove: async (ns) => (held || ((held = true), await new Promise<void>((r) => (release = r))), blobs.remove(ns)) };
    const lib = library(sqlite(":memory:"), slow);
    await lib.put("a".repeat(43), 0, new Uint8Array(40));
    const wipe = lib.wipe();
    const late = await lib.put("b".repeat(43), 0, new Uint8Array(40));
    expect(late).toEqual({ ok: false, refused: GONE });
    release();
    await wipe;
    expect(map.size).toBe(0);
    expect(lib.changes(0).entries).toEqual([]);
  });

  test("a failed wipe keeps the account, said, so a library is never left with no account to wipe it", async () => {
    const { auth, as } = testAuth();
    const broken: Sync = { route: async () => new Response(), wipe: async () => { throw new Error("R2 down"); } };
    const handle = makeHandler(auth, undefined, undefined, undefined, broken);
    const session = await as();
    const res = await handle(new Request("http://x/account", { method: "DELETE", headers: { authorization: `Bearer ${session}` } }));
    expect(res.status).toBe(503);
    expect(await auth.accounts.open(session)).not.toBeNull();
  });

  test("old versions past their own allowance go oldest first, before their 30 days", async () => {
    let now = 1_000_000;
    const t = await setup({ history: 200, now: () => now });
    const mac = t.device({ "a.md": "v0" });
    await sync(mac.d);
    for (let i = 1; i <= 6; i++) {
      now += 60;
      mac.map.set("a.md", enc.encode(`v${i}`.repeat(10)));
      await sync(mac.d);
    }
    const lib = t.store.of("apple:001.abc");
    // Six replaced versions of ~50-70 sealed bytes each: only those that fit in 200 stay, plus the newest.
    expect(lib.map.size).toBeLessThan(6);
    expect(lib.lib.waiting()).toBe(lib.map.size - 1);
    // As many as fit: the next one back would have been over.
    const sizes = [...lib.map.values()].map((b) => b.byteLength);
    expect(sizes.slice(0, -1).reduce((n, b) => n + b, 0) + Math.max(...sizes)).toBeGreaterThan(200);
  });

  test("old versions of deleted files still wait for a prune", async () => {
    const t = await setup();
    const mac = t.device({ "a.md": "a" });
    await sync(mac.d);
    mac.map.delete("a.md");
    await sync(mac.d);
    const lib = t.store.of("apple:001.abc");
    expect(lib.lib.used()).toBe(0);
    expect(lib.lib.waiting()).toBe(1);
  });

  test("a PUT must say its length; over 100 MB it's refused unread", async () => {
    const t = await setup();
    const id = "a".repeat(43);
    const body = new ReadableStream({ start: (c) => (c.enqueue(new Uint8Array(40)), c.close()) });
    const put = (headers: Record<string, string>, b: BodyInit = body) => t.handle(new Request(`http://x/sync/files/${id}?base=0`, { method: "PUT", body: b, headers: { authorization: `Bearer ${t.session}`, ...headers }, duplex: "half" } as RequestInit));
    expect((await put({})).status).toBe(411);
    const big = await put({ "content-length": String(MAX_FILE + 1) }, "x");
    expect(big.status).toBe(413);
    expect(await big.json()).toEqual({ refused: TOO_BIG });
  });

  test("a file over 100 MB stays on the device, said, and never holds back the rest", async () => {
    const t = await setup();
    const mac = t.device({ "a.md": "a" });
    mac.map.set("aaa.mp4", new Uint8Array(MAX_FILE));
    const r = await sync(mac.d);
    expect(r.refused).toBe(TOO_BIG);
    const phone = t.device();
    await sync(phone.d);
    expect([...phone.map.keys()]).toEqual(["a.md"]);
  });

  test("Cloudflare's own 413, with none of Ore's words, is a refusal, not a failed sync", async () => {
    const { httpRemote: remote } = await import("@ore/core/sync/http");
    const r = remote("http://x", "s", (async () => new Response("<html>413</html>", { status: 413 })) as unknown as typeof fetch);
    expect(await r.put("a".repeat(43), 0, new Uint8Array(40), 40)).toEqual({ ok: false, refused: TOO_BIG });
  });

  test("a device with a saved state from before logs had ids starts again when the server's log is new", async () => {
    const t = await setup();
    const mac = t.device({ "a.md": "a" });
    const phone = t.device();
    await sync(phone.d);
    phone.d.state = { seq: 12, files: {} };
    await sync(mac.d);
    await sync(phone.d);
    expect([...phone.map.keys()]).toEqual(["a.md"]);
  });
});
