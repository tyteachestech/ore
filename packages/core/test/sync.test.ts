// Ore Sync's core (docs/design/ore-sync.md): sealing, the merge, and devices syncing through a stand-in server.
import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { Away, BlockedPath, Changed, LIBRARY_GONE, SyncError, checkedState, emptyState, recoverNote, sync, type Device, type Entry, type Files, type Old, type Put, type Remote } from "../src/sync/client.ts";
import { restorable, restore } from "../src/sync/restore.ts";
import { fileId, fromRecoveryCode, keysFrom, newLibraryKey, open, recoveryCode, seal } from "../src/sync/crypto.ts";
import { merge, mergeLines } from "../src/sync/merge.ts";
import { folderFiles } from "../src/sync/folder.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { writeNewCard } from "../src/cards.ts";
import { recordReview, reviewDrawing, undoReview } from "../src/study.ts";
import { lineId, reviewHistory } from "../src/reviews.ts";
import { readSessions, startSession } from "../src/sessions.ts";
import { tempLibrary } from "./helpers.ts";
import { existsSync, mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** The server as the spec has it: one file's versions in order, a log sequence, every sealed version kept. */
export function standIn(room = Infinity) {
  let seq = 0;
  const head = new Map<string, Entry>();
  const blobs = new Map<string, Uint8Array>();
  const versions: Entry[] = [];
  const used = () => [...head.values()].reduce((n, e) => n + e.size, 0);
  const old: Old[] = [];
  let clock = 1000;
  const remote: Remote = {
    async changes(since) {
      return { entries: [...head.values()].filter((e) => e.seq > since).sort((a, b) => a.seq - b.seq), seq };
    },
    async blob(name) {
      const b = blobs.get(name);
      if (!b) throw new SyncError(`no blob ${name}`, 404);
      return b;
    },
    async put(id, base, sealed, size): Promise<Put> {
      const now = head.get(id);
      if ((now?.version ?? 0) !== base) return { ok: false, current: now! };
      if (!sealed && (!now || !now.blob)) return { ok: true, entry: now ?? { seq: 0, id, version: 0, blob: null, size: 0 } };
      if (used() - (now?.size ?? 0) + size > room) return { ok: false, refused: "Your library is over Ore Sync's free 1 GB." };
      const blob = sealed ? `b${blobs.size + 1}` : null;
      if (sealed && blob) blobs.set(blob, sealed);
      if (now?.blob) old.push({ id, version: now.version, blob: now.blob, size: now.size, replaced: ++clock });
      const entry = { seq: ++seq, id, version: base + 1, blob, size };
      head.set(id, entry);
      versions.push(entry);
      return { ok: true, entry };
    },
  };
  remote.versions = async () => old.filter((v) => blobs.has(v.blob)).sort((a, b) => b.replaced - a.replaced);
  return { remote, head, blobs, versions };
}

function memFiles(start: Record<string, string> = {}) {
  const map = new Map<string, Uint8Array>(Object.entries(start).map(([k, v]) => [k, enc.encode(v)]));
  const files: Files = {
    list: async () => [...map.keys()],
    read: async (p) => map.get(p) ?? null,
    write: async (p, b) => void map.set(p, b),
    remove: async (p) => void map.delete(p),
    keep: async (p, b) => void kept.set(p, dec.decode(b)),
  };
  const kept = new Map<string, string>();
  const text = () => Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, dec.decode(v)]));
  return { files, map, text, kept };
}

async function devices(n: number, remote: Remote, start: Record<string, string>[] = []) {
  const keys = await keysFrom(newLibraryKey());
  return Array.from({ length: n }, (_, i) => {
    const m = memFiles(start[i]);
    const d: Device = { keys, remote, files: m.files, state: emptyState() };
    return { ...m, d };
  });
}

describe("sealing", () => {
  test("a sealed file opens to its path and bytes, only under its own id and key", async () => {
    const raw = newLibraryKey();
    const keys = await keysFrom(raw);
    const id = await fileId(keys, "items/2026/a/notes.md");
    const sealed = await seal(keys, id, "items/2026/a/notes.md", enc.encode("hello"));
    expect(dec.decode(sealed)).not.toContain("notes.md");
    expect(dec.decode(sealed)).not.toContain("hello");
    const opened = await open(keys, id, sealed);
    expect(opened.path).toBe("items/2026/a/notes.md");
    expect(dec.decode(opened.bytes)).toBe("hello");
    await expect(open(keys, await fileId(keys, "other.md"), sealed)).rejects.toThrow();
    await expect(open(await keysFrom(newLibraryKey()), id, sealed)).rejects.toThrow();
    const tampered = sealed.slice();
    tampered[20]! ^= 1;
    await expect(open(keys, id, tampered)).rejects.toThrow();
  });

  test("a file's id is the same for a path under one key, says nothing of it, and differs under another key", async () => {
    const a = await keysFrom(newLibraryKey());
    const b = await keysFrom(newLibraryKey());
    expect(await fileId(a, "x.md")).toBe(await fileId(a, "x.md"));
    expect(await fileId(a, "x.md")).not.toBe(await fileId(a, "y.md"));
    expect(await fileId(a, "x.md")).not.toBe(await fileId(b, "x.md"));
    expect(await fileId(a, "x.md")).toMatch(/^[\w-]{43}$/);
  });

  test("the recovery code gives the same key back, forgiving case, spaces and look-alike letters", async () => {
    const raw = newLibraryKey();
    const code = recoveryCode(raw);
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(fromRecoveryCode(code)).toEqual(raw);
    expect(fromRecoveryCode(code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l"))).toEqual(raw);
    expect(() => fromRecoveryCode("ABCD-EFGH")).toThrow(/52/);
    // A key back from the code opens what the first one sealed.
    const keys = await keysFrom(raw);
    const id = await fileId(keys, "a.md");
    const back = await keysFrom(fromRecoveryCode(code));
    expect((await open(back, id, await seal(keys, id, "a.md", enc.encode("x")))).path).toBe("a.md");
  });
});

describe("merging two edits", () => {
  const m = (path: string, base: string | null, mine: string | null, theirs: string | null) => {
    const r = merge(path, base === null ? null : enc.encode(base), mine === null ? null : enc.encode(mine), theirs === null ? null : enc.encode(theirs));
    return { text: r.bytes ? dec.decode(r.bytes) : null, conflict: r.conflict };
  };

  test("a review append cut in the middle of a character leaves complete lines on both devices replayable", () => {
    const mine = enc.encode('{"rating":3}\n{"answer":"世界').slice(0, -1);
    const theirs = enc.encode('{"rating":3}\n{"rating":4}\n');
    const merged = merge("reviews/2026-11.iphone.jsonl", null, theirs, mine);
    expect(merged.bytes!.slice(0, mine.length)).toEqual(mine);
    expect(dec.decode(merged.bytes!).split("\n").filter((line) => line.endsWith("}"))).toEqual(['{"rating":3}', '{"rating":4}']);
    expect(merged.conflict).toBe(false);
  });

  test("a rating taken out of a review log on one device stays out when the other device adds one (F1276)", () => {
    const log = "reviews/2026-12.mac.jsonl";
    const [one, two, three] = ['{"rating":1}\n', '{"rating":2}\n', '{"rating":3}\n'];
    // Restored from the library's history without its second rating, while the other device rated once more.
    expect(m(log, one + two, one, one + two + three)).toEqual({ text: one + three, conflict: false });
    expect(m(log, one + two, one + two + three, one)).toEqual({ text: one + three, conflict: false });
    // With no version both started from, nothing says a line was taken out: every line stays.
    expect(m(log, null, one, one + two + three)).toEqual({ text: one + two + three, conflict: false });
  });

  test("edits to different lines both stand", () => {
    expect(m("n.md", "a\nb\nc\nd", "A\nb\nc\nd", "a\nb\nc\nD")).toEqual({ text: "A\nb\nc\nD", conflict: false });
  });

  test("the same line changed on both: this device's edit keeps the file, said as a conflict", () => {
    expect(m("n.md", "a\nb\nc", "a\nmine\nc", "a\ntheirs\nc")).toEqual({ text: "a\nmine\nc", conflict: true });
  });

  test("lines both added at the same place both stay, this device's first", () => {
    expect(mergeLines("a", "a\nmine", "a\ntheirs")).toEqual({ text: "a\nmine\ntheirs", conflict: false });
  });

  test("a shared last line alone cannot prove one device already imported the other’s addition", () => {
    expect(mergeLines("Notes", "Notes\nPhone\nAgain", "Notes\nAgain")).toEqual({ text: "Notes\nPhone\nAgain\nAgain", conflict: false });
  });

  test("an edit against a delete: the edit wins, from either side", () => {
    expect(m("n.md", "a", "a2", null)).toEqual({ text: "a2", conflict: false });
    expect(m("n.md", "a", null, "a2")).toEqual({ text: "a2", conflict: false });
  });

  test("a JSON object merges key by key; a key both changed keeps this device's value", () => {
    const base = JSON.stringify({ title: "T", stars: 1, tags: { a: 1 } }, null, 2);
    const mine = JSON.stringify({ title: "Mine", stars: 1, tags: { a: 1, b: 2 } }, null, 2);
    const theirs = JSON.stringify({ title: "Theirs", stars: 3, tags: { a: 1 }, added: true }, null, 2);
    const r = m("meta.json", base, mine, theirs);
    expect(JSON.parse(r.text!)).toEqual({ title: "Mine", stars: 3, tags: { a: 1, b: 2 }, added: true });
    expect(r.conflict).toBe(true);
    expect(r.text).toContain('\n  "title"');
  });

  test("a key removed on one side and untouched on the other is removed", () => {
    expect(JSON.parse(m("x.json", '{"a":1,"b":2}', '{"a":1}', '{"a":1,"b":2,"c":3}').text!)).toEqual({ a: 1, c: 3 });
  });

  test("two copies with no version in common: this device's stands whole, theirs stays a version, never lines twice", () => {
    expect(m("n.md", null, "a\nb\nc", "a\nb\nd")).toEqual({ text: "a\nb\nc", conflict: true });
  });

  test("a nested object both added merges inside, and key order alone is no change", () => {
    const r = m("x.json", '{"a":1}', '{"a":1,"p":{"x":1}}', '{"a":1,"p":{"y":2}}');
    expect(JSON.parse(r.text!)).toEqual({ a: 1, p: { x: 1, y: 2 } });
    expect(r.conflict).toBe(false);
    expect(m("x.json", '{"o":{"a":1,"b":2}}', '{"o":{"a":1,"b":2},"c":1}', '{"o":{"b":2,"a":1}}').conflict).toBe(false);
  });

  test("YAML: the same key added at the end on both is a conflict, never the key twice", () => {
    expect(m("skills.yaml", "x: 1", "x: 1\nai: codex", "x: 1\nai: claude")).toEqual({ text: "x: 1\nai: codex", conflict: true });
  });

  test("a byte-order mark stays through a merge", () => {
    const r = merge("n.md", enc.encode("\uFEFFa\nx\nb"), enc.encode("\uFEFFA\nx\nb"), enc.encode("\uFEFFa\nx\nB"));
    expect([...r.bytes!.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(r.bytes!)).toBe("\uFEFFA\nx\nB");
  });

  test("a picture changed on both: this device's stays, said as a conflict", () => {
    const r = merge("p.png", new Uint8Array([0, 1]), new Uint8Array([0, 2]), new Uint8Array([0, 3]));
    expect(r).toEqual({ bytes: new Uint8Array([0, 2]), conflict: true });
  });
});

describe("devices in step", () => {
  test("a common version the server fails to give holds back that one file, and the rest still syncs (F1277)", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "a.md": "a\nb\nc", "z.md": "one" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    const common = s.head.get(await fileId(mac!.d.keys, "a.md"))!.blob!;
    mac!.map.set("a.md", enc.encode("A\nb\nc"));
    mac!.map.set("z.md", enc.encode("two"));
    await sync(mac!.d);
    phone!.map.set("a.md", enc.encode("a\nb\nC"));
    // The server answers, but can't give that one old version right now.
    let down = true;
    const blob = s.remote.blob;
    s.remote.blob = async (name) => {
      if (down && name === common) throw new SyncError("Ore Cloud answered 500", 500);
      return blob(name);
    };
    const before = phone!.d.state.lastComplete;
    let sent = 0;
    const put = s.remote.put;
    s.remote.put = (...a) => (sent++, put(...a));
    const held = await sync(phone!.d);
    expect(held.pending).toBe(true);
    // Not sent only to be refused, round after round.
    expect(sent).toBe(0);
    expect(phone!.text()).toEqual({ "a.md": "a\nb\nC", "z.md": "two" });
    expect(phone!.d.state.lastComplete).toBe(before);
    down = false;
    expect((await sync(phone!.d)).pending).toBeUndefined();
    await sync(mac!.d);
    expect(phone!.text()).toEqual({ "a.md": "A\nb\nC", "z.md": "two" });
    expect(mac!.text()).toEqual(phone!.text());
  });

  test("one note typed in all day can't crowd every other note out of Note history (F1296)", async () => {
    const s = standIn();
    const [mac] = await devices(1, s.remote, [{ "items/2026/a/notes.md": "a0", "items/2026/b/notes.md": "b0" }]);
    await sync(mac!.d);
    mac!.map.set("items/2026/b/notes.md", enc.encode("b1"));
    await sync(mac!.d);
    for (let i = 1; i <= 80; i++) {
      mac!.map.set("items/2026/a/notes.md", enc.encode(`a${i}`));
      await sync(mac!.d);
    }
    const kept = mac!.d.state.notes!;
    expect(kept.filter((n) => n.path === "items/2026/b/notes.md")).toHaveLength(1);
    // Its own newest few stay, newest first.
    const own = kept.filter((n) => n.path === "items/2026/a/notes.md");
    expect(own).toHaveLength(10);
    expect(await recoverNote(mac!.d, own[0]!.blob)).toBe("a79");
    // A sync that ends whole says when; one that left something waiting doesn't move it.
    expect(mac!.d.state.lastComplete).toBeGreaterThan(0);
  });

  test("the same review records in reverse order converge without publishing another version", async () => {
    const s = standIn();
    const path = "reviews/2026-11.iphone.jsonl";
    const first = '{"rating":2}\n';
    const second = '{"rating":4}\n';
    const [original, restored] = await devices(2, s.remote, [{ [path]: first + second }, { [path]: second + first }]);
    await sync(original!.d);
    await sync(restored!.d);
    await sync(original!.d);
    expect(restored!.text()).toEqual(original!.text());
    expect(s.versions).toHaveLength(1);
  });

  test("rejoining after offline reviews in the same device log keeps both ratings and the Undo exactly once", async () => {
    // A replacement phone also writes to the log named iphone. Rejoining with the recovery code
    // clears its sync state, so there is no common version to fetch.
    const { remote } = standIn();
    const keys = await keysFrom(newLibraryKey());
    const original = await tempLibrary();
    const replacement = await tempLibrary();
    const old = { keys, remote, files: folderFiles(original), state: emptyState() };
    const next = { keys, remote, files: folderFiles(replacement), state: emptyState() };
    const { item } = await addSnippet(original, { text: "Recall helps." });
    const exercise = writeNewCard(original, { kind: "card", item: item.meta.id, question: "What helps?", answer: "Recall", skills: [], topics: [], content_type: "fact", rubric: [] }).meta.id;
    const at = (n: number) => new Date(Date.UTC(2026, 10, 15, 12, n));
    const first = await recordReview(original, exercise, { now: at(0), rating: 2, confidence: 2 });
    await sync(old);
    await sync(next);
    const firstSession = await startSession(original, at(1));
    const secondSession = await startSession(replacement, at(3));
    await undoReview(original, exercise, first.ts, at(1));
    await recordReview(original, exercise, { now: at(2), rating: 3, confidence: 2 });
    await recordReview(replacement, exercise, { now: at(3), rating: 4, confidence: 3 });
    await sync(old);
    next.state = emptyState();
    await sync(next);
    await sync(old);
    for (const lib of [original, replacement]) {
      const { reviews, undone } = reviewHistory(lib);
      expect(reviews.map((r) => r.rating)).toEqual([3, 4]);
      expect(readSessions(lib)).toEqual([firstSession, secondSession]);
      expect(undone).toEqual([{ card: exercise, reviewAt: first.ts, undoneAt: at(1).toISOString() }]);
    }
  });

  test("drawings made offline in the same millisecond reopen by line, and Undo removes only this device’s answer", async () => {
    const { remote } = standIn();
    const keys = await keysFrom(newLibraryKey());
    const mac = await tempLibrary();
    const phone = await tempLibrary();
    const a = { keys, remote, files: folderFiles(mac), state: emptyState() };
    const b = { keys, remote, files: folderFiles(phone), state: emptyState() };
    const { item } = await addSnippet(mac, { text: "Recall helps." });
    const exercise = writeNewCard(mac, { kind: "card", item: item.meta.id, question: "What helps?", answer: "Recall", skills: [], topics: [], content_type: "fact", rubric: [] }).meta.id;
    await sync(a);
    await sync(b);
    const now = new Date("2026-11-15T12:00:00.000Z");
    const { ts } = await recordReview(mac, exercise, { now, rating: 3, drawing: { v: 1, marks: [{ kind: "box", a: [0, 0], b: [20, 30] }] } });
    const before = process.env.ORE_DEVICE;
    try {
      process.env.ORE_DEVICE = "second-drawing-device";
      await recordReview(phone, exercise, { now, rating: 3, answer: "One step", drawing: { v: 1, marks: [{ kind: "label", at: [10, 10], text: "Étape" }] } });
    } finally {
      if (before === undefined) delete process.env.ORE_DEVICE;
      else process.env.ORE_DEVICE = before;
    }
    await sync(a);
    await sync(b);
    await sync(a);
    for (const lib of [mac, phone]) {
      expect(() => reviewDrawing(lib, exercise, ts)).toThrow(/line/);
      const attempts = reviewHistory(lib).reviews.map((r) => reviewDrawing(lib, exercise, ts, lineId(r)));
      expect(attempts.map((r) => r.drawing.marks[0]!.kind).sort()).toEqual(["box", "label"]);
    }
    await undoReview(mac, exercise, ts);
    await sync(a);
    await sync(b);
    for (const lib of [mac, phone]) {
      expect(reviewHistory(lib).reviews).toHaveLength(1);
      expect(reviewDrawing(lib, exercise, ts)).toMatchObject({ answer: "One step", drawing: { v: 1, marks: [{ kind: "label", at: [10, 10], text: "Étape" }] } });
    }
  });

  test("a file made on one device reaches the other, and the server never holds a name or a word of it", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "items/a/notes.md": "secret words" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "items/a/notes.md": "secret words" });
    for (const b of s.blobs.values()) expect(dec.decode(b)).not.toMatch(/secret|notes/);
    for (const e of s.head.values()) expect(e.id).not.toContain("notes");
  });

  test("a device's own writes, next in the log, move it on: it is up to date with no pull of them back", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "a.md": "a", "b.md": "b" }]);
    await sync(mac!.d);
    expect(mac!.d.state.seq).toBe(2);
    // Another device's write in between: this one can't skip past what it hasn't seen.
    await sync(phone!.d);
    phone!.map.set("c.md", enc.encode("c"));
    await sync(phone!.d);
    mac!.map.set("a.md", enc.encode("A"));
    await sync(mac!.d);
    expect(mac!.text()["c.md"]).toBe("c");
    expect(mac!.d.state.seq).toBe(4);
  });

  test("what stays on each device never syncs: the index, .ore and git", async () => {
    const s = standIn();
    const [mac] = await devices(1, s.remote, [{ ".index/db.sqlite": "x", ".ore/sync.json": "x", ".git/HEAD": "x", "a.md": "a" }]);
    await sync(mac!.d);
    expect(s.head.size).toBe(1);
  });

  // F1387: a path can be valid on the sender and still be impossible to put on this disk.
  for (const [path, local] of [["notes", "notes/local.md"], ["notes/page.md", "notes"], ["x".repeat(300), "local.md"]] as const) {
    test(`a path the Mac cannot store holds back only that file (${path.length > 255 ? "long name" : path})`, async () => {
      const { remote, head } = standIn();
      const [sender] = await devices(1, remote, [{ [path]: "remote", "later.md": "later" }]);
      await sync(sender!.d);
      const files = folderFiles(await tempLibrary());
      const mac = { keys: sender!.d.keys, remote, files, state: emptyState() };
      await files.write(local, enc.encode("local"), null);
      const blocked = await sync(mac);
      expect(blocked.pending).toBe(true);
      expect(blocked.refused).toContain(path);
      expect(mac.state.lastComplete).toBeUndefined();
      expect(dec.decode((await files.read("later.md"))!)).toBe("later");
      expect(dec.decode((await files.read(local))!)).toBe("local");
      const id = await fileId(mac.keys, path);
      expect(head.get(id)?.version).toBe(1);
      expect(head.get(await fileId(mac.keys, local))?.blob).toBeTruthy();
      sender!.map.set("later.md", enc.encode("next"));
      await sync(sender!.d);
      expect((await sync(mac)).pending).toBe(true);
      expect(dec.decode((await files.read("later.md"))!)).toBe("next");
      expect(head.get(id)?.version).toBe(1);
      if (path.length > 255) return;
      await files.remove(local, enc.encode("local"));
      expect((await sync(mac)).pending).toBeUndefined();
      expect(dec.decode((await files.read(path))!)).toBe("remote");
    });
  }

  test("renaming a blocked file on the sender clears the wait without deleting the Mac folder", async () => {
    const { remote, head } = standIn();
    const [sender] = await devices(1, remote, [{ notes: "original" }]);
    await sync(sender!.d);
    const files = folderFiles(await tempLibrary());
    const mac = { keys: sender!.d.keys, remote, files, state: emptyState() };
    await sync(mac);
    await files.remove("notes", enc.encode("original"));
    await files.write("notes/local.md", enc.encode("local"), null);
    sender!.map.set("notes", enc.encode("edited"));
    await sync(sender!.d);
    const id = await fileId(mac.keys, "notes");
    const sent: string[] = [];
    const waiting = await sync({ ...mac, remote: { ...remote, put: async (key) => {
      sent.push(key);
      return { ok: false, refused: "Library full" };
    } } });
    expect(sent).not.toContain(id);
    expect(waiting.refused).toContain("Library full");
    sender!.map.delete("notes");
    sender!.map.set("renamed.md", enc.encode("edited"));
    await sync(sender!.d);
    expect((await sync(mac)).pending).toBeUndefined();
    expect(head.get(id)?.blob).toBeNull();
    expect(dec.decode((await files.read("notes/local.md"))!)).toBe("local");
    expect(dec.decode((await files.read("renamed.md"))!)).toBe("edited");
    expect(waiting.refused).toContain("notes");
  });

  // F1384: a file's path is inside its seal, so only a holder of the library key can write one;
  // a key that got out (or a device gone wrong) must still never reach past the library's own files.
  test("a sealed file whose path leaves the library, or lands in what never syncs, is written nowhere; the rest still comes", async () => {
    const s = standIn();
    const keys = await keysFrom(newLibraryKey());
    const lib = await tempLibrary();
    const outside = join(dirname(lib.root), `outside-${basename(lib.root)}.txt`);
    const bad = ["x/../.git/hooks/post-merge", ".GIT/hooks/post-merge", ".Ore/logs/x", `../${basename(outside)}`, `items/../../${basename(outside)}`, "items//a.md", "./b.md", "items/.ds_store"];
    // A name that only starts with dots is a file like any other.
    for (const path of [...bad, "items/good/notes.md", "..draft.md"]) {
      const id = await fileId(keys, path);
      const sealed = await seal(keys, id, path, enc.encode("#!/bin/sh"));
      await s.remote.put(id, 0, sealed, sealed.byteLength);
    }
    const mac = { keys, remote: s.remote, files: folderFiles(lib), state: emptyState() };
    const before = (await mac.files.list()).sort();
    await sync(mac);
    expect(existsSync(outside)).toBe(false);
    // F1421: On a case-insensitive Mac .GIT and .Ore already exist as .git and .ore. Check the attempted writes.
    for (const p of [".git/hooks/post-merge", ".GIT/hooks/post-merge", ".Ore/logs/x", "b.md", "items/a.md"]) {
      expect(existsSync(join(lib.root, p))).toBe(false);
    }
    expect((await mac.files.list()).sort()).toEqual([...before, "items/good/notes.md", "..draft.md"].sort());
    // Left as they are on the server, not sent back as deletes, and not asked for again.
    expect([...s.head.values()].filter((e) => e.blob === null)).toEqual([]);
    const seq = mac.state.seq;
    await sync(mac);
    expect(mac.state.seq).toBe(seq);
    // A file this Mac has, handed a version whose seal names another path: it stays, and its next edit still goes.
    const id = await fileId(keys, "items/good/notes.md");
    const forged = await seal(keys, id, "x/../.git/config", enc.encode("forged"));
    await s.remote.put(id, 1, forged, forged.byteLength);
    await sync(mac);
    expect(dec.decode((await mac.files.read("items/good/notes.md"))!)).toBe("#!/bin/sh");
    await mac.files.write("items/good/notes.md", enc.encode("mine"), enc.encode("#!/bin/sh"));
    await sync(mac);
    expect(dec.decode((await open(keys, id, s.blobs.get(s.head.get(id)!.blob!)!)).bytes)).toBe("mine");
    // The folder itself refuses the same paths, whoever asks.
    for (const p of bad.slice(0, 5)) await expect(mac.files.write(p, enc.encode("x"), null)).rejects.toThrow("outside the library");
  });

  test("an edit on each device to different lines of one note: both stand on both", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a\nb\nc" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("n.md", enc.encode("A\nb\nc"));
    phone!.map.set("n.md", enc.encode("a\nb\nC"));
    await sync(mac!.d);
    const r = await sync(phone!.d);
    await sync(mac!.d);
    expect(r.conflicts).toEqual([]);
    expect(mac!.text()).toEqual({ "n.md": "A\nb\nC" });
    expect(phone!.text()).toEqual(mac!.text());
  });

  test("the same line on both: the later sync keeps the file, the other stays a version on the server, and it's said", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("n.md", enc.encode("mac"));
    phone!.map.set("n.md", enc.encode("phone"));
    await sync(mac!.d);
    expect((await sync(phone!.d)).conflicts).toEqual(["n.md"]);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({ "n.md": "phone" });
    const keys = mac!.d.keys;
    const kept = await Promise.all(s.versions.filter((e) => e.blob).map(async (e) => dec.decode((await open(keys, e.id, s.blobs.get(e.blob!)!)).bytes)));
    expect(kept).toContain("mac");
  });

  test("a delete on one device against an edit on the other: the edit wins and the file comes back", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("n.md");
    phone!.map.set("n.md", enc.encode("edited"));
    await sync(mac!.d);
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({ "n.md": "edited" });
    expect(phone!.text()).toEqual({ "n.md": "edited" });
  });

  test("a rename is a delete and an add, and reaches the other device", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "x" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("new.md", mac!.map.get("old.md")!);
    mac!.map.delete("old.md");
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "new.md": "x" });
  });

  test("a file deleted and made again on another device that never saw it", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a" }]);
    await sync(mac!.d);
    mac!.map.delete("n.md");
    await sync(mac!.d);
    phone!.map.set("n.md", enc.encode("new"));
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({ "n.md": "new" });
  });

  test("over the server's room, the change waits and the server's words come back; what fit still went", async () => {
    const s = standIn(150);
    const [mac] = await devices(1, s.remote, [{ "a.md": "a" }]);
    await sync(mac!.d);
    mac!.map.set("big.md", enc.encode("x".repeat(200)));
    const r = await sync(mac!.d);
    expect(r.refused).toMatch(/1 GB/);
    expect(s.head.size).toBe(1);
  });

  test.each(["blocked", "edited again", "interrupted"] as const)("a receiver keeps the old file until the replacement lands (%s)", async (when) => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "original" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    await sync(mac!.d);
    if (when !== "blocked") {
      // The log coalesces by path. Now the old removal precedes the new file.
      mac!.map.set("new.md", enc.encode("again"));
      await sync(mac!.d);
    }
    const write = phone!.d.files.write;
    phone!.d.files.write = async () => { throw new BlockedPath("new.md"); };
    if (when === "interrupted") {
      phone!.d.progress = () => { throw new Error("quit"); };
      await expect(sync(phone!.d)).rejects.toThrow("quit");
      delete phone!.d.progress;
    } else {
      expect((await sync(phone!.d)).refused).toContain("new.md");
    }
    expect(phone!.text()).toEqual({ "old.md": "original" });
    const removal = s.versions.find((e) => !e.blob)!;
    expect(phone!.d.state.seq).toBeLessThan(removal.seq);
    phone!.d.state = checkedState(JSON.parse(JSON.stringify(phone!.d.state)));
    phone!.d.files.write = write;
    expect((await sync(phone!.d)).pending).toBeUndefined();
    expect(phone!.text()).toEqual(mac!.text());
    expect(s.versions[s.versions.length - 1]!.seq).toBe(phone!.d.state.seq);
  });

  // A committed move arrives with removals before the new versions. Use
  // the real folder adapter here so the platform enforces name collisions.
  async function incomingMove(originals: Record<string, string>, replacements: Record<string, string>) {
    const { remote } = standIn();
    const [sender] = await devices(1, remote, [originals]);
    await sync(sender!.d);
    const keys = sender!.d.keys;
    const lib = await tempLibrary();
    const files = folderFiles(lib);
    const mac = { keys, remote, files, state: emptyState() };
    await sync(mac);
    for (const p of Object.keys(originals)) if (!(p in replacements)) {
      expect((await remote.put(await fileId(keys, p), 1, null, 0)).ok).toBe(true);
    }
    for (const [p, text] of Object.entries(replacements)) {
      const id = await fileId(keys, p);
      const packet = await seal(keys, id, p, enc.encode(text));
      expect((await remote.put(id, p in originals ? 1 : 0, packet, packet.length)).ok).toBe(true);
    }
    return { mac, lib, files, keys, remote, before: mac.state.seq };
  }

  test.each([
    ["old.md", "OLD.md"], ["é.md", "e\u0301.md"], ["n", "n/a.md"], ["n/a.md", "n"], ["notes/one.md", "Notes/two.md"],
  ] as const)("a blocked overlapping move keeps %s intact until %s can land", async (from, to) => {
    const { mac, files, before } = await incomingMove({ [from]: "original" }, { [to]: "edited" });
    const write = files.write;
    files.write = async (p, b, prior) => {
      if (p === to) throw new BlockedPath(p);
      await write(p, b, prior);
    };
    expect((await sync(mac)).refused).toContain(to);
    expect(await files.list()).toContain(from);
    expect(dec.decode((await files.read(from))!)).toBe("original");
    expect(mac.state.seq).toBe(before);
    mac.state = checkedState(JSON.parse(JSON.stringify(mac.state)));
    files.write = write;
    expect((await sync(mac)).pending).toBeUndefined();
    expect(await files.list()).not.toContain(from);
    expect(await files.list()).toContain(to);
    expect(dec.decode((await files.read(to))!)).toBe("edited");
  });

  test.each(["landed", "blocked", "restarted"])("an edit through an open file survives an overlapping move (%s)", async (phase) => {
    const { closeSync, openSync, readdirSync, readFileSync, writeSync } = await import("node:fs");
    const to = "page/one.md";
    const { mac, lib, keys, files } = await incomingMove({ page: "original" }, { [to]: "replacement" });
    const fd = openSync(join(lib.root, "page"), "a");
    try {
      if (phase === "restarted") {
        await files.displace!("page", enc.encode("original"), await fileId(keys, "page"));
        writeSync(fd, " and my edit");
        mac.files = folderFiles(lib);
        mac.state = checkedState(JSON.parse(JSON.stringify(mac.state)));
      } else {
        const write = files.write;
        files.write = async (p, bytes, prior) => {
          if (p === to) {
            writeSync(fd, " and my edit");
            if (phase === "blocked") {
              await write("page", enc.encode("another draft"), null);
              throw new BlockedPath(to);
            }
          }
          await write(p, bytes, prior);
        };
      }
      const result = await sync(mac);
      expect(result.replaced).toBeUndefined();
      expect(await mac.files.read(phase === "blocked" ? "page" : to)).toEqual(enc.encode(phase === "blocked" ? "another draft" : "replacement"));
      const conflicts = join(lib.root, ".ore", "conflicts");
      const [time] = readdirSync(conflicts);
      const draft = join(conflicts, time!, "page");
      expect(result.savedEdits).toEqual([`.ore/conflicts/${time}/page`]);
      expect(readFileSync(draft, "utf8")).toBe("original and my edit");
      writeSync(fd, " plus more");
      expect(readFileSync(draft, "utf8")).toBe("original and my edit plus more");
      expect((await mac.files.list()).some((p) => p.startsWith(".ore"))).toBe(false);
    } finally {
      closeSync(fd);
    }
  });

  test("reopening an interrupted move offline still points to the late edit", async () => {
    const { openSync, closeSync, writeSync, readFileSync } = await import("node:fs");
    const { mac, lib, files, keys, remote } = await incomingMove({ page: "original" }, { "page/one.md": "replacement" });
    const fd = openSync(join(lib.root, "page"), "a");
    try {
      await files.displace!("page", enc.encode("original"), await fileId(keys, "page"));
      writeSync(fd, " plus edits");
    } finally { closeSync(fd); }
    remote.changes = async () => { throw new Error("Can’t reach Ore Cloud. Check your connection."); };
    const err = await sync({ ...mac, files: folderFiles(lib) }).then(() => "", (e: Error) => e.message);
    expect(err).toContain("Can’t reach Ore Cloud");
    const saved = err.match(/\.ore\/conflicts\/[^/]+\/page/)?.[0];
    expect(saved).toBeTruthy();
    expect(readFileSync(join(lib.root, saved!), "utf8")).toBe("original plus edits");
  });

  test.each([["file", "sub/" + "a".repeat(300)], ["folder", "a".repeat(300) + "/b.md"]] as const)("a rejected child name (%s) cannot leave an empty directory in place of the original file", async (_kind, part) => {
    const to = "page/" + part;
    const { mac, files } = await incomingMove({ page: "original" }, { [to]: "replacement" });
    expect((await sync(mac)).refused).toContain(to);
    expect(await files.list()).toContain("page");
    expect(await files.read("page")).toEqual(enc.encode("original"));
  });

  test.each(["changed", "blocked", "disk full"] as const)("a draft arriving while the destination is %s survives the rollback", async (failure) => {
    const to = "page/one.md";
    const { mac, keys, files } = await incomingMove({ page: "original" }, { [to]: "replacement" });
    const write = files.write;
    files.write = async (p, bytes, prior) => {
      if (p !== to) return write(p, bytes, prior);
      await write("page", enc.encode("new draft"), null);
      if (failure === "changed") throw new Changed(to);
      if (failure === "blocked") throw new BlockedPath(to);
      throw new Error("disk full");
    };
    if (failure === "disk full") await expect(sync(mac)).rejects.toThrow("disk full");
    else expect((await sync(mac)).pending).toBe(true);
    expect(await files.read("page")).toEqual(enc.encode("new draft"));
    expect(mac.state.files[await fileId(keys, "page")]?.hash).toBeTruthy();
  });

  test.each(["before writing", "directory created", "draft saved"] as const)("a Mac reopened offline after the name was cleared (%s) has its file", async (phase) => {
    const path = "notes/one.md";
    const { mac, lib, files, keys, remote } = await incomingMove({ [path]: "original" }, { "Notes/one.md": "new" });
    const saved = JSON.stringify(mac.state);
    // Termination after setting the first name aside. No finally or network is available.
    await files.displace!(path, enc.encode("original"), await fileId(keys, path));
    if (phase === "draft saved") await files.write(path, enc.encode("draft"), null);
    if (phase === "directory created") mkdirSync(join(lib.root, path, "child"), { recursive: true });
    remote.changes = async () => { throw new Error("offline"); };
    const reopened = { keys, remote, files: folderFiles(lib), state: checkedState(JSON.parse(saved)) };
    await expect(sync(reopened)).rejects.toThrow("offline");
    expect(await reopened.files.read(path)).toEqual(enc.encode(phase === "draft saved" ? "draft" : "original"));
  });

  test("a folder spelling change waits for both notes even when the second one is blocked", async () => {
    const { mac, files, before } = await incomingMove(
      { "notes/a.md": "a", "notes/b.md": "b" }, { "Notes/a.md": "new Notes/a.md", "Notes/b.md": "new Notes/b.md" },
    );
    const write = files.write;
    files.write = async (p, bytes, prior) => {
      if (p === "Notes/b.md") throw new BlockedPath(p);
      await write(p, bytes, prior);
    };
    expect((await sync(mac)).refused).toContain("Notes/b.md");
    const listed = (await files.list()).filter((p) => p.toLowerCase().startsWith("notes/"));
    expect(listed).toHaveLength(2);
    expect(await files.read(listed.find((p) => p.endsWith("/b.md"))!)).toEqual(enc.encode("b"));
    expect(mac.state.seq).toBeLessThanOrEqual(before + 1);
    mac.state = checkedState(JSON.parse(JSON.stringify(mac.state)));
    files.write = write;
    expect((await sync(mac)).pending).toBeUndefined();
    for (const p of ["Notes/a.md", "Notes/b.md"]) expect(await files.read(p)).toEqual(enc.encode("new " + p));
    expect((await files.list()).filter((p) => p.toLowerCase().startsWith("notes/")).sort()).toEqual(["Notes/a.md", "Notes/b.md"]);
  });

  test.each(["present", "missing"] as const)("ten held siblings during a mixed-case folder retry are %s", async (status) => {
    const paths = Array.from({ length: 11 }, (_, i) => i + ".md");
    const { mac, files } = await incomingMove(
      Object.fromEntries(paths.map((p) => ["notes/" + p, p])),
      Object.fromEntries(paths.map((p) => ["Notes/" + p, "edited " + p])),
    );
    const write = files.write;
    files.write = async (p, b, prior) => {
      if (p !== "Notes/0.md") throw new BlockedPath(p);
      await write(p, b, prior);
    };
    expect((await sync(mac)).refused).toContain("Notes/1.md");
    expect((await files.list()).filter((p) => p.includes("/"))).toHaveLength(11);
    mac.state = checkedState(JSON.parse(JSON.stringify(mac.state)));
    files.write = write;
    if (status === "missing") {
      for (const p of (await files.list()).filter((p) => p.includes("/") && !p.endsWith("/0.md"))) {
        await files.remove(p, await files.read(p));
      }
      // A brand-new download and a new local file cannot stand in for any original.
      await files.write("Notes/fresh.md", enc.encode("fresh"), null);
      await expect(sync(mac)).rejects.toThrow(LIBRARY_GONE);
      return;
    }
    expect((await sync(mac)).pending).toBeUndefined();
    for (const p of paths) expect(await files.read("Notes/" + p)).toEqual(enc.encode("edited " + p));
  });

  test("a checkpoint for a concurrent review merge retains the originals still changing names", async () => {
    const log = "reviews/2026-12.jsonl";
    const { mac, files, keys } = await incomingMove(
      { "notes/a.md": "a", "notes/b.md": "b", [log]: "1\n" },
      { "Notes/a.md": "new a", [log]: "1\n2\n", "Notes/b.md": "new b" },
    );
    await files.write(log, enc.encode("1\n3\n"), enc.encode("1\n"));
    const id = await fileId(keys, "notes/b.md");
    const original = mac.state.files[id]!.hash;
    const checkpoints: (string | null)[] = [];
    await sync({ ...mac, checkpoint: () => { checkpoints.push(mac.state.files[id]!.hash); } });
    expect(checkpoints.length).toBeGreaterThanOrEqual(2);
    expect(checkpoints[0]).toBe(original);
    expect(checkpoints.at(-1)).toBeNull();
    expect(await files.read(log)).toEqual(enc.encode("1\n2\n3\n"));
  });

  test("a local sibling that keeps the original directory spelling never reverses the rename upstream", async () => {
    const { mac, files, remote, keys } = await incomingMove({ "notes/one.md": "one" }, { "Notes/one.md": "updated" });
    await files.write("notes/mine.md", enc.encode("personal"), null);
    const aliases = !!(await files.read("Notes/one.md"));
    const result = await sync(mac);
    if (aliases) expect(result.refused).toContain("Notes/one.md");
    const heads = (await remote.changes(0)).entries.filter((e) => e.blob).map((e) => e.id);
    expect(heads).toContain(await fileId(keys, "Notes/one.md"));
    expect(heads).not.toContain(await fileId(keys, "notes/one.md"));
    expect(await files.read("notes/mine.md")).toEqual(enc.encode("personal"));
  });

  test("another file blocking a folder-to-file move leaves the earlier notes readable on this Mac", async () => {
    const { mac, files, before } = await incomingMove({ "notes/one.md": "one", "notes/two.md": "two" }, { notes: "both" });
    await files.write("notes/other.md", enc.encode("personal"), null);
    expect((await sync(mac)).refused).toContain("notes");
    expect(dec.decode((await files.read("notes/other.md"))!)).toBe("personal");
    expect(await files.read("notes/one.md")).toEqual(enc.encode("one"));
    expect(await files.read("notes/two.md")).toEqual(enc.encode("two"));
    expect(mac.state.seq).toBe(before);
  });

  test.each([["a.md", "A.md"], ["é.md", "e\u0301.md"], ["n", "n/a.md"], ["n/a.md", "n"]] as const)(
    "an old service cannot expose a partial change between overlapping paths %s and %s",
    async (old, next) => {
      const s = standIn();
      const [mac, phone] = await devices(2, s.remote, [{ [old]: "original" }]);
      await sync(mac!.d);
      await sync(phone!.d);
      mac!.map.delete(old);
      mac!.map.set(next, enc.encode("edited"));
      expect((await sync(mac!.d)).refused).toContain(next);
      await sync(phone!.d);
      expect(phone!.text()).toEqual({ [old]: "original" });
      expect(s.versions).toHaveLength(1);
    },
  );

  test.each(["reply lost", "process exit", "destination missing", "original edited"] as const)("Finder Undo after an unconfirmed removal preserves the only copy (%s)", async (failure) => {
    const s = standIn();
    const [mac, phone, joining] = await devices(3, s.remote, [{ "old.md": "only copy" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    const move = (a: string, b: string) => {
      mac!.map.set(b, mac!.map.get(a)!);
      mac!.map.delete(a);
    };
    move("old.md", "new.md");
    let checkpoint = JSON.stringify(mac!.d.state);
    mac!.d.checkpoint = () => { checkpoint = JSON.stringify(mac!.d.state); };
    mac!.d.remote = { ...s.remote, async put(...args) {
      const res = await s.remote.put(...args);
      if (!args[2]) throw new Error("offline");
      return res;
    } };
    await expect(sync(mac!.d)).rejects.toThrow("offline");
    if (failure === "destination missing") mac!.map.delete("new.md");
    else move("new.md", "old.md");
    if (failure === "original edited") mac!.map.set("old.md", enc.encode("revised"));
    mac!.d.state = checkedState(JSON.parse(failure === "reply lost" ? JSON.stringify(mac!.d.state) : checkpoint));
    mac!.d.remote = s.remote;
    const path = failure === "destination missing" ? "new.md" : "old.md";
    for (const device of [mac!, phone!, joining!]) {
      await sync(device.d);
      expect(device.text()).toEqual({ [path]: failure === "original edited" ? "revised" : "only copy" });
    }
  });

  test.each([
    ["uploaded", false], ["removing", false],
    ["uploaded over an existing file", true], ["removing after replacing an existing file", true],
  ] as const)("a concurrent removal of a second visible name cannot erase both names on an older service (%s)", async (timing, existing) => {
    const s = standIn();
    const original: Record<string, string> = { "old.md": "original" };
    if (existing) original["new.md"] = "before";
    const [mac, phone, joining] = await devices(3, s.remote, [original]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    let removed = false;
    mac!.d.remote = { ...s.remote, async put(...args) {
      const dropDuplicate = async () => {
        if (removed) return;
        await sync(phone!.d);
        expect(Object.keys(phone!.text()).sort()).toEqual(["new.md", "old.md"]);
        phone!.map.delete("new.md");
        await sync(phone!.d);
        removed = true;
      };
      if (timing.startsWith("removing") && !args[2]) await dropDuplicate();
      const res = await s.remote.put(...args);
      if (timing.startsWith("uploaded") && args[2]) await dropDuplicate();
      return res;
    } };
    await sync(mac!.d);
    expect(removed).toBe(true);
    for (const peer of [joining!, mac!, phone!]) {
      await sync(peer.d);
      expect(peer.text()).toEqual({ "new.md": "edited" });
    }
    // An intentional deletion received after the move still applies.
    phone!.map.delete("new.md");
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({});
  });

  test("a move on hold cannot mark an absent version as an uploaded destination", () => {
    const missing = { path: "new.md", version: 1, hash: null, blob: null, provisional: true as const };
    expect(() => checkedState({ ...emptyState(), files: { note: missing } })).toThrow(/sync history/);
  });

  test.each(["new", "existing"] as const)("a move on hold keeps its %s destination through retries, a restart and a peer cleanup", async (kind) => {
    const s = standIn();
    const original: Record<string, string> = { "old.md": "original" };
    if (kind === "existing") original["new.md"] = "before";
    const [mac, phone, joining] = await devices(3, s.remote, [original]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    mac!.map.set("other.md", enc.encode("unrelated"));
    const other = await fileId(mac!.d.keys, "other.md");
    mac!.d.remote = { ...s.remote, put: (...args) => args[0] === other ? Promise.resolve({ ok: false, refused: "Full" }) : s.remote.put(...args) };
    for (let i = 0; i < 2; i++) {
      expect((await sync(mac!.d)).refused).toBe("Full");
      mac!.d.state = checkedState(JSON.parse(JSON.stringify(mac!.d.state)));
    }
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "old.md": "original", "new.md": "edited" });
    phone!.map.delete("new.md");
    await sync(phone!.d);
    expect((await sync(mac!.d)).refused).toBe("Full");
    expect(mac!.text()["new.md"]).toBe("edited");
    mac!.map.delete("other.md");
    mac!.d.remote = s.remote;
    for (const device of [mac!, joining!, phone!]) {
      await sync(device.d);
      expect(device.text()).toEqual({ "new.md": "edited" });
    }
    phone!.map.delete("new.md");
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({});
  });

  test("a move on hold sends its latest edit when the service gains atomic replacements", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "original" }]);
    await sync(mac!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("first"));
    mac!.d.remote = { ...s.remote, put: (...args) => args[2] ? s.remote.put(...args) : Promise.resolve({ ok: false, refused: "Full" }) };
    expect((await sync(mac!.d)).refused).toBe("Full");
    mac!.map.set("new.md", enc.encode("latest"));
    mac!.d.remote = {
      ...s.remote, changes: async n => ({ ...await s.remote.changes(n), canReplace: true }),
      async replace([file], [source]) {
        const a = await s.remote.put(source!.id, source!.base, null, 0);
        const b = await s.remote.put(file!.id, file!.base, file!.sealed, file!.sealed.length);
        if (!a.ok || !b.ok) throw new Error("Unexpected version");
        return { ok: true, entries: [a.entry, b.entry] };
      },
    };
    expect((await sync(mac!.d)).pending).toBeUndefined();
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "new.md": "latest" });
  });

  test.each(["new edit", "lost removal reply"] as const)("a move on hold accepts a later deletion after a %s", async (why) => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "original", "new.md": "before" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    let checkpoint = "";
    mac!.d.checkpoint = () => { checkpoint = JSON.stringify(mac!.d.state); };
    mac!.d.remote = { ...s.remote, async put(...args) {
      if (!args[2] && why === "new edit") return { ok: false, refused: "Full" };
      const res = await s.remote.put(...args);
      if (!args[2]) throw new Error("offline");
      return res;
    } };
    if (why === "new edit") expect((await sync(mac!.d)).refused).toBe("Full");
    else await expect(sync(mac!.d)).rejects.toThrow("offline");
    mac!.d.state = checkedState(JSON.parse(checkpoint));
    mac!.d.remote = s.remote;
    await sync(phone!.d);
    if (why === "new edit") {
      phone!.map.set("new.md", enc.encode("peer's next edit"));
      await sync(phone!.d);
    }
    phone!.map.delete("new.md");
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({});
  });

  test("a lost reply from an old log cannot acknowledge the same filename in a new library", async () => {
    const server = standIn();
    const [mac] = await devices(1, { ...server.remote, changes: async n => ({ ...await server.remote.changes(n), log: "first" }) }, [{ "old.md": "original" }]);
    await sync(mac!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    mac!.d.remote.put = async (...args) => {
      const res = await server.remote.put(...args);
      if (!args[2]) throw new Error("offline");
      return res;
    };
    await expect(sync(mac!.d)).rejects.toThrow("offline");

    const next = standIn();
    const phone = memFiles({ "new.md": "edited" });
    await sync({ keys: mac!.d.keys, files: phone.files, remote: next.remote, state: emptyState() });
    mac!.d.remote = { ...next.remote, changes: async n => ({ ...await next.remote.changes(n), log: "second" }) };
    mac!.map.set("new.md", enc.encode("an old local draft"));
    expect((await sync(mac!.d)).replaced).toEqual(["new.md"]);
    expect(mac!.text()).toEqual(phone.text());
    expect(mac!.kept.get("new.md")).toBe("an old local draft");
  });

  test("a draft edited during the upload reaches the peer before the move reports success", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "original" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    mac!.d.remote = { ...s.remote, async put(...args) {
      const res = await s.remote.put(...args);
      if (args[2]) mac!.map.set("new.md", enc.encode("revised"));
      return res;
    } };
    expect((await sync(mac!.d)).pending).toBeUndefined();
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "new.md": "revised" });
  });

  test("a device saves incoming replacements before removing a local original", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "original" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("edited"));
    await sync(mac!.d);
    phone!.d.checkpoint = () => { throw new Error("disk full"); };
    await expect(sync(phone!.d)).rejects.toThrow("disk full");
    expect(phone!.text()["old.md"]).toBe("original");
    delete phone!.d.checkpoint;
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "new.md": "edited" });
  });

  test("a refused move keeps the old file on a peer and a new device until the edited replacement lands", async () => {
    const s = standIn();
    const [mac, phone, joining] = await devices(3, s.remote, [{ "old.md": "original" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("rewritten"));
    const before = mac!.d.state.lastComplete;
    mac!.d.remote = { ...s.remote, put: (...args) => args[2] ? Promise.resolve({ ok: false, refused: "Full" }) : s.remote.put(...args) };
    for (const peer of [phone!, joining!]) {
      expect((await sync(mac!.d)).refused).toBe("Full");
      mac!.d.state = checkedState(JSON.parse(JSON.stringify(mac!.d.state)));
      expect(mac!.d.state.lastComplete).toBe(before);
      await sync(peer.d);
      expect(peer.text()).toEqual({ "old.md": "original" });
    }
    expect(s.versions).toHaveLength(1);
    mac!.d.remote = s.remote;
    await sync(mac!.d);
    for (const peer of [phone!, joining!]) {
      await sync(peer.d);
      expect(peer.text()).toEqual({ "new.md": "rewritten" });
    }
    expect(s.versions.map((e) => !!e.blob)).toEqual([true, true, false]);
  });

  test.each(["evicted", "vanished", "offline", "refused", "conflict"] as const)("a move onto an existing note waits for the destination when it is %s", async (why) => {
    const s = standIn();
    const original = { "old.md": "one", "new.md": "two" };
    const [mac, phone] = await devices(2, s.remote, [original]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("new.md", enc.encode("three"));
    const read = mac!.d.files.read;
    if (why === "evicted" || why === "vanished") mac!.d.files.read = async () => {
      if (why === "evicted") throw new Away();
      return null;
    };
    mac!.d.remote = { ...s.remote, async put(...args) {
      if (!args[2]) return s.remote.put(...args);
      if (why === "offline") throw new Error("offline");
      if (why === "conflict") return { ok: false, current: s.head.get(args[0])! };
      return { ok: false, refused: "Full" };
    } };
    if (why === "offline") await expect(sync(mac!.d)).rejects.toThrow("offline");
    else if (why === "refused") expect((await sync(mac!.d)).refused).toBe("Full");
    else expect((await sync(mac!.d)).pending).toBe(true);
    await sync(phone!.d);
    expect(phone!.text()).toEqual(original);
    mac!.d.files.read = read;
    mac!.d.remote = s.remote;
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "new.md": "three" });
  });

  test("a new path or a restored source appearing during an upload forces another scan before any removal", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "old.md": "one", "other.md": "two" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("old.md");
    mac!.map.set("other.md", enc.encode("keep"));
    const other = await fileId(mac!.d.keys, "other.md");
    mac!.d.remote = { ...s.remote, async put(...args) {
      if (args[0] === other) mac!.map.set("new.md", enc.encode("three"));
      else if (args[2]) return { ok: false, refused: "Full" };
      return s.remote.put(...args);
    } };
    const result = await sync(mac!.d);
    expect(result.refused || result.pending).toBeTruthy();
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "old.md": "one", "other.md": "keep" });
    mac!.map.set("old.md", enc.encode("restored"));
    mac!.d.remote = s.remote;
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual({ "old.md": "restored", "new.md": "three", "other.md": "keep" });
    expect(s.versions.some((e) => e.blob === null)).toBe(false);
  });

  test("a refused file can be the replacement for a missing one, but a small edit still goes", async () => {
    const s = standIn(250);
    const [mac] = await devices(1, s.remote, [{ "old.md": "o".repeat(100), "n.md": "a" }]);
    expect((await sync(mac!.d)).refused).toBeUndefined();
    mac!.map.set("aaa-big.md", enc.encode("x".repeat(200)));
    mac!.map.delete("old.md");
    mac!.map.set("n.md", enc.encode("edited"));
    const r = await sync(mac!.d);
    expect(r.refused).toMatch(/1 GB/);
    const ids = new Set([...s.head.values()].filter((e) => e.blob).map((e) => e.id));
    expect(ids.size).toBe(2);
    const note = await fileId(mac!.d.keys, "n.md");
    expect(mac!.d.state.files[note]!.version).toBe(2);
    expect(ids.has(await fileId(mac!.d.keys, "old.md"))).toBe(true);
    mac!.map.delete("aaa-big.md");
    expect((await sync(mac!.d)).refused).toBeUndefined();
    expect([...s.head.values()].filter((e) => e.blob).map((e) => e.id)).toEqual([note]);
  });

  for (const [where, here, there] of [
    ["neither device", "", ""],
    ["the phone", "\nNew", ""],
    ["the Mac", "", "\nLater"],
    ["both devices", "\nNew", "\nLater"],
  ] as const) {
    test(`a merged note landed before shutdown, then ${where} appended before retry: each addition appears once`, async () => {
      const s = standIn();
      const path = "items/a/notes.md";
      const [mac, phone] = await devices(2, s.remote, [{ [path]: "Notes" }]);
      await sync(mac!.d);
      await sync(phone!.d);
      mac!.map.set(path, enc.encode("Notes\nMac"));
      phone!.map.set(path, enc.encode("Notes\nPhone"));
      await sync(mac!.d);
      let saved = structuredClone(phone!.d.state);
      const interrupted: Files = {
        ...phone!.files,
        async write(...args) {
          await phone!.files.write(...args);
          throw new Error("interrupted after replace");
        },
      };
      const checkpoint = () => { saved = structuredClone(phone!.d.state); };
      await expect(sync({ ...phone!.d, files: interrupted, checkpoint })).rejects.toThrow("interrupted after replace");
      expect(phone!.text()[path]).toBe("Notes\nPhone\nMac");
      phone!.d.state = saved;
      phone!.map.set(path, enc.encode(phone!.text()[path] + here));
      mac!.map.set(path, enc.encode(mac!.text()[path] + there));
      await sync(mac!.d);
      expect((await sync(phone!.d)).conflicts).toEqual([]);
      await sync(mac!.d);
      expect(mac!.text()[path]).toBe("Notes\nPhone\nMac" + here + there);
      expect(phone!.text()).toEqual(mac!.text());
    });
  }

  test("a shutdown before replacement leaves the original base for the next merge", async () => {
    const { remote } = standIn();
    const path = "items/a/notes.md";
    const [mac, phone] = await devices(2, remote, [{ [path]: "Notes" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set(path, enc.encode("Notes\nMac"));
    phone!.map.set(path, enc.encode("Notes\nPhone"));
    await sync(mac!.d);
    const files = { ...phone!.files, async write() { throw new Error("before replace"); } };
    await expect(sync({ ...phone!.d, files })).rejects.toThrow("before replace");
    phone!.map.set(path, enc.encode("Notes\nPhone\nNew"));
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()[path]).toBe("Notes\nPhone\nNew\nMac");
    expect(phone!.text()).toEqual(mac!.text());
  });

  test("losing the connection while fetching a note’s common version leaves both edits for the next sync", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "items/a/notes.md": "a\nb\nc" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    const base = s.versions[0]!.blob;
    mac!.map.set("items/a/notes.md", enc.encode("A\nb\nc"));
    phone!.map.set("items/a/notes.md", enc.encode("a\nb\nC"));
    await sync(mac!.d);
    const saved = structuredClone(phone!.d.state);
    const offline: Remote = {
      ...s.remote,
      async blob(name) {
        if (name === base) throw new Error("offline");
        return s.remote.blob(name);
      },
    };
    await expect(sync({ ...phone!.d, remote: offline })).rejects.toThrow("offline");
    expect(phone!.d.state).toEqual(saved);
    expect(phone!.text()["items/a/notes.md"]).toBe("a\nb\nC");
    expect(s.versions).toHaveLength(2);
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()["items/a/notes.md"]).toBe("A\nb\nC");
    expect(phone!.text()).toEqual(mac!.text());
  });

  test("a device that lost its sync history never overwrites newer work: the server's copy stands and its own is set aside (F2163)", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "skills.yaml": "x: 1", "items/a/meta.json": '{"title":"Old"}', "items/a/doc.md": "same" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("items/a/meta.json", enc.encode('{"title":"New"}'));
    await sync(mac!.d);
    // The phone's page storage was cleared: its files are as they last synced, its history is gone.
    phone!.d.state = emptyState();
    const r = await sync(phone!.d);
    expect(r.replaced).toEqual(["items/a/meta.json"]);
    expect(r.conflicts).toEqual([]);
    expect(Object.fromEntries(phone!.kept)).toEqual({ "items/a/meta.json": '{"title":"Old"}' });
    await sync(mac!.d);
    expect(mac!.text()["items/a/meta.json"]).toBe('{"title":"New"}');
    expect(phone!.text()).toEqual(mac!.text());
    expect(mac!.kept.size).toBe(0);
    // Nothing more to say or set aside on the next sync.
    expect((await sync(phone!.d)).replaced).toBeUndefined();
    expect(phone!.kept.size).toBe(1);
  });

  test("two devices in step that each made the same new note: the later sync's stands and the other is a version, as before (F2163)", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "skills.yaml": "x: 1" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("items/a/notes.md", enc.encode("mac's first note"));
    phone!.map.set("items/a/notes.md", enc.encode("phone's first note"));
    await sync(mac!.d);
    const r = await sync(phone!.d);
    expect(r.conflicts).toEqual(["items/a/notes.md"]);
    expect(r.replaced).toBeUndefined();
    expect(phone!.kept.size).toBe(0);
    await sync(mac!.d);
    expect(mac!.text()["items/a/notes.md"]).toBe("phone's first note");
  });

  test("a base the server no longer keeps (offline past its 30 days): the server's copy stands, this device's is set aside, and sync doesn't stall", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set("n.md", enc.encode("mac"));
    phone!.map.set("n.md", enc.encode("phone"));
    await sync(mac!.d);
    s.blobs.delete(phone!.d.state.files[Object.keys(phone!.d.state.files)[0]!]!.blob!);
    expect((await sync(phone!.d)).replaced).toEqual(["n.md"]);
    await sync(mac!.d);
    expect(mac!.text()).toEqual({ "n.md": "mac" });
    expect(phone!.text()).toEqual({ "n.md": "mac" });
    expect(Object.fromEntries(phone!.kept)).toEqual({ "n.md": "phone" });
  });

  test("another device winning every round: the sync says changes still wait", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "n.md": "a" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    let n = 0;
    const racing: Remote = {
      ...s.remote,
      put: async (...a) => {
        mac!.map.set("n.md", enc.encode(`mac ${++n}`));
        await sync(mac!.d);
        return s.remote.put(...a);
      },
    };
    phone!.map.set("n.md", enc.encode("phone"));
    expect((await sync({ ...phone!.d, remote: racing })).pending).toBe(true);
    expect((await sync(phone!.d)).pending).toBeUndefined();
  });

  test("a file this device can't read now (iCloud took it off the disk) is never sent as a delete, and what came for it waits", async () => {
    const { remote, head } = standIn();
    const [a, b] = await devices(2, remote, [{ "n.md": "one\n" }]);
    await sync(a!.d);
    await sync(b!.d);
    const away = new Set(["n.md"]);
    const read = a!.files.read;
    a!.files.read = async (p) => {
      if (away.has(p)) throw new Away(p);
      return read(p);
    };
    b!.map.set("n.md", enc.encode("two\n"));
    await sync(b!.d);
    const r = await sync(a!.d);
    expect([...head.values()].every((e) => e.blob)).toBe(true);
    expect(r.pending).toBe(true);
    expect(a!.text()["n.md"]).toBe("one\n");
    away.clear();
    await sync(a!.d);
    expect(a!.text()["n.md"]).toBe("two\n");
  });

  test("a write that met an edit here is taken next sync, even when the edit put the file back as it last synced", async () => {
    const { remote } = standIn();
    const [a, b] = await devices(2, remote, [{ "n.md": "one\n" }]);
    await sync(a!.d);
    await sync(b!.d);
    b!.map.set("n.md", enc.encode("one\ntwo\n"));
    await sync(b!.d);
    // The app writes the file during the sync's write, back to what it last synced (an undo).
    a!.map.set("n.md", enc.encode("one\nmine\n"));
    const write = a!.files.write;
    a!.files.write = async () => {
      a!.map.set("n.md", enc.encode("one\n"));
      throw new Changed("n.md");
    };
    await sync(a!.d);
    a!.files.write = write;
    await sync(a!.d);
    expect(a!.text()["n.md"]).toBe("one\ntwo\n");
  });

  test("a library sealed under another key says so in words, not a crypto error", async () => {
    const { remote } = standIn();
    const [a] = await devices(1, remote, [{ "n.md": "one\n" }]);
    await sync(a!.d);
    const other = { keys: await keysFrom(newLibraryKey()), remote, files: memFiles().files, state: emptyState() };
    await expect(sync(other)).rejects.toThrow(/code/);
  });

  test("a long pull says how far it is after each file, with the state already holding what came, so a save then resumes there", async () => {
    const { remote } = standIn();
    const [a, b] = await devices(2, remote, [{ "a.md": "1", "b.md": "2", "c.md": "3" }]);
    await sync(a!.d);
    const told: [number, number, number][] = [];
    b!.d.progress = async (done, of) => void told.push([done, of, Object.keys(b!.d.state.files).length]);
    await sync(b!.d);
    expect(told).toEqual([
      [1, 3, 1],
      [2, 3, 2],
      [3, 3, 3],
    ]);
    // Saved after the second file and closed: the next sync takes only the third.
    const c = { ...b!.d, state: emptyState(), files: memFiles({ "a.md": "1", "b.md": "2" }).files };
    told.length = 0;
    b!.d.progress = undefined;
    const saved = structuredClone(b!.d.state);
    delete saved.files[Object.keys(saved.files).find((id) => saved.files[id]!.path === "c.md")!];
    saved.seq = 2;
    c.state = saved;
    c.progress = async (done, of) => void told.push([done, of, 0]);
    await sync(c);
    expect(told.map(([d, o]) => [d, o])).toEqual([[1, 1]]);
  });

  test("a picture sent as its text form (a data URL, even wrapped twice) is healed to its bytes on both devices (F1259)", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
    const url = (b: Uint8Array) => enc.encode(`data:image/jpeg;base64,${btoa(String.fromCharCode(...b))}`);
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote);
    // The Mac already holds a picture the phone sent back as text, twice over (what reached Tyler's Mac).
    mac!.map.set("items/a/thumbnail.jpg", url(url(jpeg)));
    await sync(mac!.d);
    expect(mac!.map.get("items/a/thumbnail.jpg")).toEqual(jpeg);
    await sync(phone!.d);
    expect(phone!.map.get("items/a/thumbnail.jpg")).toEqual(jpeg);
    // And one that comes in as text from a device without the fix is written as its bytes.
    const [, other] = await devices(2, s.remote);
    other!.d.keys = mac!.d.keys;
    other!.map.set("items/b/course-cover.png", url(jpeg));
    await sync(other!.d);
    await sync(phone!.d);
    expect(phone!.map.get("items/b/course-cover.png")).toEqual(jpeg);
    // A note that happens to start with a data URL stays as it is.
    mac!.map.set("items/a/notes.md", url(jpeg));
    await sync(mac!.d);
    expect(mac!.map.get("items/a/notes.md")).toEqual(url(jpeg));
  });

  test("nothing changed: a sync is one small request", async () => {
    const s = standIn();
    const [mac] = await devices(1, s.remote, [{ "a.md": "a" }]);
    await sync(mac!.d);
    let calls = 0;
    const counted = { ...s.remote, changes: (n: number) => (calls++, s.remote.changes(n)), put: (...a: Parameters<Remote["put"]>) => (calls++, s.remote.put(...a)) };
    await sync({ ...mac!.d, remote: counted });
    expect(calls).toBe(1);
  });
});

// Devices editing, going offline and coming back in orders nobody wrote down (as review-session.test.ts does).
// ORE_ORDERS=2000 runs it deep.
describe("orders nobody wrote down", () => {
  const FILES = ["a.md", "b.md", "m.json", "p.png"] as const;
  type Op =
    | { kind: "insert"; dev: number; file: number; at: number }
    | { kind: "change"; dev: number; file: number; at: number }
    | { kind: "remove"; dev: number; file: number }
    | { kind: "sync"; dev: number }
    /** The device's next request to the server is lost: before the server saw it, or after (the answer lost). */
    | { kind: "drop"; dev: number; after: boolean };
  const dev = fc.integer({ min: 0, max: 2 });
  const file = fc.integer({ min: 0, max: FILES.length - 1 });
  const op: fc.Arbitrary<Op> = fc.oneof(
    fc.record({ kind: fc.constant("insert" as const), dev, file, at: fc.nat(8) }),
    fc.record({ kind: fc.constant("change" as const), dev, file, at: fc.nat(8) }),
    fc.record({ kind: fc.constant("remove" as const), dev, file }),
    fc.record({ kind: fc.constant("sync" as const), dev }),
    fc.record({ kind: fc.constant("drop" as const), dev, after: fc.boolean() }),
  );
  /** The server as one device reaches it, over a line that can drop a request. */
  const flaky = (remote: Remote) => {
    const line = { drop: null as null | "before" | "after" };
    const call = async <T,>(go: () => Promise<T>) => {
      const drop = line.drop;
      line.drop = null;
      if (drop === "before") throw new Error("offline");
      const out = await go();
      if (drop === "after") throw new Error("the answer was lost");
      return out;
    };
    const r: Remote = { changes: (n) => call(() => remote.changes(n)), blob: (b) => call(() => remote.blob(b)), put: (...a) => call(() => remote.put(...a)) };
    return { r, line };
  };

  test("every device ends with the same files, and a line only ever added on any device is in them, whatever requests were lost", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(op, { maxLength: Number(process.env.ORE_ORDERS_LEN ?? 30) }), async (ops) => {
        const s = standIn();
        const lines = [flaky(s.remote), flaky(s.remote), flaky(s.remote)];
        // The notes start on every device, so a line added later has a version to merge from.
        const ds = await devices(3, s.remote, [{ "a.md": "start", "b.md": "start" }]);
        for (const d of ds) await sync(d.d);
        ds.forEach((d, i) => (d.d.remote = lines[i]!.r));
        let token = 0;
        const inserted = new Map<string, string[]>();
        const touched = new Set<string>();
        for (const o of ops) {
          if (o.kind === "sync") {
            await sync(ds[o.dev]!.d).catch(() => {});
            continue;
          }
          if (o.kind === "drop") {
            lines[o.dev]!.line.drop = o.after ? "after" : "before";
            continue;
          }
          const name = FILES[o.file]!;
          const m = ds[o.dev]!.map;
          const t = `${"mac phone pad".split(" ")[o.dev]}-${++token}`;
          if (o.kind === "remove") {
            if (m.has(name)) touched.add(name);
            m.delete(name);
          } else if (name === "p.png") {
            touched.add(name);
            m.set(name, new Uint8Array([0, token % 256, o.dev]));
          } else if (name === "m.json") {
            touched.add(name);
            const obj = m.has(name) ? JSON.parse(dec.decode(m.get(name)!)) : {};
            obj[`k${o.at % 3}`] = t;
            m.set(name, enc.encode(JSON.stringify(obj, null, 2)));
          } else {
            const lines = m.has(name) ? dec.decode(m.get(name)!).split("\n") : [];
            const at = lines.length ? o.at % (lines.length + (o.kind === "insert" ? 1 : 0)) : 0;
            if (o.kind === "insert" || !lines.length) {
              lines.splice(at, 0, t);
              inserted.set(name, [...(inserted.get(name) ?? []), t]);
            } else {
              touched.add(name);
              lines[at] = t;
            }
            m.set(name, enc.encode(lines.join("\n")));
          }
        }
        // Everyone comes back online.
        for (const l of lines) l.line.drop = null;
        for (let round = 0; round < 2; round++) for (const d of ds) await sync(d.d);
        const [first, ...rest] = ds.map((d) => d.text());
        for (const r of rest) expect(r).toEqual(first!);
        for (const [name, tokens] of inserted) {
          if (touched.has(name)) continue;
          for (const t of tokens) expect(first![name] ?? "").toContain(t);
        }
      }),
      { numRuns: Number(process.env.ORE_ORDERS ?? 200) },
    );
  });
});

test("a conflict keeps the other note accessible after restart, without saving its text in state", async () => {
  const s = standIn();
  const path = "skills/writing/notes.md";
  const [a, b] = await devices(2, s.remote, [{ [path]: "base" }]);
  await sync(a!.d);
  await sync(b!.d);
  a!.map.set(path, enc.encode("first edit"));
  b!.map.set(path, enc.encode("second edit"));
  await sync(a!.d);
  await sync(b!.d);
  const { recoverNote } = await import("../src/sync/client.ts");
  const state = JSON.parse(JSON.stringify(b!.d.state));
  expect(JSON.stringify(state)).not.toContain("first edit");
  const v = state.notes.find((n: { conflict?: boolean }) => n.conflict);
  expect(await recoverNote({ ...b!.d, state }, v.blob)).toBe("first edit");
  expect(b!.text()[path]).toBe("second edit");
  await expect(recoverNote(b!.d, "unknown")).rejects.toThrow(/available/);
  s.blobs.delete(v.blob);
  await expect(recoverNote(b!.d, v.blob)).rejects.toThrow();
});

test("one busy note cannot evict another note’s only conflict from Note history (F1303)", async () => {
  const s = standIn();
  const quiet = "skills/writing/notes.md", busy = "items/2026/a/notes.md";
  const [mac, phone] = await devices(2, s.remote, [{ [quiet]: "base", [busy]: "base" }]);
  await sync(mac!.d);
  await sync(phone!.d);
  for (let i = 0; i <= 21; i++) {
    const path = i ? busy : quiet;
    mac!.map.set(path, enc.encode("Mac " + i));
    phone!.map.set(path, enc.encode("Phone " + i));
    await sync(mac!.d);
    expect((await sync(phone!.d)).conflicts).toEqual([path]);
    await sync(mac!.d);
  }
  const versions = phone!.d.state.notes!.filter((v) => v.conflict);
  expect(versions).toHaveLength(20);
  expect(versions.at(-1)!.path).toBe(quiet);
  expect(await recoverNote(phone!.d, versions.at(-1)!.blob)).toBe("Mac 0");
  expect(await recoverNote(phone!.d, versions[0]!.blob)).toBe("Mac 21");
  expect(phone!.text()[quiet]).toBe("Phone 0");
});

// F1703
test("one failed share retried separately on the Mac and iPhone converges on one filed source", async () => {
  const { commands } = await import("../../cli/src/commands.ts");
  const { queueLink, queuedLinks } = await import("../src/inbox.ts");
  const { importOnPhone } = await import("../src/ingest/index.ts");
  const { itemDirs, listItems, sourceFile } = await import("../src/items.ts");
  const { readFileSync } = await import("node:fs");
  const { remote } = standIn();
  const keys = await keysFrom(newLibraryKey());
  const phone = await tempLibrary(), mac = await tempLibrary();
  const connect = (lib: typeof phone) => {
    const state = emptyState();
    return () => sync({ keys, remote, files: folderFiles(lib), state });
  };
  const phoneSync = connect(phone), macSync = connect(mac);
  const before = { fetch: globalThis.fetch, device: process.env.ORE_DEVICE, root: process.env.ORE_LIBRARY, enrich: process.env.ORE_NO_ENRICH };
  const capture = () => importOnPhone(phone, async (work) => work());
  try {
    process.env.ORE_DEVICE = "iphone";
    process.env.ORE_NO_ENRICH = "1";
    process.env.ORE_LIBRARY = mac.root;
    let offline = true;
    globalThis.fetch = Object.assign(async () => {
      if (offline) throw new Error("offline");
      const title = process.env.ORE_DEVICE === "iphone" ? "Spacing" : "Spacing in practice";
      const page = "<html><head><title>" + title + "</title></head><body><article><h1>" + title + "</h1><p>" +
        "Space each practice session over several days to remember the lesson. ".repeat(15) + "</p></article></body></html>";
      return new Response(page, { headers: { "content-type": "text/html" } });
    }, { preconnect: before.fetch.preconnect }) as typeof fetch;
    const shared = queueLink(phone, "https://example.org/lesson", ["learning"]);
    expect((await capture()).failed[0]?.id).toBe(shared.id);
    await phoneSync();
    await macSync();
    expect(queuedLinks(mac)[0]?.id).toBe(shared.id);
    // The devices are apart again and the page's title changed between downloads.
    offline = false;
    expect((await capture()).added).toHaveLength(1);
    process.env.ORE_DEVICE = "mac";
    expect((await commands.inbox!.run([], { import: true, json: true })).data).toMatchObject({ added: [{ inbox: shared.id }] });
    await macSync();
    await phoneSync();
    await macSync();
    for (const lib of [phone, mac]) {
      expect(queuedLinks(lib)).toEqual([]);
      expect(itemDirs(lib)).toHaveLength(1);
      const [item] = listItems(lib);
      expect(item!.meta).toMatchObject({ url: shared.url, skills: ["learning"] });
      expect(item!.body).toContain("Space each practice session");
      expect(readFileSync(sourceFile(item!)!, "utf8")).toContain("remember the lesson.");
    }
    expect(listItems(mac)[0]!.meta.id).toBe(listItems(phone)[0]!.meta.id);
  } finally {
    globalThis.fetch = before.fetch;
    for (const [key, value] of Object.entries({ ORE_DEVICE: before.device, ORE_LIBRARY: before.root, ORE_NO_ENRICH: before.enrich })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

describe("a library that lost its files", () => {
  const withCards: Record<string, string> = { "skills.yaml": "skills: []\n" };
  for (let i = 0; i < 12; i++) withCards[`cards/c${i}.md`] = `question: ${i}\n`;

  const note = "items/2026/a/notes.md";
  async function linked(start = withCards) {
    const server = standIn();
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    return { server, mac: mac!, phone: phone! };
  }

  test.each(["skills.yaml", "cards/"])("losing %s during a pull pauses sync before sending deletes", async (missing) => {
    const { server, mac, phone } = await linked();

    // F-new-sync-folder-rescan. The first listing was complete. Files disappear while the Mac waits for changes.
    mac.d.remote = {
      ...server.remote,
      async changes(since) {
        for (const path of mac.map.keys()) if (path.startsWith(missing)) mac.map.delete(path);
        return server.remote.changes(since);
      },
    };
    await expect(sync(mac.d)).rejects.toThrow(LIBRARY_GONE);
    expect([...server.head.values()].filter((e) => e.blob === null)).toEqual([]);
    await sync(phone.d);
    expect(phone.text()).toEqual(withCards);
  });

  // F-new-sync-arrival-masks-loss. The phone saves incoming files and history even if a pull stops.
  test("a new note cannot hide the loss of every original exercise, even across a restart", async () => {
    const { server, mac, phone } = await linked();
    mac.map.set(note, enc.encode("first draft"));
    await sync(mac.d);
    phone.d.progress = () => {
      for (const path of phone.map.keys()) if (path.startsWith("cards/")) phone.map.delete(path);
    };
    await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    expect(phone.text()[note]).toBe("first draft");

    delete phone.d.progress;
    phone.d.state = checkedState(JSON.parse(JSON.stringify(phone.d.state)));
    await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    expect(server.versions.some((e) => e.blob === null)).toBe(false);

    // Restoring the missing folder unblocks sync without losing the shared version of the note.
    mac.map.set(note, enc.encode("second draft"));
    await sync(mac.d);
    for (const [path, text] of Object.entries(withCards)) phone.map.set(path, enc.encode(text));
    await sync(phone.d);
    expect(phone.text()).toEqual({ ...withCards, [note]: "second draft" });
  });

  test("a note received before the last upload cannot hide losing ten originals during that upload", async () => {
    const start: Record<string, string> = { ...withCards, "readme.md": "start" };
    delete start["cards/c10.md"];
    delete start["cards/c11.md"];
    const { server, mac, phone } = await linked(start);
    mac.map.set(note, enc.encode("new note"));
    await sync(mac.d);
    phone.map.set("readme.md", enc.encode("saved edit"));
    phone.d.remote = {
      ...server.remote,
      async put(...args) {
        // The scan found every original. The folder moves while the last edit uploads.
        expect(phone.text()[note]).toBe("new note");
        for (const path of phone.map.keys()) if (path.startsWith("cards/")) phone.map.delete(path);
        return server.remote.put(...args);
      },
    };
    await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    phone.d.state = checkedState(JSON.parse(JSON.stringify(phone.d.state)));
    await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    expect(server.versions.some((e) => e.blob === null)).toBe(false);
    await sync(mac.d);
    expect(mac.text()).toEqual({ ...start, [note]: "new note", "readme.md": "saved edit" });
  });

  test("ten files saved in an interrupted first pull are protected on the next pull", async () => {
    const server = standIn();
    const [mac, phone] = await devices(2, server.remote, [withCards]);
    await sync(mac!.d);
    phone!.d.progress = (done) => {
      if (done === 11) throw new Error("quit after settings and ten exercises");
    };
    await expect(sync(phone!.d)).rejects.toThrow("quit after settings and ten exercises");
    phone!.d.state = checkedState(JSON.parse(JSON.stringify(phone!.d.state)));
    expect(phone!.map.size).toBe(11);
    phone!.d.progress = () => {
      for (let i = 0; i < 10; i++) phone!.map.delete(`cards/c${i}.md`);
    };
    await expect(sync(phone!.d)).rejects.toThrow(LIBRARY_GONE);
    expect(server.versions.some((e) => e.blob === null)).toBe(false);
  });

  test("ten exercises reached on one round are protected when a competing edit forces another", async () => {
    const start: Record<string, string> = { "readme.md": "start" };
    for (let i = 0; i < 9; i++) start[`cards/c${i}.md`] = withCards[`cards/c${i}.md`]!;
    const { server, mac, phone } = await linked(start);
    mac.map.set("cards/c9.md", enc.encode("tenth"));
    await sync(mac.d);
    phone.map.set("readme.md", enc.encode("phone"));
    let race = true;
    phone.d.remote = {
      ...server.remote,
      async put(...args) {
        if (race) {
          race = false;
          expect(phone.map.has("cards/c9.md")).toBe(true);
          mac.map.set("readme.md", enc.encode("mac"));
          mac.map.set(note, enc.encode("new"));
          await sync(mac.d);
        }
        return server.remote.put(...args);
      },
    };
    phone.d.progress = () => {
      if (race) return;
      for (const path of phone.map.keys()) if (path.startsWith("cards/")) phone.map.delete(path);
    };
    await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    expect(server.versions.some((e) => e.blob === null)).toBe(false);
  });

  test.each([2, 3])("after the Mac removes %i exercises only the remaining originals count toward ten", async (removed) => {
    const { server, mac, phone } = await linked();
    for (let i = 0; i < removed; i++) mac.map.delete(`cards/c${i}.md`);
    mac.map.set(note, enc.encode("new"));
    await sync(mac.d);
    phone.d.progress = () => {
      for (const path of phone.map.keys()) if (path.startsWith("cards/")) phone.map.delete(path);
    };
    if (removed === 2) await expect(sync(phone.d)).rejects.toThrow(LIBRARY_GONE);
    else await sync(phone.d);
    expect(server.versions.filter((e) => e.blob === null)).toHaveLength(removed === 2 ? 2 : 12);
  });

  test("a new note and the peer’s intentional deletions can arrive together", async () => {
    const { server, mac, phone } = await linked();
    mac.map.set(note, enc.encode("keep this"));
    await sync(mac.d);
    // This note is now a survivor on the Mac. The phone has not yet seen it.
    for (const path of mac.map.keys()) if (path.startsWith("cards/")) mac.map.delete(path);
    await sync(mac.d);
    await sync(phone.d);
    expect(phone.text()).toEqual({ "skills.yaml": "skills: []\n", [note]: "keep this" });
    expect(mac.text()).toEqual(phone.text());
    expect(server.versions.filter((e) => e.blob === null)).toHaveLength(12);
  });

  test("an emptied library folder is never sent as deletes", async () => {
    const server = standIn();
    const start = { "skills.yaml": "skills: []\n", "cards/c1.md": "question: one\n", "items/2026/a/notes.md": "a note\n" };
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual(start);
    // The folder is there with nothing in it: a volume that isn't mounted, a restore cut off, a folder put back empty.
    mac!.map.clear();
    await expect(sync(mac!.d)).rejects.toThrow(LIBRARY_GONE);
    expect([...server.head.values()].filter((e) => e.blob === null)).toEqual([]);
    await sync(phone!.d);
    expect(phone!.text()).toEqual(start);
    // His files are back: sync goes on, and a file he really deleted still goes.
    for (const [k, v] of Object.entries(start)) mac!.map.set(k, enc.encode(v));
    mac!.map.delete("cards/c1.md");
    await sync(mac!.d);
    await sync(phone!.d);
    expect(Object.keys(phone!.text())).toEqual(["items/2026/a/notes.md", "skills.yaml"]);
  });

  test("a folder made again with only a new settings file is never sent as deletes", async () => {
    const server = standIn();
    const [mac, phone] = await devices(2, server.remote, [withCards]);
    await sync(mac!.d);
    await sync(phone!.d);
    // The folder was lost and `ore init` wrote a fresh settings file into an empty one.
    mac!.map.clear();
    mac!.map.set("skills.yaml", enc.encode("skills: []\n"));
    await expect(sync(mac!.d)).rejects.toThrow(LIBRARY_GONE);
    expect([...server.head.values()].filter((e) => e.blob === null)).toEqual([]);
    // All but one deleted by hand is his to do.
    mac!.map.set("cards/c0.md", enc.encode(withCards["cards/c0.md"]!));
    await sync(mac!.d);
    await sync(phone!.d);
    expect(Object.keys(phone!.text())).toEqual(["cards/c0.md", "skills.yaml"]);
  });
});

test("the Mac sets a replaced copy aside in .ore/conflicts, which never syncs (F2163)", async () => {
  const { readdirSync, readFileSync, writeFileSync, mkdirSync } = await import("node:fs");
  const { remote } = standIn();
  const keys = await keysFrom(newLibraryKey());
  const mac = await tempLibrary(), other = await tempLibrary();
  for (const [lib, title] of [[mac, "Mine"], [other, "Synced"]] as const) {
    mkdirSync(join(lib.root, "items/a"), { recursive: true });
    writeFileSync(join(lib.root, "items/a/meta.json"), `{"title":"${title}"}`);
  }
  await sync({ keys, remote, files: folderFiles(other), state: emptyState() });
  const r = await sync({ keys, remote, files: folderFiles(mac), state: emptyState() });
  expect(r.replaced).toContain("items/a/meta.json");
  expect(readFileSync(join(mac.root, "items/a/meta.json"), "utf8")).toBe('{"title":"Synced"}');
  const [stamp] = readdirSync(join(mac.root, ".ore/conflicts"));
  expect(readFileSync(join(mac.root, ".ore/conflicts", stamp!, "items/a/meta.json"), "utf8")).toBe('{"title":"Mine"}');
  expect((await folderFiles(mac).list()).some((p) => p.startsWith(".ore"))).toBe(false);
});

describe("bringing back what sync deleted or replaced (F2163, issue 835 story 3)", () => {
  test("a file deleted on one device is listed with its path and comes back on both", async () => {
    const s = standIn();
    const [mac, phone] = await devices(2, s.remote, [{ "skills.yaml": "x: 1", "items/a/doc.md": "the lesson" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    phone!.map.delete("items/a/doc.md");
    await sync(phone!.d);
    await sync(mac!.d);
    expect(mac!.text()["items/a/doc.md"]).toBeUndefined();
    const list = await restorable(mac!.d);
    expect(list.map(({ path, deleted }) => ({ path, deleted }))).toEqual([{ path: "items/a/doc.md", deleted: true }]);
    expect(await restore(mac!.d, list[0]!.blob)).toBe("items/a/doc.md");
    expect(mac!.text()["items/a/doc.md"]).toBe("the lesson");
    await sync(mac!.d);
    await sync(phone!.d);
    expect(phone!.text()).toEqual(mac!.text());
    expect(phone!.text()["items/a/doc.md"]).toBe("the lesson");
  });

  test("a replaced file's earlier versions are listed newest first, and one can be put back", async () => {
    const s = standIn();
    const [mac] = await devices(1, s.remote, [{ "skills.yaml": "x: 1", "items/a/meta.json": "v1" }]);
    await sync(mac!.d);
    for (const v of ["v2", "v3"]) {
      mac!.map.set("items/a/meta.json", enc.encode(v));
      await sync(mac!.d);
    }
    const list = await restorable(mac!.d);
    expect(list.map(({ path, version, deleted }) => ({ path, version, deleted }))).toEqual([
      { path: "items/a/meta.json", version: 2, deleted: false },
      { path: "items/a/meta.json", version: 1, deleted: false },
    ]);
    await restore(mac!.d, list[1]!.blob);
    expect(mac!.text()["items/a/meta.json"]).toBe("v1");
    await sync(mac!.d);
    expect((await restorable(mac!.d))[0]).toMatchObject({ version: 3 });
  });

  test("only a version the server lists for this library is restored, and never over an edit made meanwhile", async () => {
    const s = standIn();
    const [mac] = await devices(1, s.remote, [{ "skills.yaml": "x: 1", "n.md": "v1" }]);
    await sync(mac!.d);
    mac!.map.set("n.md", enc.encode("v2"));
    await sync(mac!.d);
    await expect(restore(mac!.d, "nope")).rejects.toThrow("no longer kept");
    const [v1] = await restorable(mac!.d);
    const racing: Files = { ...mac!.files, write: async () => { throw new Changed("n.md"); } };
    await expect(restore({ ...mac!.d, files: racing }, v1!.blob)).rejects.toThrow("changed");
    expect(mac!.text()["n.md"]).toBe("v2");
  });
});

test("an Ore Cloud from before it listed versions is said in words, not as a failed request", async () => {
  const s = standIn();
  const [mac] = await devices(1, s.remote, [{ "skills.yaml": "x: 1" }]);
  s.remote.versions = async () => { throw new SyncError("not found", 404); };
  await expect(restorable(mac!.d)).rejects.toThrow("can’t list earlier versions yet");
});
