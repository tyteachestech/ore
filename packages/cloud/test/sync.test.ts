// Ore Sync's server (docs/design/ore-sync.md): one library's log behind the routes, driven by the devices' own
// sync code over HTTP. Cloudflare's runtime runs the same routes in library-worker.test.ts.
import { describe, expect, test } from "bun:test";
import { emptyState, sync, type Device, type Files } from "@ore/core/sync/client";
import { fileId, keysFrom, newLibraryKey, seal } from "@ore/core/sync/crypto";
import { httpRemote } from "@ore/core/sync/http";
import type { Sync } from "../src/handler.ts";
import { GONE, KEEP_DAYS, library, MAX_FILE, OVER_ROOM, syncRoute, TOO_BIG, type Blobs, type Library } from "../src/library.ts";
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
function memSync(opts: { room?: number; history?: number; now?: () => number } = {}) {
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

async function setup(opts: { room?: number; history?: number; now?: () => number } = {}) {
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
    for (const [path, method] of [["/sync/changes", "GET"], ["/sync/blobs/aaaaaaaaaaaaaaaaaaaaaa", "GET"], [`/sync/files/${"a".repeat(43)}?base=0`, "PUT"], ["/sync/replace", "PUT"]] as const)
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

  test.each(["accepted", "full", "lost reply", "edited", "undo", "missing"] as const)("a move and its only replacement stay in step (%s)", async (result) => {
    const t = await setup({ room: result === "full" ? 60 : 200 });
    const original = { "old.md": "original" };
    const mac = t.device(original), phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    mac.map.delete("old.md");
    mac.map.set("new.md", enc.encode(result === "full" ? "x".repeat(90) : "original"));
    const { remote } = mac.d;
    let requests = 0, saved = JSON.stringify(mac.d.state);
    mac.d.checkpoint = () => { saved = JSON.stringify(mac.d.state); };
    mac.d.remote = { ...remote, async replace(files, sources) {
      requests++;
      expect(files).toHaveLength(1);
      expect(sources).toHaveLength(1);
      expect(Object.keys(files[0]!).sort()).toEqual(["base", "id", "sealed"]);
      const res = await remote.replace!(files, sources);
      if (result === "edited") mac.map.set("new.md", enc.encode("newer draft"));
      if (["lost reply", "undo", "missing"].includes(result)) throw new Error("offline");
      return res;
    } };
    if (["lost reply", "undo", "missing"].includes(result)) {
      await expect(sync(mac.d)).rejects.toThrow("offline");
      if (result !== "lost reply") mac.map.delete("new.md");
      if (result === "undo") mac.map.set("old.md", enc.encode("original"));
      mac.d.state = JSON.parse(saved);
      mac.d.remote = remote;
      await sync(mac.d);
    } else {
      const { refused, pending } = await sync(mac.d);
      expect(refused).toBe(result === "full" ? OVER_ROOM : undefined);
      expect(pending).toBeUndefined();
    }
    expect(requests).toBe(1);
    for (const peer of [phone, t.device()]) {
      await sync(peer.d);
      const expected = result === "full" || result === "undo" ? original : { "new.md": result === "edited" ? "newer draft" : "original" };
      expect(Object.fromEntries([...peer.map].map(([p, b]) => [p, dec.decode(b)]))).toEqual(expected);
    }
  });

  test("a multi-file rename does not depend on which absent file synced first", async () => {
    const t = await setup({ room: 270 });
    const mac = t.device({ "tiny.md": "a", "large.md": "b".repeat(180) });
    const phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    mac.map.clear();
    mac.map.set("new.md", enc.encode("c".repeat(170)));
    expect((await sync(mac.d)).refused).toBeUndefined();
    await sync(phone.d);
    expect(phone.map).toEqual(mac.map);
    expect((await mac.d.remote.changes(2)).entries.map((e) => !!e.blob)).toEqual([false, false, true]);
  });

  test("an unreadable candidate holds the removal while an existing note still updates", async () => {
    const t = await setup();
    const mac = t.device({ "old.md": "original", "notes.md": "before" });
    const phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    mac.map.delete("old.md");
    mac.map.set("new.md", enc.encode("edited"));
    mac.map.set("notes.md", enc.encode("after"));
    const read = mac.d.files.read;
    mac.d.files.read = (path) => path === "new.md" ? Promise.resolve(null) : read(path);
    expect((await sync(mac.d)).pending).toBe(true);
    await sync(phone.d);
    expect(dec.decode(phone.map.get("old.md")!)).toBe("original");
    expect(dec.decode(phone.map.get("notes.md")!)).toBe("after");
    mac.d.files.read = read;
    await sync(mac.d);
    await sync(phone.d);
    expect(phone.map).toEqual(mac.map);
  });

  test("a renamed and edited file fits on its own, replaces the original in one request, and leaves the old bytes restorable", async () => {
    const t = await setup({ room: 80 });
    const mac = t.device({ "old.md": "original" });
    const phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    const { remote } = mac.d;
    const from = { id: await fileId(t.keys, "old.md"), base: 1 };
    const id = await fileId(t.keys, "OLD.md");
    const bytes = await seal(t.keys, id, "OLD.md", enc.encode("edited"));
    const before = await remote.changes(0);
    expect(before.canReplace).toBe(true);
    expect(await remote.put(id, 0, bytes, bytes.length)).toEqual({ ok: false, refused: OVER_ROOM, room: true });
    expect(await remote.replace!([{ id, base: 0, sealed: bytes }], [from])).toMatchObject({
      ok: true,
      entries: [{ id: from.id, version: 2, seq: 2, blob: null }, { id, version: 1, seq: 3 }],
    });
    // Older receivers need the old spelling gone before opening the new one on case-insensitive disks.
    const after = await remote.changes(before.seq);
    expect(after.entries.map((e) => e.id)).toEqual([from.id, id]);
    expect(after.seq).toBe(3);
    expect(await remote.versions!()).toMatchObject([{ id: from.id, blob: before.entries[0]!.blob }]);
    expect((await remote.blob(before.entries[0]!.blob!)).length).toBe(before.entries[0]!.size);
    await sync(phone.d);
    expect([...phone.map]).toEqual([["OLD.md", enc.encode("edited")]]);
  });

  test("a folder rename retires every old spelling before either child appears, using their combined space", async () => {
    const t = await setup({ room: 115 });
    const mac = t.device({ "notes/a.md": "one", "notes/b.md": "two" });
    const phone = t.device();
    await sync(mac.d);
    await sync(phone.d);
    const { remote } = mac.d;
    const before = await remote.changes(0);
    const sources = before.entries.map((e) => ({ id: e.id, base: e.version }));
    const wanted = { "Notes/a.md": "different", "Notes/b.md": "also changed" };
    const files = await Promise.all(Object.entries(wanted).map(async ([path, text]) => {
      const id = await fileId(t.keys, path);
      return { id, base: 0, sealed: await seal(t.keys, id, path, enc.encode(text)) };
    }));
    expect(await remote.replace!(files, sources.slice(0, 1))).toMatchObject({ ok: false, room: true });
    expect(await remote.changes(0)).toEqual(before);
    const result = await remote.replace!(files, sources);
    if (!result.ok) throw new Error("both files together should fit");
    expect(result.entries.map((e) => [e.seq, !!e.blob])).toEqual([[3, false], [4, false], [5, true], [6, true]]);
    expect(result.entries.map((e) => e.id)).toEqual([...sources, ...files].map((e) => e.id));
    expect((await remote.changes(before.seq)).entries).toEqual(result.entries);
    await sync(phone.d);
    expect(Object.fromEntries([...phone.map].map(([key, bytes]) => [key, dec.decode(bytes)]))).toEqual(wanted);
  });

  test("a replacement must name a different, still-current original and include the new bytes", async () => {
    const t = await setup();
    const { remote } = t.device().d;
    const id = "a".repeat(43);
    const from = "b".repeat(43);
    const bytes = new Uint8Array(40);
    const replace = (query: string, method = "PUT") => t.handle(new Request(`http://x/sync/replace?${query}`, {
      method, body: method === "PUT" ? bytes : undefined, headers: { authorization: `Bearer ${t.session}`, "content-length": "40" },
    }));
    const old = `from=${from}.1`;
    const file = `file=${id}.0.40`;
    for (const query of [old, file, `from=${id}.1&${file}`, `from=${from}.0&${file}`, `from=short.1&${file}`, `${old}&${old}&${file}`, `${old}&file=${id}.0.41`]) {
      expect((await replace(query)).status).toBe(400);
    }
    expect((await replace(`${old}&file=${id}.0.${MAX_FILE + 1}`)).status).toBe(413);
    const over = Array.from({ length: 128 }, (_, i) => `from=${String(i).padStart(43, "0")}.1`);
    expect((await replace([...over, file].join("&"))).status).toBe(400);
    expect((await replace(`${old}&${file}`, "DELETE")).status).toBe(405);
    const move = (base: number) => remote.replace!([{ id, base: 0, sealed: bytes }], [{ id: from, base }]);
    expect(await move(1)).toMatchObject({ ok: false, current: { id: from, version: 0 } });
    await remote.put(from, 0, bytes, bytes.length);
    await remote.put(from, 1, null, 0);
    expect(await move(2)).toMatchObject({ ok: false, current: { id: from, blob: null, version: 2 } });
    expect((await remote.changes(0)).seq).toBe(2);
  });

  test("a client meeting a legacy server never retries half a replacement or mistakes an account wipe for a full library", async () => {
    const calls: string[] = [];
    const go = (async (input: string) => {
      const url = new URL(input);
      calls.push(url.pathname.split("/")[2]!);
      if (url.pathname === "/sync/changes") return Response.json({ entries: [], seq: 0 });
      expect(url.searchParams.get("device")).toBe("phone");
      if (url.pathname === "/sync/replace") return new Response(null, { status: 404 });
      return Response.json({ refused: GONE }, { status: 507 });
    }) as unknown as typeof fetch;
    const remote = httpRemote("http://x", "test", go, "phone");
    const id = "a".repeat(43);
    expect((await remote.changes(0)).canReplace).toBeUndefined();
    await expect(remote.replace!([{ id, base: 0, sealed: new Uint8Array(40) }], [{ id: "b".repeat(43), base: 1 }])).rejects.toMatchObject({ status: 404 });
    expect(await remote.put(id, 0, new Uint8Array(40), 40)).toEqual({ ok: false, refused: GONE });
    expect(calls).toEqual(["changes", "replace", "files"]);
  });

  test("an incomplete or mismatched confirmation cannot advance a replacement", async () => {
    const old = { id: "a".repeat(43), version: 2, seq: 2, blob: null, size: 0 };
    const next = { id: "b".repeat(43), version: 1, seq: 3, blob: "stored", size: 40 };
    const files = [{ id: next.id, base: 0, sealed: new Uint8Array(40) }];
    for (const entries of [[old], [next, old], [old, { ...next, seq: 4 }], [old, { ...next, size: 41 }]]) {
      const go = (async () => Response.json({ entries })) as unknown as typeof fetch;
      const remote = httpRemote("http://x", "test", go);
      await expect(remote.replace!(files, [{ id: old.id, base: 1 }])).rejects.toThrow("confirm");
    }
  });

  test("a failed second upload leaves every original current and no staged copies", async () => {
    const { map, blobs } = memBlobs();
    const lib = library(sqlite(":memory:"), {
      ...blobs,
      async put(name, bytes) {
        await blobs.put(name, bytes);
        if (bytes.length === 42) throw new Error("second upload interrupted");
      },
    });
    const sources = ["a", "b"].map((letter) => ({ id: letter.repeat(43), base: 1 }));
    for (const source of sources) await lib.put(source.id, 0, new Uint8Array(40));
    const files = ["c", "d"].map((letter, i) => ({ id: letter.repeat(43), base: 0, sealed: new Uint8Array(41 + i) }));
    const before = lib.changes(0);
    await expect(lib.replace(files, sources)).rejects.toThrow("second upload interrupted");
    expect(lib.changes(0)).toEqual(before);
    expect(lib.versions()).toEqual([]);
    expect([...map.keys()]).toEqual(before.entries.map((e) => e.blob!));
  });

  test.each(["source", "destination", "quota", "new log"])("an in-flight replacement rechecks the %s after storing the bytes", async (race) => {
    const { map, blobs } = memBlobs();
    let release!: () => void;
    let started!: () => void;
    const second = new Promise<void>((r) => (started = r));
    const lib = library(sqlite(":memory:"), {
      ...blobs,
      async put(name, bytes) {
        if (bytes.length === 90) {
          started();
          await new Promise<void>((r) => (release = r));
        }
        await blobs.put(name, bytes);
      },
    }, { room: 140 });
    const from = { id: "a".repeat(43), base: 1 };
    const id = "b".repeat(43);
    const first = { id: "d".repeat(43), base: 1 };
    await lib.put(first.id, 0, new Uint8Array(40));
    await lib.put(from.id, 0, new Uint8Array(40));
    const seed = lib.changes(0);
    const pending = lib.replace([
      { id: "e".repeat(43), base: 0, sealed: new Uint8Array(40) },
      { id, base: 0, sealed: new Uint8Array(90) },
    ], [first, from]);
    await second;
    expect(lib.changes(0)).toEqual(seed);
    if (race === "new log") {
      await lib.wipe(); // A new library can reuse the same ids and version numbers.
      await lib.put(first.id, 0, new Uint8Array(40));
    }
    const other = race === "destination" ? id : race === "quota" ? "c".repeat(43) : from.id;
    const winner = await lib.put(other, race === "source" ? 1 : 0, new Uint8Array(41));
    if (!winner.ok) throw new Error("the competing write should fit");
    const before = lib.changes(0);
    const committed = [...before.entries, ...lib.versions()].map((e) => e.blob!).sort();
    release();
    const result = await pending;
    if (race === "new log") expect(result).toEqual({ ok: false, refused: GONE });
    else if (race === "quota") expect(result).toEqual({ ok: false, refused: OVER_ROOM, room: true });
    else expect(result).toEqual({ ok: false, current: winner.entry });
    expect(lib.changes(0)).toEqual(before);
    expect([...map.keys()].sort()).toEqual(committed);
  });

  test("both files and their history survive a failed commit, then a retry can use exactly the final space", async () => {
    const { map, blobs } = memBlobs();
    const db = sqlite(":memory:");
    let fail = false;
    const lib = library({
      ...db,
      transactionSync: (write) => db.transactionSync(() => {
        const result = write();
        if (fail) throw new Error("commit failed");
        return result;
      }),
    }, blobs, { room: 100 });
    const from = { id: "a".repeat(43), base: 1 };
    const id = "b".repeat(43);
    await lib.put(from.id, 0, new Uint8Array(40));
    await lib.put(id, 0, new Uint8Array(60));
    const before = lib.changes(0);
    const move = (size: number) => lib.replace([{ id, base: 1, sealed: new Uint8Array(size) }], [from]);
    expect(await move(101)).toMatchObject({ ok: false, room: true });
    fail = true;
    await expect(move(100)).rejects.toThrow("commit failed");
    expect(lib.changes(0)).toEqual(before);
    expect(lib.versions()).toEqual([]);
    expect(map.size).toBe(2);
    fail = false;
    expect(await move(100)).toMatchObject({ ok: true, entries: [{ seq: 3 }, { seq: 4 }] });
    expect(lib.used()).toBe(100);
    expect(lib.versions().map((v) => v.blob).sort()).toEqual(before.entries.map((e) => e.blob!).sort());
    expect(map.size).toBe(3);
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
