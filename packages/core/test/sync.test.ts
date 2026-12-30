// Ore Sync's core (docs/design/ore-sync.md): sealing, the merge, and devices syncing through a stand-in server.
import { defaultSkillsYaml } from "../src/skills.ts";
import { describe, expect, jest, test } from "bun:test";
import * as fc from "fast-check";
import { Away, Changed, LIBRARY_GONE, SyncError, checkedState, emptiedNames, emptyState, recoverNote, sync, wasHere, type Device, type Entry, type Files, type Old, type Put, type Remote } from "../src/sync/client.ts";
import { restorable, restore } from "../src/sync/restore.ts";
import { fileId, fromRecoveryCode, keysFrom, newLibraryKey, open, recoveryCode, seal } from "../src/sync/crypto.ts";
import { merge, mergeLines } from "../src/sync/merge.ts";
import { folderFiles } from "../src/sync/folder.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { writeNewCard } from "../src/cards.ts";
import { recordReview, undoReview } from "../src/study.ts";
import { reviewHistory } from "../src/reviews.ts";
import { readSessions, startSession } from "../src/sessions.ts";
import { tempLibrary } from "./helpers.ts";
import { existsSync } from "node:fs";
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

  test("JSON: the same change on both is no conflict; what one removed stays gone; an object against a value, a list and a damaged file never stop the merge", () => {
    const json = (base: string, mine: string, theirs: string) => m("x.json", base, mine, theirs);
    expect(json('{"a":1}', '{"a":2}', '{"a":2, "b":1}')).toEqual({ text: '{"a":2,"b":1}', conflict: false });
    expect(json('{"o":{"a":1,"b":2}}', '{"o":{"b":2,"a":1}}', "{}")).toEqual({ text: "{}", conflict: false });
    for (const o of ['{"a":1,"b":3}', '{"a":1,"b":2,"c":3}']) expect(json('{"o":{"a":1,"b":2}}', `{"o":${o}}`, "{}")).toEqual({ text: `{"o":${o}}`, conflict: true });
    expect(json('{"p":1}', '{"p":{"x":1}}', '{"p":2}')).toEqual({ text: '{"p":{"x":1}}', conflict: true });
    expect(json('{"p":1}', '{"p":2}', '{"p":null}')).toEqual({ text: '{"p":2}', conflict: true });
    expect(json("[1]", "[1,2]", "[0]").text).toBe("[1,2]");
    expect(json('{"a":1}', '{"a":2', '{"a":3}')).toEqual({ text: '{"a":2', conflict: true });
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
    // Also when only one of the three is a picture: words are never merged into its bytes.
    const [picture, words, more] = [new Uint8Array([0, 2]), enc.encode("words"), enc.encode("more words")];
    for (const [base, mine, theirs] of [[picture, words, more], [words, picture, more], [words, more, picture]] as const) expect(merge("p.png", base, mine, theirs)).toEqual({ bytes: mine, conflict: true });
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

  test("a note another device rewrote or deleted keeps the version it replaced in Note history here", async () => {
    const s = standIn();
    const path = "items/2026/a/notes.md";
    const [mac, phone] = await devices(2, s.remote, [{ [path]: "first" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    phone!.map.set(path, enc.encode("second"));
    await sync(phone!.d);
    await sync(mac!.d);
    phone!.map.delete(path);
    await sync(phone!.d);
    await sync(mac!.d);
    const kept = await Promise.all(mac!.d.state.notes!.map((n) => recoverNote(mac!.d, n.blob)));
    expect(kept).toEqual(["second", "first"]);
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

  test("a path that fits the disk but leaves no room for a name beside it holds back only that file", async () => {
    const { remote } = standIn();
    const lib = await tempLibrary();
    let path = "deep/";
    const room = (process.platform === "darwin" ? 1024 : 4096) - 6 - lib.root.length - 1;
    while (path.length + 201 < room - 4) path += "d".repeat(200) + "/";
    path += "d".repeat(room - 5 - path.length) + "/a.md";
    const [sender] = await devices(1, remote, [{ [path]: "remote", "later.md": "later" }]);
    await sync(sender!.d);
    const files = folderFiles(lib);
    const blocked = await sync({ keys: sender!.d.keys, remote, files, state: emptyState() });
    expect(blocked.pending).toBe(true);
    expect(dec.decode((await files.read("later.md"))!)).toBe("later");
  });

  test("a file named like a main folder syncs as any other, and is saved again and again", async () => {
    const { rmSync } = await import("node:fs");
    const { remote } = standIn();
    const [sender] = await devices(1, remote, [{ skills: "one" }]);
    const lib = await tempLibrary();
    rmSync(join(lib.root, "skills"), { recursive: true, force: true });
    const state = emptyState();
    await Bun.write(join(lib.root, "skills"), "his own");
    const mac = () => sync({ keys: sender!.d.keys, remote, files: folderFiles(lib, Object.values(state.files).map((f) => f.path)), state });
    for (const text of ["one", "two", "three"]) {
      sender!.map.set("skills", enc.encode(text));
      await sync(sender!.d);
      await mac();
      expect(await Bun.file(join(lib.root, "skills")).text()).toBe(text);
    }
  });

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

  test("a file refused for room never holds back the others: a delete that makes room and a small edit still go", async () => {
    const s = standIn(250);
    const [mac] = await devices(1, s.remote, [{ "old.md": "o".repeat(100), "n.md": "a" }]);
    expect((await sync(mac!.d)).refused).toBeUndefined();
    mac!.map.set("aaa-big.md", enc.encode("x".repeat(200)));
    mac!.map.delete("old.md");
    mac!.map.set("n.md", enc.encode("edited"));
    const r = await sync(mac!.d);
    expect(r.refused).toMatch(/1 GB/);
    const ids = new Set([...s.head.values()].filter((e) => e.blob).map((e) => e.id));
    expect(ids.size).toBe(1);
    expect(mac!.d.state.files[[...ids][0]!]!.path).toBe("n.md");
    expect(mac!.d.state.files[[...ids][0]!]!.version).toBe(2);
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

  test.each(["upload", "download"])("F2410: what the server took is saved while the next %s stalls, so a run cut off there doubles no line and brings nothing back", async (next) => {
    const { remote } = standIn();
    const note = "items/a/notes.md";
    const [mac, phone] = await devices(2, remote, [{ "a.md": "a", [note]: "Notes\n", "z.md": "z" }, { "b.md": "new" }]);
    await sync(mac!.d);
    let saved = structuredClone(mac!.d.state);
    for (const path of ["b.md", "z.md"]) mac!.map.set(path, enc.encode("new"));
    mac!.map.set(note, enc.encode("Notes\nOne\n"));
    jest.useFakeTimers();
    try {
      let sent = 0, stalled = () => {};
      const stall = new Promise<void>((ok) => (stalled = ok));
      const checkpoint = () => { saved = structuredClone(mac!.d.state); };
      const never = () => (stalled(), new Promise<never>(() => {}));
      const slow: Remote = {
        ...remote,
        changes: (since) => (sent ? never() : remote.changes(since)),
        put: async (...put) => {
          if (++sent === 3 && next === "upload") return never();
          // The phone sends the third file first, so the server refuses this one and sync reads its log again.
          if (sent === 3) await sync(phone!.d);
          return remote.put(...put);
        },
      };
      void sync({ ...mac!.d, remote: slow, checkpoint });
      await stall;
      jest.advanceTimersByTime(10_000);
    } finally {
      jest.useRealTimers();
    }
    // The app is closed there: the next run has only what was saved.
    mac!.d.state = saved;
    mac!.map.set(note, enc.encode("Notes\nOne\nTwo\n"));
    mac!.map.delete("z.md");
    await sync(mac!.d);
    expect(mac!.text()).toEqual({ "a.md": "a", "b.md": "new", [note]: "Notes\nOne\nTwo\n" });
  });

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

  // The line can also drop part way through the answer: a 200 with nothing in it.
  test.each([["deleted", null, new Error("the line dropped")], ["edited", "a slip\n", new Error("the line dropped")], ["deleted", null, new SyncError("the line dropped", 200)]])("a file %s here, the server's answer lost, then put back as it was, stays put back on both devices", async (_, slip, lost) => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const start = { "skills.yaml": "skills: []\n", [path]: "his words\n" };
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    if (slip) mac!.map.set(path, enc.encode(slip));
    else mac!.map.delete(path);
    const dropped: Remote = { ...server.remote, put: async (...a) => {
      await server.remote.put(...a);
      throw lost;
    } };
    await expect(sync({ ...mac!.d, remote: dropped })).rejects.toThrow("the line dropped");
    // ⌘Z, then the app is opened again: what sync knows is what it saved.
    mac!.map.set(path, enc.encode("his words\n"));
    mac!.d.state = JSON.parse(JSON.stringify(mac!.d.state));
    expect((await sync(mac!.d)).conflicts).toEqual([]);
    await sync(phone!.d);
    expect(mac!.text()).toEqual(start);
    expect(phone!.text()).toEqual(start);
  });

  test("an edit whose answer was lost, undone here after another device edited another line, stays undone", async () => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const [mac, phone] = await devices(2, server.remote, [{ "skills.yaml": "skills: []\n", [path]: "one\n\ntwo\n\nthree\n" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.set(path, enc.encode("ONE\n\ntwo\n\nthree\n"));
    const dropped: Remote = { ...server.remote, put: async (...a) => {
      await server.remote.put(...a);
      throw new Error("the line dropped");
    } };
    await expect(sync({ ...mac!.d, remote: dropped })).rejects.toThrow("the line dropped");
    mac!.map.set(path, enc.encode("one\n\ntwo\n\nthree\n"));
    await sync(phone!.d);
    phone!.map.set(path, enc.encode("ONE\n\ntwo\n\nthree more\n"));
    await sync(phone!.d);
    // The server can't say what became of it: this file waits, the rest syncs.
    phone!.map.set("items/2026/b/doc.md", enc.encode("b\n"));
    await sync(phone!.d);
    const failing: Remote = { ...server.remote, versions: async () => { throw new SyncError("busy", 500); } };
    expect((await sync({ ...mac!.d, remote: failing })).pending).toBe(true);
    expect(mac!.text()["items/2026/b/doc.md"]).toBe("b\n");
    expect((await sync(mac!.d)).conflicts).toEqual([]);
    await sync(phone!.d);
    expect(mac!.text()[path]).toBe("one\n\ntwo\n\nthree more\n");
    expect(phone!.text()).toEqual(mac!.text());
  });

  test("an edit that never reached the server, undone, neither brings back a file deleted elsewhere nor holds back the rest", async () => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const [mac, phone] = await devices(2, server.remote, [{ "skills.yaml": "skills: []\n", [path]: "his words\n" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    const id = Object.entries(mac!.d.state.files).find(([, f]) => f.path === path)![0];
    const failing: Remote = { ...server.remote, put: async (...a) => {
      if (a[0] === id) throw new Error("the line dropped");
      return server.remote.put(...a);
    } };
    mac!.map.set(path, enc.encode("a slip\n"));
    await expect(sync({ ...mac!.d, remote: failing })).rejects.toThrow("the line dropped");
    mac!.map.set(path, enc.encode("his words\n"));
    mac!.map.set("items/2026/b/doc.md", enc.encode("b\n"));
    await expect(sync({ ...mac!.d, remote: failing })).rejects.toThrow("the line dropped");
    expect([...server.head.values()].filter((e) => e.blob)).toHaveLength(3);
    phone!.map.delete(path);
    await sync(mac!.d);
    await sync(phone!.d);
    await sync(mac!.d);
    expect(Object.keys(mac!.text())).toEqual(["items/2026/b/doc.md", "skills.yaml"]);
    expect(phone!.text()).toEqual(mac!.text());
  });

  test("a file that keeps failing doesn't hold back another whose send failed once", async () => {
    const server = standIn();
    const [mac] = await devices(1, server.remote, [{ "skills.yaml": "skills: []\n" }]);
    await sync(mac!.d);
    const big = "items/a/original.pdf", note = "items/b/notes.md";
    const line = (fails: string[]): Remote => ({ ...server.remote, put: async (...a) => {
      for (const path of fails) if (a[0] === await fileId(mac!.d.keys, path)) throw new Error("the line dropped");
      return server.remote.put(...a);
    } });
    mac!.map.set(big, enc.encode("pdf"));
    await expect(sync({ ...mac!.d, remote: line([big]) })).rejects.toThrow();
    mac!.map.set(note, enc.encode("a note\n"));
    await expect(sync({ ...mac!.d, remote: line([big, note]) })).rejects.toThrow();
    for (let i = 0; i < 2; i++) await expect(sync({ ...mac!.d, remote: line([big]) })).rejects.toThrow();
    expect(server.head.get(await fileId(mac!.d.keys, note))?.blob).toBeTruthy();
  });

  test("a delete the server refused, then undone, isn't mistaken for the same delete made on another device since", async () => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const [mac, phone] = await devices(2, server.remote, [{ "skills.yaml": "skills: []\n", [path]: "his words\n" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete(path);
    await expect(sync({ ...mac!.d, remote: { ...server.remote, put: async () => { throw new SyncError("Sign in again.", 401); } } })).rejects.toThrow("Sign in again.");
    mac!.map.set(path, enc.encode("his words\n"));
    phone!.map.delete(path);
    await sync(phone!.d);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(Object.keys(mac!.text())).toEqual(["skills.yaml"]);
    expect(Object.keys(phone!.text())).toEqual(["skills.yaml"]);
  });

  test("a delete here that never reached the server, then undone, isn't mistaken for the same delete made on another device", async () => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const [mac, phone] = await devices(2, server.remote, [{ "skills.yaml": "skills: []\n", [path]: "his words\n" }]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete(path);
    await expect(sync({ ...mac!.d, remote: { ...server.remote, put: async () => { throw new Error("offline"); } } })).rejects.toThrow("offline");
    mac!.map.set(path, enc.encode("his words\n"));
    // Another file that can't come in yet doesn't keep the mark.
    phone!.map.set("items/2026/b/doc.md", enc.encode("new\n"));
    await sync(phone!.d);
    const read = mac!.d.files.read;
    mac!.d.files.read = async (p) => {
      if (p.startsWith("items/2026/b/")) throw new Away(p);
      return read(p);
    };
    expect((await sync(mac!.d)).pending).toBe(true);
    await sync(phone!.d);
    phone!.map.delete(path);
    await sync(phone!.d);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(Object.keys(mac!.text())).toEqual(["skills.yaml"]);
    expect(Object.keys(phone!.text()).sort()).toEqual(["items/2026/b/doc.md", "skills.yaml"]);
  });

  test.each([["answered", false], ["lost too", true]])("a delete the server takes only after he put the file back and synced again (%s) doesn't delete it", async (_, lost) => {
    const server = standIn();
    const path = "items/2026/a/notes.md";
    const start = { "skills.yaml": "skills: []\n", [path]: "his words\n" };
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete(path);
    let late = () => server.remote.put("", 0, null, 0);
    await expect(sync({ ...mac!.d, remote: { ...server.remote, put: async (...a) => {
      late = () => server.remote.put(...a);
      throw new Error("the line dropped");
    } } })).rejects.toThrow("the line dropped");
    mac!.map.set(path, enc.encode("his words\n"));
    // Sent again: it arrives first, or its line drops as well and the delete arrives first.
    if (lost) await expect(sync({ ...mac!.d, remote: { ...server.remote, put: async () => { throw new Error("the line dropped"); } } })).rejects.toThrow("the line dropped");
    else await sync(mac!.d);
    expect((await late()).ok).toBe(lost);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(mac!.text()).toEqual(start);
    expect(phone!.text()).toEqual(start);
  });

  test("a file put back on one device beats an older delete another device had not sent", async () => {
    const server = standIn();
    const start = { "skills.yaml": "skills: []\n", "items/2026/a/doc.md": "words\n" };
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    mac!.map.delete("items/2026/a/doc.md");
    phone!.map.delete("items/2026/a/doc.md");
    await sync(phone!.d);
    phone!.map.set("items/2026/a/doc.md", enc.encode("words\n"));
    await sync(phone!.d);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(mac!.text()).toEqual(start);
    expect(phone!.text()).toEqual(start);
  });

  test.each([["new", false], ["made where another device had deleted one", true]])("a file (%s) whose answer was lost, then gone with its folder, stops the sync", async (_, deleted) => {
    const server = standIn();
    const { mkdirSync, renameSync } = await import("node:fs");
    const lib = await tempLibrary();
    const [other] = await devices(1, server.remote, [{}]);
    if (deleted) {
      other!.map.set("items/a/doc.md", enc.encode("old\n"));
      await sync(other!.d);
      other!.map.delete("items/a/doc.md");
      await sync(other!.d);
    }
    const state = emptyState();
    const run = (remote = server.remote) => sync({ keys: other!.d.keys, remote, files: folderFiles(lib, Object.values(state.files).filter(wasHere).map((f) => f.path)), state });
    await run();
    mkdirSync(join(lib.root, "items/a"), { recursive: true });
    await Bun.write(join(lib.root, "items/a/doc.md"), "new\n");
    await expect(run({ ...server.remote, put: async (...a) => {
      await server.remote.put(...a);
      throw new Error("the line dropped");
    } })).rejects.toThrow("the line dropped");
    renameSync(join(lib.root, "items"), join(lib.root, ".ore/moved"));
    await expect(run()).rejects.toThrow(LIBRARY_GONE);
    await sync(other!.d);
    expect(other!.text()["items/a/doc.md"]).toBe("new\n");
  });

  test("a first sync cut off as the server took a file: his edit since is a newer version, never set aside", async () => {
    const server = standIn();
    const [mac] = await devices(1, server.remote, [{ "skills.yaml": "skills: []\n" }]);
    const dropped: Remote = { ...server.remote, put: async (...a) => {
      await server.remote.put(...a);
      throw new Error("the line dropped");
    } };
    await expect(sync({ ...mac!.d, remote: dropped })).rejects.toThrow("the line dropped");
    mac!.map.set("skills.yaml", enc.encode("skills: [reading]\n"));
    expect((await sync(mac!.d)).replaced).toBeUndefined();
    expect(mac!.text()).toEqual({ "skills.yaml": "skills: [reading]\n" });
    expect(mac!.kept.size).toBe(0);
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
  const elsewhere = { ...state, notes: [{ ...v, path: "skills/other/notes.md" }] };
  await expect(recoverNote({ ...b!.d, state: elsewhere }, v.blob)).rejects.toThrow(/different note/);
  s.blobs.delete(v.blob);
  await expect(recoverNote(b!.d, v.blob)).rejects.toThrow();
});

test("a sync history with any part of it damaged is refused, never followed", () => {
  const file = { path: "items/a/notes.md", version: 3, hash: "h", blob: "b" };
  const good = { seq: 4, files: { a: file, gone: { ...file, hash: null, blob: null } } };
  const read = (state: unknown) => checkedState(state as ReturnType<typeof emptyState>);
  expect(read(good)).toEqual(good);
  const entries = [null, { ...file, path: 7 }, { ...file, version: 1.5 }, { ...file, hash: undefined }, { ...file, blob: 2 }];
  for (const bad of [null, {}, { ...good, files: null }, { ...good, files: "" }, { ...good, files: [] }, { ...good, seq: -1 }, { ...good, seq: "4" },
    ...entries.map((entry) => ({ ...good, files: { a: file, b: entry } }))]) {
    expect(() => read(bad), JSON.stringify(bad)).toThrow(/read sync history/);
  }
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
  const deletes = (server: ReturnType<typeof standIn>) => server.versions.filter((e) => e.blob === null).length;

  // The Mac's real folder. A pull that wrote into a lost one made it again, and the rest of it then passed for deleted.
  describe("on the Mac", async () => {
    const { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } = await import("node:fs");
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "reviews/2026.jsonl": "{}\n", "sessions/2026-12.jsonl": "{}\n" };
    for (const top of ["items", "cards"]) for (let i = 0; i < 3; i++) start[`${top}/s${i}/doc.md`] = `${top} ${i}\n`;
    /** The disk reads Cards/ and cards/ as one folder, as a Mac's usually does. */
    const FOLDS = existsSync(join((await tempLibrary()).root, "CARDS"));
    async function linkedFolder() {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [start]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      rmSync(join(lib.root, "skills.yaml"));
      const state = emptyState();
      const run = (remote = server.remote) => {
        const known = Object.values(state.files).flatMap((f) => (f.hash === null ? [] : [f.path]));
        return sync({ keys: phone!.d.keys, remote, files: folderFiles(lib, known), state });
      };
      await run();
      await sync(phone!.d);
      return { server, phone: phone!, lib, run };
    }

    test.each([["items", "items/s1/doc.md"], ["cards", "cards/s1/doc.md"], ["reviews", "reviews/2026.jsonl"], ["sessions", "sessions/2026-12.jsonl"], ["skills.yaml", "skills.yaml"]])("a pull never writes into a folder whose %s went, and brings it up to date once it is back", async (top, edited) => {
      const { server, phone, lib, run } = await linkedFolder();
      phone.map.set(edited, enc.encode("edited on the phone\n"));
      phone.map.set("items/new/doc.md", enc.encode("new\n"));
      await sync(phone.d);
      const away = join(dirname(lib.root), `${basename(lib.root)}-moved`);
      const waiting = { ...server.remote, changes: async (since: number) => {
        if (existsSync(join(lib.root, top))) renameSync(join(lib.root, top), away);
        return server.remote.changes(since);
      } };
      await expect(run(waiting)).rejects.toThrow(LIBRARY_GONE);
      await expect(run()).rejects.toThrow(LIBRARY_GONE);
      expect(existsSync(join(lib.root, top))).toBe(false);
      renameSync(away, join(lib.root, top));
      await run();
      await sync(phone.d);
      expect(deletes(server)).toBe(0);
      expect(phone.text()[edited]).toBe("edited on the phone\n");
      expect(await Bun.file(join(lib.root, edited)).text()).toBe("edited on the phone\n");
      expect(await Bun.file(join(lib.root, "items/new/doc.md")).text()).toBe("new\n");
    });

    test("exercises whose folder is swapped for an empty one while the Mac waits on the server are never sent as deletes, and come back in step once it is put back", async () => {
      const server = standIn();
      const only: Record<string, string> = { "skills.yaml": "skills: []\n" };
      for (let i = 0; i < 12; i++) only[`cards/c${i}.md`] = `question: ${i}\n`;
      const [phone] = await devices(1, server.remote, [only]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      rmSync(join(lib.root, "skills.yaml"));
      const state = emptyState();
      const run = (remote = server.remote) =>
        sync({ keys: phone!.d.keys, remote, files: folderFiles(lib, Object.values(state.files).flatMap((f) => (f.hash === null ? [] : [f.path]))), state });
      await run();
      const [cards, away] = [join(lib.root, "cards"), join(lib.root, ".ore/moved")];
      const swapped = { ...server.remote, changes: async (since: number) => {
        renameSync(cards, away);
        mkdirSync(cards);
        return server.remote.changes(since);
      } };
      const back = () => (rmSync(cards, { recursive: true }), renameSync(away, cards));
      // Nothing to pull, then an edit and a new exercise that a pull would write into the empty folder.
      await expect(run(swapped)).rejects.toThrow(LIBRARY_GONE);
      expect((await run()).emptied).toEqual([{ folder: "cards", count: 12 }]);
      back();
      phone!.map.set("cards/c0.md", enc.encode("question: edited on the phone\n"));
      phone!.map.set("cards/new.md", enc.encode("question: new\n"));
      await sync(phone!.d);
      await expect(run(swapped)).rejects.toThrow(LIBRARY_GONE);
      expect((await run()).emptied).toEqual([{ folder: "cards", count: 12 }]);
      expect(readdirSync(cards)).toEqual([]);
      back();
      await run();
      await sync(phone!.d);
      expect(deletes(server)).toBe(0);
      const now = { ...only, "cards/c0.md": "question: edited on the phone\n", "cards/new.md": "question: new\n" };
      expect(phone!.text()).toMatchObject(now);
      for (const [path, text] of Object.entries(now)) expect(await Bun.file(join(lib.root, path)).text()).toBe(text);
    });

    test("a folder that goes during the Mac's very first pull is never sent as deletes", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [start]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      const progress = (done: number, of: number) => {
        if (done === of - 1) renameSync(join(lib.root, "items"), join(lib.root, ".ore/moved"));
      };
      await expect(sync({ keys: phone!.d.keys, remote: server.remote, files: folderFiles(lib), state: emptyState(), progress })).rejects.toThrow(LIBRARY_GONE);
      expect(deletes(server)).toBe(0);
    });

    test("a folder standing empty before the very first pull, then swapped for another, is not written into", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [start]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      const remote = { ...server.remote, changes: async (since: number) => {
        renameSync(join(lib.root, "items"), join(lib.root, ".ore/moved"));
        mkdirSync(join(lib.root, "items"));
        return server.remote.changes(since);
      } };
      await expect(sync({ keys: phone!.d.keys, remote, files: folderFiles(lib), state: emptyState() })).rejects.toThrow(LIBRARY_GONE);
      expect(readdirSync(join(lib.root, "items"))).toEqual([]);
      expect(deletes(server)).toBe(0);
    });

    test("a folder standing empty that goes during the very first pull is not made again, so nothing in it passes for deleted once it is back", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [{ "skills.yaml": "skills: []\n", "cards/c0.md": "question: 0\n" }]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      const [cards, away] = [join(lib.root, "cards"), join(lib.root, ".ore/moved")];
      const remote = { ...server.remote, changes: async (since: number) => {
        renameSync(cards, away);
        return server.remote.changes(since);
      } };
      const progress = (done: number, of: number) => {
        if (done === of) (rmSync(cards, { recursive: true, force: true }), renameSync(away, cards));
      };
      const first = await sync({ keys: phone!.d.keys, remote, files: folderFiles(lib), state: emptyState(), progress }).catch((e: Error) => e.message);
      expect(deletes(server)).toBe(0);
      expect(first).toBe(LIBRARY_GONE);
    });

    // Only a disk that reads Cards/ and cards/ as one folder, as a Mac's does.
    test.skipIf(!FOLDS)("an exercise coming in under Cards/ is not written into another folder standing in for cards/", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [{ "skills.yaml": "skills: []\n", "Cards/new.md": "question: new\n" }]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      const cards = join(lib.root, "cards");
      const remote = { ...server.remote, changes: async (since: number) => {
        renameSync(cards, join(lib.root, ".ore/moved"));
        mkdirSync(cards);
        return server.remote.changes(since);
      } };
      await expect(sync({ keys: phone!.d.keys, remote, files: folderFiles(lib), state: emptyState() })).rejects.toThrow(LIBRARY_GONE);
      expect(readdirSync(cards)).toEqual([]);
      expect(deletes(server)).toBe(0);
    });

    test.skipIf(!FOLDS)("the last exercise of a folder spelled Cards/ goes, and the folder stays", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [{ "skills.yaml": "skills: []\n", "Cards/c0.md": "question: 0\n" }]);
      await sync(phone!.d);
      const lib = await tempLibrary();
      rmSync(join(lib.root, "cards"), { recursive: true });
      mkdirSync(join(lib.root, "Cards"));
      const state = emptyState();
      const run = () => sync({ keys: phone!.d.keys, remote: server.remote, files: folderFiles(lib, Object.values(state.files).flatMap((f) => (f.hash === null ? [] : [f.path]))), state });
      await run();
      phone!.map.delete("Cards/c0.md");
      await sync(phone!.d);
      await run();
      expect(readdirSync(join(lib.root, "Cards"))).toEqual([]);
    });

    test.skipIf(FOLDS)("a folder in capitals beside the main one, on a disk that tells them apart, syncs as its own", async () => {
      const lib = await tempLibrary();
      mkdirSync(join(lib.root, "ITEMS"));
      rmSync(join(lib.root, "cards"), { recursive: true });
      await Bun.write(join(lib.root, "Cards/x.md"), "mine\n");
      const files = folderFiles(lib);
      expect(await files.read("Cards/x.md")).toEqual(enc.encode("mine\n"));
      expect(await files.list()).toContain("Cards/x.md");
    });

    /** A library whose cards/ is swapped for an empty folder at one of Ore's looks at it and put back at a later one
     *  (`from`, `to`), and how many looks there were. */
    async function swapping() {
      const lib = await tempLibrary();
      for (const [path, text] of Object.entries(start)) await Bun.write(join(lib.root, path), text);
      const [cards, away, other] = [join(lib.root, "cards"), join(lib.root, ".ore/moved"), join(lib.root, ".ore/other")];
      const at = { step: 0, from: 0, to: 0 };
      const back = () => existsSync(away) && (rmSync(other, { recursive: true, force: true }), renameSync(cards, other), renameSync(away, cards));
      const look = () => {
        at.step++;
        if (at.step === at.from) (renameSync(cards, away), mkdirSync(cards));
        if (at.step === at.to) back();
      };
      const root = lib.root;
      return { cards, other, at, look, back, lib: { ...lib, get root() { return look(), root; } } };
    }

    test("exercises moved away and back at any two moments of the listing are never missing from it", async () => {
      const { lib, at, back } = await swapping();
      let listed = 0, last = 0;
      const list = async (from: number, to: number) => {
        Object.assign(at, { from: 0, to: 0 });
        const files = folderFiles(lib, Object.keys(start));
        Object.assign(at, { step: 0, from, to });
        const out = await files.list().catch((e: Error) => e.message);
        last = Math.max(last, at.step);
        back();
        // Stopped, so nothing is sent.
        if (typeof out === "string") expect([LIBRARY_GONE, "ENOENT"].some((why) => out.includes(why))).toBe(true);
        else (listed++, expect(out).toEqual(expect.arrayContaining(Object.keys(start))));
      };
      await list(0, 0);
      for (let from = 1; from <= last; from++) for (let to = from + 1; to <= last + 1; to++) await list(from, to);
      expect(listed).toBeGreaterThan(1);
    });

    test("an exercise written as its folder is swapped, and maybe put back, never lands in the other one", async () => {
      const { lib, at, look, back, cards, other } = await swapping();
      const path = join(cards, "s0/doc.md");
      let wrote = 0, last = 0;
      const write = async (from: number, to: number) => {
        await Bun.write(path, "old\n");
        Object.assign(at, { from: 0, to: 0 });
        const files = folderFiles(lib, Object.keys(start));
        // Looked at as Ore makes sure the file is still the one it knows, which no look at the folder tells.
        const before = Object.defineProperty(enc.encode("old\n"), "byteLength", { get: () => (look(), 4) });
        Object.assign(at, { step: 0, from, to });
        const done = await files.write("cards/s0/doc.md", enc.encode("new\n"), before).then(() => true, () => false);
        last = Math.max(last, at.step);
        const swapped = back() || existsSync(other);
        if (swapped) expect(readdirSync(other, { recursive: true }).filter((name) => String(name).endsWith(".md"))).toEqual([]);
        rmSync(other, { recursive: true, force: true });
        expect(await Bun.file(path).text()).toBe(done ? "new\n" : "old\n");
        if (done) wrote++;
      };
      await write(0, 0);
      for (let from = 1; from <= last; from++) for (let to = from + 1; to <= last + 1; to++) await write(from, to);
      expect(wrote).toBeGreaterThan(0);
    });

    test("a file renamed only in its spelling is listed once, by the new one", async () => {
      const lib = await tempLibrary();
      await Bun.write(join(lib.root, "cards/straße.md"), "a\n");
      const files = folderFiles(lib, ["cards/straße.md"]);
      renameSync(join(lib.root, "cards/straße.md"), join(lib.root, "cards/STRAẞE.md"));
      expect((await files.list()).filter((p) => p.startsWith("cards/")).map((p) => p.normalize("NFC"))).toEqual(["cards/STRAẞE.md"]);
    });

    test("a file with a name as long as the disk allows comes in", async () => {
      const lib = await tempLibrary();
      const path = `items/${"a".repeat(252)}.md`;
      await folderFiles(lib).write(path, enc.encode("long\n"), null);
      expect(await Bun.file(join(lib.root, path)).text()).toBe("long\n");
    });

    test("a folder already gone as a sync begins, with an empty one made in its place meanwhile, is not taken for it", async () => {
      const lib = await tempLibrary();
      rmSync(join(lib.root, "cards"), { recursive: true });
      const files = folderFiles(lib, ["cards/c0.md"]);
      mkdirSync(join(lib.root, "cards"));
      await expect(files.list()).rejects.toThrow(LIBRARY_GONE);
    });

    test("a main folder this sync makes, swapped at any moment since, never loses what was written in it", async () => {
      let step = 1;
      for (let from = 1; from <= step; from++) {
        const lib = await tempLibrary();
        const cards = join(lib.root, "cards");
        rmSync(cards, { recursive: true });
        let swapped = false;
        step = 0;
        const files = folderFiles({ ...lib, get root() {
          if (++step === from && existsSync(cards)) (renameSync(cards, join(lib.root, ".ore/moved")), mkdirSync(cards), (swapped = true));
          return lib.root;
        } });
        await files.write("cards/c0.md", enc.encode("new\n"), null).catch(() => {});
        const steps = step;
        // Stopped, or the exercise went into the folder it knows: never known as written and missing from it.
        const out = await files.list().catch((e: Error) => e.message);
        if (swapped && out !== LIBRARY_GONE) expect(out).toContain("cards/c0.md");
        step = steps;
      }
      expect(step).toBeGreaterThan(5);
    });

    test("a file beside its iCloud stand-in waits, says so and is never written over, while the rest syncs", async () => {
      const { phone, lib, run } = await linkedFolder();
      const text = "data:image/jpeg;base64,/9j/4AAQ";
      await Bun.write(join(lib.root, "items/s0/cover.jpg"), text);
      for (const stand of ["cards/s0/.doc.md.icloud", "items/s0/.cover.jpg.icloud"]) await Bun.write(join(lib.root, stand), "");
      phone.map.set("cards/s0/doc.md", enc.encode("from the phone\n"));
      phone.map.set("cards/s1/doc.md", enc.encode("from the phone\n"));
      await sync(phone.d);
      await Bun.write(join(lib.root, "items/s1/doc.md"), "from the Mac\n");
      expect((await run()).refused).toContain("cards/s0/doc.md");
      await sync(phone.d);
      expect(await Bun.file(join(lib.root, "cards/s0/doc.md")).text()).toBe("cards 0\n");
      expect(await Bun.file(join(lib.root, "items/s0/cover.jpg")).text()).toBe(text);
      expect(await Bun.file(join(lib.root, "cards/s1/doc.md")).text()).toBe("from the phone\n");
      expect(phone.text()["items/s1/doc.md"]).toBe("from the Mac\n");
    });

    test("F2409: a folder that goes, or that iCloud takes off the disk, during a first pull that found the same files here is never sent as deletes", async () => {
      const server = standIn();
      const [phone] = await devices(1, server.remote, [start]);
      await sync(phone!.d);
      const firstSync = async (to: string) => {
        const lib = await tempLibrary();
        for (const [path, text] of Object.entries(start)) await Bun.write(join(lib.root, path), text);
        const progress = (done: number, of: number) => {
          if (done === of) renameSync(join(lib.root, "items"), join(lib.root, to));
        };
        return sync({ keys: phone!.d.keys, remote: server.remote, files: folderFiles(lib), state: emptyState(), progress });
      };
      await expect(firstSync(".ore/moved")).rejects.toThrow(LIBRARY_GONE);
      expect((await firstSync(".items.icloud")).pending).toBe(true);
      expect(deletes(server)).toBe(0);
    });

    test("with one folder gone, a file of another can still be read and put back (ore sync restore)", async () => {
      const { lib } = await linkedFolder();
      const files = folderFiles(lib, Object.keys(start));
      renameSync(join(lib.root, "items"), join(lib.root, ".ore/moved"));
      rmSync(join(lib.root, "cards/s0/doc.md"));
      await files.write("cards/s0/doc.md", enc.encode("back\n"), await files.read("cards/s0/doc.md"));
      expect(await Bun.file(join(lib.root, "cards/s0/doc.md")).text()).toBe("back\n");
      await expect(files.list()).rejects.toThrow(LIBRARY_GONE);
    });

    test("sources he deleted, every one, still go, from here and from the other device", async () => {
      const { server, phone, lib, run } = await linkedFolder();
      for (let i = 0; i < 3; i++) rmSync(join(lib.root, `items/s${i}`), { recursive: true });
      for (let i = 0; i < 3; i++) phone.map.delete(`cards/s${i}/doc.md`);
      await sync(phone.d);
      await run();
      await run();
      expect(deletes(server)).toBe(6);
      mkdirSync(join(lib.root, "items/s9"));
      writeFileSync(join(lib.root, "items/s9/doc.md"), "later\n");
      await run();
      await sync(phone.d);
      expect(phone.text()["items/s9/doc.md"]).toBe("later\n");
    });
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

  test.each([
    ["exercises", "cards", (i: number) => `cards/c${i}.md`],
    ["sources", "items", (i: number) => `items/2026/s${i % 5}/f${i}.md`],
  ])("every one of ten or more %s gone at once stops sync and asks; said to be his, they go everywhere (F2162)", async (_, folder, path) => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "cards/x/note.txt": "x\n", "items/2026/x/doc.md": "x\n" };
    delete start[folder === "cards" ? "cards/x/note.txt" : "items/2026/x/doc.md"];
    for (let i = 0; i < 12; i++) start[path(i)] = `${i}\n`;
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    for (let i = 0; i < 12; i++) mac!.map.delete(path(i));
    phone!.map.set("skills.yaml", enc.encode("skills: [new]\n"));
    await sync(phone!.d);
    const before = JSON.stringify(mac!.d.state);
    const asks = { changed: 0, conflicts: [], emptied: [{ folder, count: folder === "cards" ? 12 : 5 }] };
    expect(await sync(mac!.d)).toEqual(asks);
    // Another folder's yes is not this one's.
    expect(await sync({ ...mac!.d, emptied: { folders: [folder === "cards" ? "items" : "cards"] } })).toEqual(asks);
    expect(JSON.stringify(mac!.d.state).replaceAll(',"lost":"asked"', "").replace(',"own":true', "")).toBe(before);
    expect(deletes(server)).toBe(0);
    expect((await sync({ ...mac!.d, emptied: { folders: [folder] } })).emptied).toBeUndefined();
    await sync(phone!.d);
    expect(deletes(server)).toBe(12);
    expect(phone!.text()).toEqual(mac!.text());
    // All but one deleted, and the only source deleted however many files it has, are ordinary.
    for (let i = 0; i < 12; i++) mac!.map.set(folder === "cards" ? path(i) : `items/2026/one/f${i}.md`, enc.encode("again\n"));
    await sync(mac!.d);
    for (let i = folder === "cards" ? 1 : 0; i < 12; i++) mac!.map.delete(folder === "cards" ? path(i) : `items/2026/one/f${i}.md`);
    expect((await sync(mac!.d)).emptied).toBeUndefined();
  });

  test("two folders emptied at once are asked about together, however they are spelled, and one answer covers both", async () => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "reviews/2026.jsonl": "{}\n" };
    for (let i = 0; i < 12; i++) (start[`Cards/c${i}.md`] = `${i}\n`), (start[`items/2026/s${i}/doc.md`] = `${i}\n`);
    // A remixed exercise is two files.
    start["Cards/c0.variants.jsonl"] = "{}\n";
    const [mac] = await devices(1, server.remote, [start]);
    await sync(mac!.d);
    for (const path of Object.keys(start)) if (/^(Cards|items)/.test(path)) mac!.map.delete(path);
    const gone = [{ folder: "items", count: 12 }, { folder: "cards", count: 12 }];
    expect((await sync(mac!.d)).emptied).toEqual(gone);
    expect((await sync({ ...mac!.d, emptied: { folders: ["cards"] } })).emptied).toEqual(gone);
    expect(deletes(server)).toBe(0);
    expect((await sync({ ...mac!.d, emptied: { folders: ["items", "cards"] } })).emptied).toBeUndefined();
    expect(deletes(server)).toBe(25);
  });

  test("a few sources gone with the exercises are asked about too, and come back with them", async () => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "reviews/2026.jsonl": "{}\n", "items/2026/one/doc.md": "x\n" };
    for (let i = 0; i < 12; i++) start[`cards/c${i}.md`] = `${i}\n`;
    const [mac] = await devices(1, server.remote, [start]);
    await sync(mac!.d);
    for (const path of Object.keys(start)) if (/^(cards|items)/.test(path)) mac!.map.delete(path);
    const { emptied } = await sync(mac!.d);
    expect(emptiedNames(emptied!)).toBe("1 source and 12 exercises");
    await sync({ ...mac!.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
    expect(deletes(server)).toBe(0);
    expect(mac!.text()).toEqual(start);
  });

  test("exercises gone from one device are put back from the server, with what changed since, and none is deleted", async () => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "items/2026/x/doc.md": "x\n" };
    for (let i = 0; i < 12; i++) start[`cards/c${i}.md`] = `${i}\n`;
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    for (let i = 0; i < 12; i++) phone!.map.delete(`cards/c${i}.md`);
    phone!.map.set("items/2026/x/doc.md", enc.encode("edited on the phone\n"));
    mac!.map.set("cards/c0.md", enc.encode("edited on the Mac\n"));
    mac!.map.delete("cards/c1.md");
    await sync(mac!.d);
    // Cut off half way: what is still missing is not taken for deleted the next time.
    let blobs = 0;
    const cut = { ...server.remote, blob: async (b: string) => {
      if (++blobs > 5) throw new Error("offline");
      return server.remote.blob(b);
    } };
    await expect(sync({ ...phone!.d, remote: cut, emptied: { folders: ["cards"], back: true } })).rejects.toThrow("offline");
    // He puts one back himself, from a copy made before the Mac's edit.
    phone!.map.set("cards/c0.md", enc.encode("0\n"));
    expect((await sync(phone!.d)).conflicts).toEqual([]);
    await sync(mac!.d);
    expect(deletes(server)).toBe(1);
    const { "cards/c1.md": _, ...rest } = start;
    expect(phone!.text()).toEqual({ ...rest, "cards/c0.md": "edited on the Mac\n", "items/2026/x/doc.md": "edited on the phone\n" });
    expect(mac!.text()).toEqual(phone!.text());
    // The one the Mac deleted can still be found and restored here.
    expect(Object.values(phone!.d.state.files).map((f) => f.path)).toContain("cards/c1.md");
  });

  describe("exercises gone, and he has them put back", () => {
    const LOG = "reviews/2026-12.jsonl";
    /** A Mac in step whose twelve exercises then went, and its reviews with them. */
    async function emptiedMac() {
      const server = standIn();
      const start: Record<string, string> = { "skills.yaml": "ai: claude\nskills:\n  - id: a\n    name: A\n", "items/2026/x/doc.md": "x\n", [LOG]: "{\"r\":1}\n{\"r\":2}\n" };
      for (let i = 0; i < 12; i++) start[`cards/c${i}.md`] = `${i}\n`;
      const [mac] = await devices(1, server.remote, [start]);
      await sync(mac!.d);
      const lose = () => { for (const path of Object.keys(start)) if (/^(cards|reviews)/.test(path)) mac!.map.delete(path); };
      lose();
      const back = { folders: ["cards"], back: true };
      const nothingComes: Remote = { ...server.remote, changes: async () => { throw new Error("offline"); } };
      return { server, start, mac: mac!, lose, back, nothingComes };
    }

    test("one made since the loss doesn't end the pause", async () => {
      const { server, mac } = await emptiedMac();
      mac.map.set("cards/new.md", enc.encode("new\n"));
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 12 }]);
      expect(deletes(server)).toBe(0);
    });

    test("all come back when he put one back himself after he was asked", async () => {
      const { server, start, mac, back } = await emptiedMac();
      expect((await sync(mac.d)).emptied).toHaveLength(1);
      for (const path of ["cards/c0.md", LOG]) mac.map.set(path, enc.encode(start[path]!));
      await sync({ ...mac.d, emptied: back });
      expect(deletes(server)).toBe(0);
      expect(mac.text()).toEqual(start);
    });

    test("a note put back as it was is no earlier version in Note history", async () => {
      const { mac, lose, back } = await emptiedMac();
      const note = "skills/teaching/notes.md";
      mac.map.set(note, enc.encode("his words\n"));
      await sync({ ...mac.d, emptied: back });
      lose();
      mac.map.delete(note);
      await sync({ ...mac.d, emptied: { folders: ["cards", "skills"], back: true } });
      expect(mac.text()[note]).toBe("his words\n");
      expect(mac.d.state.notes ?? []).toEqual([]);
    });

    test("what is back is saved within 10 seconds, so a change made after a shutdown is an edit of it", async () => {
      jest.useFakeTimers();
      try {
        const { server, start, mac, back } = await emptiedMac();
        let saved = "", blobs = 0;
        const slow = { ...server.remote, blob: async (b: string) => {
          if (++blobs === 5) {
            jest.advanceTimersByTime(10_000);
            await Promise.resolve();
          }
          if (blobs > 5) throw new Error("shut down");
          return server.remote.blob(b);
        } };
        await expect(sync({ ...mac.d, remote: slow, emptied: back, checkpoint: () => void (saved = JSON.stringify(mac.d.state)) })).rejects.toThrow("shut down");
        mac.d.state = JSON.parse(saved);
        const first = Object.keys(mac.text()).find((p) => p.startsWith("cards/"))!;
        mac.map.set(first, enc.encode("edited since\n"));
        expect((await sync(mac.d)).replaced).toBeUndefined();
        expect(mac.text()).toEqual({ ...start, [first]: "edited since\n" });
      } finally {
        jest.useRealTimers();
      }
    });

    test("review logs gone, and this month's made again by his next rating: every line comes back, unasked", async () => {
      const server = standIn();
      const start: Record<string, string> = { "skills.yaml": "skills: []\n", "items/2026/x/doc.md": "x\n" };
      for (const m of ["10", "11", "12"]) start[`reviews/2026-${m}.jsonl`] = `{"m":${m}}\n`;
      const [mac] = await devices(1, server.remote, [start]);
      await sync(mac!.d);
      for (const path of Object.keys(start)) if (path.startsWith("reviews/")) mac!.map.delete(path);
      mac!.map.set(LOG, enc.encode("{\"new\":1}\n"));
      expect((await sync(mac!.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(0);
      expect(mac!.text()[LOG]!.trim().split("\n").sort()).toEqual(["{\"m\":12}", "{\"new\":1}"]);
      mac!.map.set(LOG, enc.encode(start[LOG]!));
      expect(mac!.text()).toEqual(start);
    });

    test("gone again before all were back: asked about again", async () => {
      const { server, mac, lose, back } = await emptiedMac();
      let blobs = 0;
      const cut = { ...server.remote, blob: async (b: string) => {
        if (++blobs > 5) throw new Error("offline");
        return server.remote.blob(b);
      } };
      await expect(sync({ ...mac.d, remote: cut, emptied: back })).rejects.toThrow("offline");
      lose();
      expect((await sync(mac.d)).emptied).toContainEqual({ folder: "cards", count: 12 });
      expect(deletes(server)).toBe(0);
      // Delete everywhere is then all of them, also those that never came back.
      await sync({ ...mac.d, emptied: { folders: ["cards"] } });
      expect(deletes(server)).toBe(12);
      expect(Object.keys(mac.text()).sort()).toEqual(["items/2026/x/doc.md", LOG, "skills.yaml"]);
    });

    test("Delete everywhere cut off half way finishes at the next sync, without asking again", async () => {
      const { server, start, mac, lose, back } = await emptiedMac();
      let puts = 0, saved = "";
      const cut: Remote = { ...server.remote, put: async (...a) => {
        if (++puts > 2) throw new Error("offline");
        return server.remote.put(...a);
      } };
      await expect(sync({ ...mac.d, remote: cut, emptied: { folders: back.folders }, checkpoint: () => void (saved ||= JSON.stringify(mac.d.state)) })).rejects.toThrow("offline");
      mac.d.state = JSON.parse(saved);
      expect((await sync(mac.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(12);
      // Made again and lost again, they are asked about as ever.
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      lose();
      expect((await sync(mac.d)).emptied).toHaveLength(1);
    });

    test("copied back by hand, the pause stands until the last one is here", async () => {
      const { server, start, mac } = await emptiedMac();
      await sync(mac.d);
      for (let i = 0; i < 11; i++) {
        mac.map.set(`cards/c${i}.md`, enc.encode(start[`cards/c${i}.md`]!));
        mac.d.state = JSON.parse(JSON.stringify(mac.d.state));
        expect((await sync(mac.d)).emptied).toContainEqual({ folder: "cards", count: 11 - i });
      }
      for (const path of ["cards/c11.md", LOG]) mac.map.set(path, enc.encode(start[path]!));
      expect((await sync(mac.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(0);
      // One deleted later is an ordinary delete.
      mac.map.delete("cards/c3.md");
      expect((await sync(mac.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(1);
    });

    test("a setting changed during the pause doesn't take the question away", async () => {
      const { mac, start } = await emptiedMac();
      mac.map.delete("items/2026/x/doc.md");
      await sync(mac.d);
      const goal = start["skills.yaml"] + "goal: 20\n";
      mac.map.set("skills.yaml", enc.encode(goal));
      const { emptied } = await sync(mac.d);
      expect(emptied).toHaveLength(2);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()).toEqual({ ...start, "skills.yaml": goal });
    });

    test("Delete everywhere of all there is, cut off, also takes one changed on another device meanwhile", async () => {
      const { server, mac } = await emptiedMac();
      const [phone] = await devices(1, server.remote, [{}]);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      phone!.map.set("cards/c0.md", enc.encode("edited on the phone\n"));
      await sync(phone!.d);
      mac.map.delete("items/2026/x/doc.md");
      const { emptied } = await sync(mac.d);
      const cut: Remote = { ...server.remote, put: async () => { throw new Error("offline"); } };
      await expect(sync({ ...mac.d, remote: cut, emptied: { folders: emptied!.map((e) => e.folder) } })).rejects.toThrow("offline");
      await sync(mac.d);
      await sync(phone!.d);
      expect(Object.keys(mac.text()).sort()).toEqual([LOG, "skills.yaml"]);
      expect(Object.keys(phone!.text()).sort()).toEqual([LOG, "skills.yaml"]);
    });

    test.each([["Put back", true], ["Delete everywhere", false]])("feeds and reading places gone with them come back whatever he answers (%s)", async (_, back) => {
      const { server, mac, start } = await emptiedMac();
      const others = { "feeds.yaml": "- a\n", "feeds/read.jsonl": "{}\n", "reading/places.mac.jsonl": "{}\n" };
      for (const [path, text] of Object.entries({ ...start, ...others })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of [...mac.map.keys()]) if (path !== "skills.yaml") mac.map.delete(path);
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back } });
      expect(deletes(server)).toBe(back ? 0 : 13);
      expect(mac.text()).toEqual(back ? { ...start, ...others } : { "skills.yaml": start["skills.yaml"]!, [LOG]: start[LOG]!, ...others });
    });

    test("feeds gone with them come back also when he copies the folders back himself", async () => {
      const { server, mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start, "feeds.yaml": "- a\n", "feeds/read.jsonl": "{}\n" };
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(all)) if (path !== "skills.yaml") mac.map.delete(path);
      await sync(mac.d);
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      expect((await sync(mac.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(0);
      expect(mac.text()).toEqual(all);
    });

    test("a setting changed just before the loss still leaves him the choice, while an older log shows the library is his", async () => {
      const { mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "reviews/2026-11.jsonl": "{}\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(start)) if (/^(cards|items)/.test(path)) mac.map.delete(path);
      mac.map.set("skills.yaml", enc.encode("skills: []\ngoal: 20\n"));
      expect((await sync(mac.d)).emptied).toHaveLength(2);
    });

    test("the only source deleted in a small library, with settings changed, is an ordinary delete", async () => {
      const server = standIn();
      const start: Record<string, string> = { "skills.yaml": "skills: []\n", [LOG]: "{}\n" };
      for (let i = 0; i < 12; i++) start[`items/2026/one/p${i}.md`] = "x\n";
      const [mac] = await devices(1, server.remote, [start]);
      await sync(mac!.d);
      for (const path of Object.keys(start)) if (path.startsWith("items/")) mac!.map.delete(path);
      mac!.map.set("skills.yaml", enc.encode("skills: []\ngoal: 20\n"));
      expect((await sync(mac!.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(12);
    });

    test("what goes later in the pause comes back too, a feed followed meanwhile never stands for all of them, and a put back cut off part way still brings his settings", async () => {
      const { server, mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start, "chats/a.json": "{}\n", "feeds.yaml": "feeds:\n  - a\n  - b\n  - c\n" };
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      // Changed last, his settings are the last to come back.
      mac.map.set("skills.yaml", enc.encode(all["skills.yaml"] = "ai: codex\nskills:\n  - id: a\n    name: A\n"));
      await sync(mac.d);
      mac.map.clear();
      mac.map.set("chats/a.json", enc.encode("{}\n"));
      mac.map.set("skills.yaml", enc.encode("# fresh\nskills: []\n"));
      expect((await sync(mac.d)).emptied).toHaveLength(2);
      mac.map.delete("chats/a.json");
      mac.map.set("feeds.yaml", enc.encode("feeds:\n  - new\n"));
      await sync(mac.d);
      let reads = 0;
      const cut: Remote = { ...server.remote, blob: async (id) => {
        if (++reads > 10) throw new Error("offline");
        return server.remote.blob(id);
      } };
      await sync({ ...mac.d, remote: cut, emptied: { folders: ["cards", "items"], back: true } }).catch(() => {});
      expect([...mac.map.keys()].some((path) => path.startsWith("cards/"))).toBe(true);
      await sync(mac.d);
      expect(mac.text()).toEqual(all);
      expect(mac.kept.get("feeds.yaml")).toBe("feeds:\n  - new\n");
      expect(server.versions).toHaveLength(server.head.size + 1);
    });

    test("a server that lost its latest changes is still seen while files wait to come back", async () => {
      const { mac, start, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      const doc = "items/2026/x/doc.md";
      for (const text of ["x 2\n", "x 3\n"]) (mac.map.set(doc, enc.encode(text)), await sync(mac.d));
      const older = standIn();
      const [phone] = await devices(1, older.remote, [start]);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync(mac.d);
      mac.map.set(doc, enc.encode("x 4\n"));
      const { pending } = await sync({ ...mac.d, remote: older.remote, emptied: back });
      expect(pending).toBeUndefined();
      expect(Object.keys(mac.text()).sort()).toEqual(Object.keys(start).sort());
      await sync(phone!.d);
      expect(phone!.text()).toEqual(mac.text());
    });

    describe("what he types and reads around the loss", () => {
      const NOTE = "skills/a/notes.md", LATER = "feeds/later.mac.jsonl";
      async function lost(before?: (mac: Awaited<ReturnType<typeof emptiedMac>>["mac"]) => void) {
        const { server, mac, start } = await emptiedMac();
        const all: Record<string, string> = { ...start, [NOTE]: "# A\none\ntwo\nthree\n", "skills/b/notes.md": "b\n", [LATER]: "{\"url\":\"a\"}\n" };
        for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
        await sync(mac.d);
        before?.(mac);
        const moved = new Map(mac.map);
        for (const path of moved.keys()) if (path !== "skills.yaml") mac.map.delete(path);
        return { server, mac, all, moved, back: { folders: ["items", "cards", "skills"], back: true } };
      }

      test("a note begun again never stands for the old one, made before or after sync asks", async () => {
        for (const first of [false, true]) {
          const { server, mac, all, back } = await lost();
          if (first) mac.map.set(NOTE, enc.encode("new\n")).set(LATER, enc.encode("{\"url\":\"b\"}\n"));
          expect((await sync(mac.d)).emptied).toHaveLength(3);
          mac.map.set(NOTE, enc.encode("new\n"));
          await sync(mac.d);
          await sync({ ...mac.d, emptied: back });
          expect(mac.text()).toEqual(first ? { ...all, [LATER]: `${all[LATER]}{"url":"b"}\n` } : all);
          expect(mac.kept.get(NOTE)).toBe("new\n");
          expect(deletes(server)).toBe(0);
        }
      });

      test("a post kept for later while sync waits is kept beside the old ones", async () => {
        const { mac, all, back } = await lost();
        await sync(mac.d);
        mac.map.set(LATER, enc.encode("{\"url\":\"b\"}\n"));
        await sync({ ...mac.d, emptied: back });
        expect(mac.text()).toEqual({ ...all, [LATER]: `${all[LATER]}{"url":"b"}\n` });
      });

      test("a goal and a note changed just before the loss stay once he puts the folders back himself", async () => {
        const { server, mac, all, moved } = await lost((mac) => {
          mac.map.set("skills.yaml", enc.encode("ai: codex\nskills:\n  - id: a\n    name: A\n"));
          mac.map.set(NOTE, enc.encode("# A\none\ntwo\nthree\nfour\n"));
        });
        expect((await sync(mac.d)).emptied).toHaveLength(3);
        for (const [path, bytes] of moved) mac.map.set(path, bytes);
        await sync(mac.d);
        expect(mac.text()).toEqual({ ...all, "skills.yaml": "ai: codex\nskills:\n  - id: a\n    name: A\n", [NOTE]: "# A\none\ntwo\nthree\nfour\n" });
        expect(mac.kept.size).toBe(0);
        expect(deletes(server)).toBe(0);
      });

      test("folders put back from an older backup lose none of his newer lines, and a short note he corrected stays corrected", async () => {
        const { server, mac, all, moved } = await lost((mac) => mac.map.set("skills/a/short.md", enc.encode("# A\none\ntwo\n")));
        // Synced before the loss, then corrected.
        for (const [path, bytes] of moved) mac.map.set(path, bytes);
        await sync(mac.d);
        for (const path of moved.keys()) if (path !== "skills.yaml") mac.map.delete(path);
        await sync(mac.d);
        for (const [path, bytes] of moved) mac.map.set(path, bytes);
        mac.map.set(NOTE, enc.encode("# A\none\ntwo\n"));
        mac.map.set("skills/a/short.md", enc.encode("# A\none\ntwo, corrected\n"));
        mac.map.set("skills/b/notes.md", enc.encode("b, and more\n"));
        const taken: number[] = [];
        // A line of the synced one gone, by his edit or an older wording: his stands, and he is told.
        const { conflicts } = await sync({ ...mac.d, progress: (_, of) => void taken.push(of) });
        expect(conflicts.sort()).toEqual(["skills/a/short.md", "skills/b/notes.md"]);
        // Only what is still to come is counted, not the whole library.
        expect(taken[0]).toBeLessThan(6);
        expect(mac.text()).toEqual({ ...all, "skills/a/short.md": "# A\none\ntwo, corrected\n", "skills/b/notes.md": "b, and more\n" });
        expect(deletes(server)).toBe(0);
      });

      test("he is asked while the settings can't be read, and a fresh library's still never stand", async () => {
        const { mac, all, back } = await lost();
        mac.map.set("skills.yaml", enc.encode("ai: claude\nskills: []\n"));
        const away = { ...mac.d.files, read: async (path: string) => {
          if (path === "skills.yaml") throw new Away(path);
          return mac.d.files.read(path);
        } };
        expect((await sync({ ...mac.d, files: away })).emptied).toHaveLength(3);
        await sync({ ...mac.d, emptied: back });
        expect(mac.text()).toEqual(all);
      });
    });

    test("an exercise he rewrites once it is back stays his, while sync still waits for the last one", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync(mac.d);
      for (let i = 1; i < 12; i++) mac.map.set(`cards/c${i}.md`, enc.encode(`${i}\n`));
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 1 }]);
      mac.map.set("cards/c5.md", enc.encode("rewritten\n"));
      expect((await sync(mac.d)).emptied).toHaveLength(1);
      mac.map.set("cards/c0.md", enc.encode("0\n"));
      await sync(mac.d);
      expect(mac.text()).toEqual({ ...start, "cards/c5.md": "rewritten\n" });
      expect(deletes(server)).toBe(0);
    });

    test("a small library that lost everything asks, though no folder held ten files", async () => {
      const server = standIn();
      const start: Record<string, string> = { "skills.yaml": "skills: []\n" };
      for (let i = 0; i < 6; i++) Object.assign(start, { [`cards/c${i}.md`]: `${i}\n`, [`items/2026/s${i}/doc.md`]: `${i}\n` });
      const [mac] = await devices(1, server.remote, [start]);
      await sync(mac!.d);
      for (const path of Object.keys(start)) if (path !== "skills.yaml") mac!.map.delete(path);
      expect((await sync(mac!.d)).emptied).toEqual([{ folder: "items", count: 6 }, { folder: "cards", count: 6 }]);
      await sync({ ...mac!.d, emptied: { folders: ["items", "cards"], back: true } });
      expect(mac!.text()).toEqual(start);
    });

    test("typed when nothing was asked, Put back is only for the folders he names; Delete everywhere stops one cut off", async () => {
      const { server, mac, start, back, nothingComes } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "chats/a.json": "{}\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.delete("chats/a.json");
      mac.map.delete("cards/c1.md");
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual(start);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync({ ...mac.d, remote: nothingComes, emptied: back }).catch(() => {});
      await sync({ ...mac.d, emptied: { folders: ["cards"] } });
      expect(Object.keys(mac.text()).filter((path) => path.startsWith("cards/"))).toEqual([]);
      expect(deletes(server)).toBe(13);
    });

    test("a feed unfollowed just before the loss stays unfollowed, and settings made afresh once he was asked never stand", async () => {
      const { mac, start, back } = await emptiedMac();
      const FEEDS = "feeds:\n  - a\n  - b\n  - c\n  - d\n";
      for (const [path, text] of Object.entries({ ...start, "feeds.yaml": FEEDS })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.set("feeds.yaml", enc.encode(FEEDS.replace("  - b\n", "")));
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      expect((await sync(mac.d)).emptied).toHaveLength(1);
      mac.map.set("skills.yaml", enc.encode("ai: claude\nskills: []\n"));
      await sync(mac.d);
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual({ ...start, "feeds.yaml": FEEDS.replace("  - b\n", "") });
    });

    test("asked for by name, a loss too small to ask about comes back too", async () => {
      const { server, mac, start, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (let i = 1; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual(start);
      expect(deletes(server)).toBe(0);
    });

    test("a note begun in a second loss never stands for the old one, though he had put it back changed the first time", async () => {
      const { mac, start, back, nothingComes } = await emptiedMac();
      const all: Record<string, string> = { ...start, "cards/note.md": "one\ntwo\nthree\n" };
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const cards = [...mac.map].filter(([path]) => path.startsWith("cards/"));
      const lose = () => cards.forEach(([path]) => mac.map.delete(path));
      lose();
      await sync(mac.d);
      for (const [path, bytes] of cards) mac.map.set(path, bytes);
      mac.map.set("cards/note.md", enc.encode("one\ntwo\nthree\nfour\n"));
      await sync({ ...mac.d, remote: nothingComes }).catch(() => {});
      lose();
      await sync(mac.d);
      mac.map.set("cards/note.md", enc.encode("new\n"));
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual(all);
    });

    test("skills he takes away while sync waits stay away, and an older highlight log with a new line loses none", async () => {
      const { mac, start } = await emptiedMac();
      const LOGGED = "items/2026/x/annotations.mac.jsonl";
      const many = "skills:\n" + ["a", "b", "c", "d"].map((id) => `  - id: ${id}\n`).join("");
      const lines = Array.from({ length: 10 }, (_, i) => `{"h":${i}}\n`);
      for (const [path, text] of Object.entries({ ...start, "skills.yaml": many, [LOGGED]: lines.join("") })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of [...mac.map.keys()]) if (/^(cards|items)/.test(path)) mac.map.delete(path);
      await sync(mac.d);
      mac.map.set("skills.yaml", enc.encode("skills:\n  - id: a\n"));
      mac.map.set(LOGGED, enc.encode(lines.slice(0, 8).join("") + "{\"h\":\"new\"}\n"));
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()["skills.yaml"]).toBe("skills:\n  - id: a\n");
      expect(mac.text()[LOGGED]!.split("\n").filter(Boolean).sort()).toEqual([...lines.map((l) => l.trim()), "{\"h\":\"new\"}"].sort());
    });

    test("Put back holds also before the settings ever synced", async () => {
      const { server, mac, start, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const files = mac.d.state.files;
      for (const [id, f] of Object.entries(files)) if (!/^cards\/c[0-5]\.md$/.test(f.path)) delete files[id];
      for (let i = 0; i < 6; i++) mac.map.delete(`cards/c${i}.md`);
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual(start);
      expect(deletes(server)).toBe(0);
    });

    test("settings of his own are kept once he puts the library back over a fresh one, and a goal set while he has no skills yet", async () => {
      const { mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const goal = start["skills.yaml"] + "goal: 20\n";
      mac.map.set("skills.yaml", enc.encode(goal));
      const moved = new Map(mac.map);
      mac.map.clear();
      mac.map.set("skills.yaml", enc.encode("ai: claude\nskills: []\n"));
      await sync(mac.d);
      for (const [path, bytes] of moved) mac.map.set(path, bytes);
      await sync(mac.d);
      expect(mac.text()).toEqual({ ...start, "skills.yaml": goal });

      mac.map.set("skills.yaml", enc.encode("ai: claude\nskills: []\n"));
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync(mac.d);
      mac.map.set("skills.yaml", enc.encode("ai: claude\nskills: []\ngoal: 5\n"));
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()).toEqual({ ...start, "skills.yaml": "ai: claude\nskills: []\ngoal: 5\n" });
    });

    test("deletes made on another device, carried out here by a sync cut off before it was saved, ask nothing", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const [phone] = await devices(1, server.remote);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder) } });
      for (let i = 0; i < 12; i++) phone!.map.delete(`cards/c${i}.md`);
      expect((await sync(phone!.d)).emptied).toBeUndefined();
      expect(phone!.text()).toEqual(mac.text());
    });

    test("a skill added to a fresh library's settings, before sync asks or after, never stands for all of his", async () => {
      for (const early of [true, false]) {
        const { mac, start } = await emptiedMac();
        for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
        await sync(mac.d);
        mac.map.clear();
        const fresh = "ai: claude\nskills:\n  - id: new\n    name: New\n";
        mac.map.set("skills.yaml", enc.encode(early ? fresh : "ai: claude\nskills: []\n"));
        const { emptied } = await sync(mac.d);
        mac.map.set("skills.yaml", enc.encode(fresh));
        await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
        expect(mac.text()).toEqual(start);
        expect(mac.kept.get("skills.yaml")).toBe(fresh);
      }
    });

    test.each(["", "items/"])("settings he changed in a library with no skills yet come back over a fresh library's (copied back first: %p)", async (first) => {
      const { mac, start } = await emptiedMac();
      const his = { ...start, "skills.yaml": "ai: codex\nskills: []\n" };
      for (const [path, text] of Object.entries(his)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.clear();
      mac.map.set("skills.yaml", enc.encode(defaultSkillsYaml()));
      if (first) for (const [path, text] of Object.entries(his)) if (path.startsWith(first)) mac.map.set(path, enc.encode(text));
      const { emptied } = await sync(mac.d);
      const { replaced } = await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(replaced).toEqual(["skills.yaml"]);
      expect(mac.text()).toEqual(his);
    });

    test("the first skill he adds to a library with none stays, though his only folder of files goes before it syncs", async () => {
      const { mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "skills.yaml": defaultSkillsYaml() })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const his = "ai: claude\nskills:\n  - id: first\n    name: First\n";
      mac.map.set("skills.yaml", enc.encode(his));
      for (const path of Object.keys(start)) if (/^(cards|items)\//.test(path)) mac.map.delete(path);
      await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: ["cards", "items"], back: true } });
      expect(mac.text()).toEqual({ ...start, "skills.yaml": his });
    });

    test("one skill made again by the same name doesn't make a fresh library's settings his", async () => {
      const { mac, start } = await emptiedMac();
      const skills = "ai: claude\nskills:\n" + ["ai", "b", "c"].map((id) => `  - id: ${id}\n    name: ${id}\n`).join("");
      for (const [path, text] of Object.entries({ ...start, "skills.yaml": skills })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.clear();
      mac.map.set("skills.yaml", enc.encode("ai: claude\nskills:\n  - id: ai\n    name: ai\n"));
      const { emptied } = await sync(mac.d);
      const { replaced } = await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(replaced).toEqual(["skills.yaml"]);
      expect(mac.text()).toEqual({ ...start, "skills.yaml": skills });
    });

    test("an exercise he put back in another wording than it synced is never settled without a word", async () => {
      const { mac, start } = await emptiedMac();
      const lines = Array.from({ length: 10 }, (_, i) => `line ${i}\n`);
      const now = { ...start, "cards/c0.md": lines.join("") };
      for (const [path, text] of Object.entries(now)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.set(`cards/c${i}.md`, enc.encode(start[`cards/c${i}.md`]!));
      mac.map.set("cards/c0.md", enc.encode(lines.join("").replace("line 4", "old line 4")));
      expect((await sync(mac.d)).conflicts).toEqual(["cards/c0.md"]);
    });

    test("one of two feeds unfollowed before only the exercises went stays unfollowed", async () => {
      const { mac, start, back } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "feeds.yaml": "feeds:\n  - url: a\n    title: A\n  - url: b\n    title: B\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const one = "feeds:\n  - url: a\n    title: A\n";
      mac.map.set("feeds.yaml", enc.encode(one));
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      expect((await sync(mac.d)).emptied).toHaveLength(1);
      await sync({ ...mac.d, emptied: back });
      expect(mac.text()).toEqual({ ...start, "feeds.yaml": one });
    });

    test("skill folders moved into a group folder in Finder are no loss", async () => {
      const { server, mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start };
      for (const id of "abcdef") Object.assign(all, { [`skills/${id}/notes.md`]: `# ${id}\n`, [`skills/${id}/.skill`]: `${id}\n` });
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(all)) if (path.startsWith("skills/")) {
        mac.map.set(path.replace("skills/", "skills/Work/"), mac.map.get(path)!);
        mac.map.delete(path);
      }
      expect((await sync(mac.d)).emptied).toBeUndefined();
      const [phone] = await devices(1, server.remote);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      expect(phone!.text()).toEqual(mac.text());
      expect(phone!.map.has("skills/Work/a/notes.md")).toBe(true);
    });

    /** Another device in step with the Mac. */
    async function second(server: ReturnType<typeof standIn>, mac: { d: Device }) {
      const [phone] = await devices(1, server.remote);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      return phone!;
    }

    test("a new source with the same thumbnail as a lost one hides no loss, nor does one note begun again among five lost", async () => {
      for (const kind of ["items", "skills"]) {
        const { server, mac, start } = await emptiedMac();
        const all: Record<string, string> = { ...start };
        for (const id of "abcde") Object.assign(all, kind === "items"
          ? { [`items/2026/${id}/doc.md`]: `${id}\n`, [`items/2026/${id}/thumb.jpg`]: "same" }
          : { [`skills/${id}/notes.md`]: `# ${id}\nwords\n`, [`skills/${id}/.skill`]: `${id}\n` });
        for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
        await sync(mac.d);
        for (const path of [...mac.map.keys()]) if (path.startsWith(kind + "/")) mac.map.delete(path);
        if (kind === "items") (mac.map.set("items/2026/new/doc.md", enc.encode("new\n")), mac.map.set("items/2026/new/thumb.jpg", enc.encode("same")));
        else (mac.map.set("skills/a/notes.md", enc.encode("new\n")), mac.map.set("skills/a/.skill", enc.encode("a\n")));
        expect((await sync(mac.d)).emptied?.map((g) => g.folder)).toEqual([kind]);
        expect(deletes(server)).toBe(0);
      }
    });

    test("one put back by hand in an older wording is never settled without a word when he deletes the rest everywhere", async () => {
      const { server, mac, start, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "cards/c0.md": "a\nb\nc\nd\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      lose();
      await sync(mac.d);
      mac.map.set("cards/c0.md", enc.encode("a\nold\nc\nd\n"));
      const { conflicts, replaced = [] } = await sync({ ...mac.d, emptied: { folders: back.folders } });
      expect([...conflicts, ...replaced]).toEqual(["cards/c0.md"]);
      expect(deletes(server)).toBe(11);
    });

    test("Delete everywhere whose answer was lost never deletes again what another device brought back and edited since", async () => {
      const { server, mac, start, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const phone = await second(server, mac);
      lose();
      await sync(mac.d);
      const deaf: Remote = { ...server.remote, put: async (...a) => {
        await server.remote.put(...a);
        throw new Error("lost");
      } };
      await expect(sync({ ...mac.d, remote: deaf, emptied: { folders: back.folders } })).rejects.toThrow("lost");
      const before = new Set(phone.map.keys());
      await sync(phone.d);
      const [path] = [...before].filter((p) => !phone.map.has(p));
      phone.map.set(path!, enc.encode("brought back\n"));
      await sync(phone.d);
      phone.map.set(path!, enc.encode("brought back, and edited\n"));
      await sync(phone.d);
      await sync(mac.d);
      await sync(phone.d);
      expect(phone.text()[path!]).toBe("brought back, and edited\n");
      expect([...phone.map.keys()].filter((p) => p.startsWith("cards/"))).toEqual([path!]);
    });

    test("Delete everywhere that went through, the app shut down before it was saved, never deletes again what was brought back since", async () => {
      const { server, mac, start, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const phone = await second(server, mac);
      lose();
      await sync(mac.d);
      let saved = "";
      await sync({ ...mac.d, emptied: { folders: back.folders }, checkpoint: () => void (saved ||= JSON.stringify(mac.d.state)) });
      mac.d.state = JSON.parse(saved);
      await sync(phone.d);
      phone.map.set("cards/c0.md", enc.encode("brought back\n"));
      await sync(phone.d);
      await sync(mac.d);
      await sync(phone.d);
      expect(phone.text()["cards/c0.md"]).toBe("brought back\n");
      expect(mac.text()["cards/c0.md"]).toBe("brought back\n");
    });

    test("a folder emptied again as Put back ends is asked about by the next sync", async () => {
      const { server, mac, lose, back } = await emptiedMac();
      await sync(mac.d);
      expect((await sync({ ...mac.d, emptied: back, progress: (done, of) => { if (done === of) lose(); } })).pending).toBe(true);
      expect(deletes(server)).toBe(0);
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 12 }]);
    });

    test("exercises and a review log that go while a sync is under way are asked about by the next, never sent as deletes", async () => {
      const { server, mac, start, lose } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const slow: Remote = { ...server.remote, changes: async (since) => (lose(), server.remote.changes(since)) };
      expect((await sync({ ...mac.d, remote: slow })).pending).toBe(true);
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 12 }]);
      expect(deletes(server)).toBe(0);
    });

    test("one exercise he deletes while a sync is under way waits for the next", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const slow: Remote = { ...server.remote, changes: async (since) => (mac.map.delete("cards/c0.md"), server.remote.changes(since)) };
      expect((await sync({ ...mac.d, remote: slow })).pending).toBe(true);
      expect(deletes(server)).toBe(0);
      expect((await sync(mac.d)).pending).toBeUndefined();
      expect(deletes(server)).toBe(1);
    });

    test("Delete everywhere that never reached the server also takes what another device edited twice since", async () => {
      const { server, mac, start, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const phone = await second(server, mac);
      lose();
      await sync(mac.d);
      const cut: Remote = { ...server.remote, put: async () => { throw new Error("offline"); } };
      await expect(sync({ ...mac.d, remote: cut, emptied: { folders: back.folders } })).rejects.toThrow("offline");
      for (const text of ["one\n", "two\n"]) {
        for (let i = 0; i < 12; i++) phone.map.set(`cards/c${i}.md`, enc.encode(text));
        await sync(phone.d);
      }
      // The server can't say now what became of them: they wait, and are not brought back.
      const mute: Remote = { ...server.remote, versions: async () => { throw new SyncError("busy", 500); } };
      expect((await sync({ ...mac.d, remote: mute })).pending).toBe(true);
      expect([...mac.map.keys()].filter((p) => p.startsWith("cards/"))).toEqual([]);
      await sync(mac.d);
      expect([...mac.map.keys()].filter((p) => p.startsWith("cards/"))).toEqual([]);
      expect(deletes(server)).toBe(12);
    });

    test("two cleared skill notes alike hide no loss of the others", async () => {
      const { mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start };
      for (const id of "abcdef") Object.assign(all, { [`skills/${id}/notes.md`]: id === "a" ? "" : `# ${id}\n`, [`skills/${id}/.skill`]: `${id}\n` });
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(all)) if (path.startsWith("skills/")) mac.map.delete(path);
      mac.map.set("skills/new/notes.md", enc.encode(""));
      mac.map.set("skills/new/.skill", enc.encode("new\n"));
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "skills", count: 12 }]);
    });

    test("a second loss in the pause, after his sources were back, brings his feeds back too", async () => {
      const { mac, start } = await emptiedMac();
      const all = { ...start, "feeds.yaml": "feeds:\n  - a\n  - b\n  - c\n" };
      const restore = (from: string) => { for (const [path, text] of Object.entries(all)) if (path.startsWith(from)) mac.map.set(path, enc.encode(text)); };
      restore("");
      await sync(mac.d);
      for (const path of Object.keys(all)) if (/^(cards|items)\//.test(path)) mac.map.delete(path);
      await sync(mac.d);
      restore("items/");
      await sync(mac.d);
      for (const path of Object.keys(all)) if (path !== "skills.yaml") mac.map.delete(path);
      mac.map.set("feeds.yaml", enc.encode("feeds:\n  - new\n"));
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()).toEqual(all);
    });

    test("one copied back, then gone again as the others come, keeps the question standing", async () => {
      const { server, mac, start, lose } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      lose();
      await sync(mac.d);
      mac.map.set("cards/c0.md", enc.encode("0\n"));
      await sync(mac.d);
      mac.map.delete("cards/c0.md");
      for (let i = 1; i < 12; i++) mac.map.set(`cards/c${i}.md`, enc.encode(`${i}\n`));
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 1 }]);
      expect(deletes(server)).toBe(0);
    });

    test("a copy set aside before the app was shut down is still said by the next sync", async () => {
      const { mac, start, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      lose();
      await sync(mac.d);
      mac.map.set("cards/c0.md", enc.encode("another\n"));
      // Only what was saved along the way is left.
      let saved = "";
      const write = mac.d.files.write;
      mac.d.files.write = async (path, ...rest) => {
        await write(path, ...rest);
        if (path === "cards/c0.md") throw new Error("shut down");
      };
      await expect(sync({ ...mac.d, emptied: back, checkpoint: () => void (saved = JSON.stringify(mac.d.state)) })).rejects.toThrow("shut down");
      mac.d.files.write = write;
      mac.d.state = JSON.parse(saved);
      expect((await sync(mac.d)).replaced).toEqual(["cards/c0.md"]);
      expect((await sync(mac.d)).replaced).toBeUndefined();
    });

    test("a loss is asked about though another device deleted some of the files meanwhile", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      const [phone] = await devices(1, server.remote);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      for (let i = 0; i < 3; i++) phone!.map.delete(`cards/c${i}.md`);
      await sync(phone!.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 9 }]);
      expect(deletes(server)).toBe(3);
    });

    test("a skill note begun again with its marker hides no loss, and an exercise counts while only its versions are missing", async () => {
      const { server, mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start, "cards/c0.variants.jsonl": "{}\n" };
      for (const id of "abcdefgh") Object.assign(all, { [`skills/${id}/notes.md`]: `# ${id}\none\ntwo\n`, [`skills/${id}/.skill`]: `${id}\n` });
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(all)) if (/^(skills|cards)\//.test(path)) mac.map.delete(path);
      mac.map.set("skills/a/notes.md", enc.encode("new\n"));
      mac.map.set("skills/a/.skill", enc.encode("a\n"));
      expect((await sync(mac.d)).emptied!.map((g) => g.folder)).toEqual(["cards", "skills"]);
      for (const [path, text] of Object.entries(all)) if (!path.endsWith(".variants.jsonl")) mac.map.set(path, enc.encode(text));
      expect((await sync(mac.d)).emptied).toEqual([{ folder: "cards", count: 1 }]);
      expect(deletes(server)).toBe(0);
    });

    test("starting over, he deletes everywhere: his new settings stand, and a waiting link he took away stays away", async () => {
      const { mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "inbox/a.link.json": "{}\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of [...mac.map.keys()]) if (/^(cards|items)/.test(path)) mac.map.delete(path);
      mac.map.set("skills.yaml", enc.encode("skills: [new]\n"));
      const { emptied } = await sync(mac.d);
      mac.map.delete("inbox/a.link.json");
      await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder) } });
      await sync(mac.d);
      expect(mac.text()).toEqual({ "skills.yaml": "skills: [new]\n", [LOG]: start[LOG]! });
    });

    test("a folder lost in steps: what goes later is kept too, and a fresh library's settings never replace his", async () => {
      const { server, mac, start } = await emptiedMac();
      const all: Record<string, string> = { ...start, "feeds/read.jsonl": "{}\n" };
      for (const [path, text] of Object.entries(all)) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      expect((await sync(mac.d)).emptied).toHaveLength(1);
      mac.map.clear();
      mac.map.set("skills.yaml", enc.encode("# fresh\nskills: []\n"));
      const { emptied } = await sync(mac.d);
      expect(emptied).toHaveLength(2);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()).toEqual(all);
      expect(server.versions).toHaveLength(server.head.size);
    });

    test("everything moved away and back again keeps what he had not synced", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "chats/a.json": "[\n1,\n2,\n3\n]\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.set("chats/a.json", enc.encode("[\n1,\n2,\n3,\n4\n]\n"));
      // An older copy of the log, from a backup: no rating is lost with it.
      mac.map.set(LOG, enc.encode("{\"r\":2}\n"));
      const moved = new Map(mac.map);
      for (const path of [...mac.map.keys()]) if (path !== "skills.yaml") mac.map.delete(path);
      await sync(mac.d);
      for (const [path, bytes] of moved) mac.map.set(path, bytes);
      expect((await sync(mac.d)).replaced).toBeUndefined();
      expect(mac.text()).toEqual({ ...start, "chats/a.json": "[\n1,\n2,\n3,\n4\n]\n" });
      expect(deletes(server)).toBe(0);
    });

    test("one deleted long before a Delete everywhere can still be made again on another device", async () => {
      const { mac, server, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "cards/old.md": "old\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      mac.map.delete("cards/old.md");
      await sync(mac.d);
      for (let i = 0; i < 12; i++) mac.map.delete(`cards/c${i}.md`);
      await sync({ ...mac.d, emptied: { folders: ["cards"] } });
      const [phone] = await devices(1, server.remote, [{}]);
      phone!.d.keys = mac.d.keys;
      await sync(phone!.d);
      phone!.map.set("cards/old.md", enc.encode("again\n"));
      await sync(phone!.d);
      await sync(mac.d);
      expect(mac.text()["cards/old.md"]).toBe("again\n");
    });

    test("a fresh library with a rating already in it is another's: its settings never replace his", async () => {
      const { server, mac, start } = await emptiedMac();
      for (const [path, text] of Object.entries({ ...start, "reading/places.mac.jsonl": "{}\n" })) mac.map.set(path, enc.encode(text));
      await sync(mac.d);
      for (const path of Object.keys(start)) if (/^(cards|items)/.test(path)) mac.map.delete(path);
      mac.map.set(LOG, enc.encode("{\"r\":9}\n"));
      mac.map.set("skills.yaml", enc.encode("# fresh\nskills: []\n"));
      const { emptied } = await sync(mac.d);
      await sync({ ...mac.d, emptied: { folders: emptied!.map((e) => e.folder), back: true } });
      expect(mac.text()["skills.yaml"]).toBe(start["skills.yaml"]!);
      expect(mac.kept.get("skills.yaml")).toBe("# fresh\nskills: []\n");
      expect(mac.text()[LOG]!.trim().split("\n")).toHaveLength(3);
      expect(server.versions.filter((e) => e.id === Object.entries(mac.d.state.files).find(([, f]) => f.path === "skills.yaml")![0])).toHaveLength(1);
    });

    test("the Mac shuts down half way: what was still to come is not deleted, and comes", async () => {
      const { server, start, mac, back } = await emptiedMac();
      let saved = JSON.stringify(mac.d.state), blobs = 0;
      const cut = { ...server.remote, blob: async (b: string) => {
        if (++blobs > 5) throw new Error("shut down");
        return server.remote.blob(b);
      } };
      const checkpoint = () => void (saved = JSON.stringify(mac.d.state));
      await expect(sync({ ...mac.d, remote: cut, emptied: back, checkpoint })).rejects.toThrow("shut down");
      mac.d.state = JSON.parse(saved);
      expect((await sync(mac.d)).emptied).toBeUndefined();
      expect(deletes(server)).toBe(0);
      expect(mac.text()).toEqual(start);
    });

    test("a rating and a note made before the old ones are back leave neither lost", async () => {
      const { server, mac, back, nothingComes } = await emptiedMac();
      await expect(sync({ ...mac.d, remote: nothingComes, emptied: back })).rejects.toThrow("offline");
      mac.map.set(LOG, enc.encode("{\"r\":3}\n"));
      mac.map.set("cards/c0.md", enc.encode("typed again\n"));
      await sync(mac.d);
      expect(deletes(server)).toBe(0);
      expect(mac.text()[LOG]!.trim().split("\n").sort()).toEqual(["{\"r\":1}", "{\"r\":2}", "{\"r\":3}"]);
      expect(mac.text()["cards/c0.md"]).toBe("0\n");
      expect(mac.kept.get("cards/c0.md")).toBe("typed again\n");
    });

    test("one whose first upload lost its answer comes back too", async () => {
      const { server, start, mac, lose, back } = await emptiedMac();
      for (const [path, text] of Object.entries(start)) mac.map.set(path, enc.encode(text));
      mac.map.set("cards/x.md", enc.encode("just written\n"));
      const dropped: Remote = { ...server.remote, put: async (...a) => {
        await server.remote.put(...a);
        throw new Error("the line dropped");
      } };
      await expect(sync({ ...mac.d, remote: dropped })).rejects.toThrow("the line dropped");
      lose();
      mac.map.delete("cards/x.md");
      await sync({ ...mac.d, emptied: back });
      expect(deletes(server)).toBe(0);
      expect(mac.text()).toEqual({ ...start, "cards/x.md": "just written\n" });
    });

    test("those still to come are not offered as deleted, whose older version would then replace them", async () => {
      const { mac, back, nothingComes } = await emptiedMac();
      await expect(sync({ ...mac.d, remote: nothingComes, emptied: back })).rejects.toThrow("offline");
      const id = Object.entries(mac.d.state.files).find(([, f]) => f.path === "cards/c0.md")![0];
      const remote: Remote = { ...nothingComes, versions: async () => [{ id, blob: "older", version: 1, size: 1, replaced: 0 }] };
      expect((await restorable({ state: mac.d.state, remote })).map((r) => r.deleted)).toEqual([false]);
    });
  });

  test("everything but the settings gone: asked about, and Put back brings it all in", async () => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "skills: []\n", "items/2026/x/doc.md": "x\n" };
    for (let i = 0; i < 12; i++) start[`cards/c${i}.md`] = `question: ${i}\n`;
    const [phone] = await devices(1, server.remote, [start]);
    await sync(phone!.d);
    for (const path of Object.keys(start)) if (path.includes("/")) phone!.map.delete(path);
    expect((await sync(phone!.d)).emptied).toEqual([{ folder: "items", count: 1 }, { folder: "cards", count: 12 }]);
    await sync({ ...phone!.d, emptied: { folders: ["items", "cards"], back: true } });
    expect(deletes(server)).toBe(0);
    expect(phone!.text()).toEqual(start);
  });

  test("a folder made again with only a new settings file is never sent as deletes", async () => {
    const server = standIn();
    const start: Record<string, string> = { "skills.yaml": "ai: claude\nskills:\n  - id: a\n    name: A\n" };
    for (let i = 0; i < 12; i++) start[`cards/c${i}.md`] = `question: ${i}\n`;
    const [mac, phone] = await devices(2, server.remote, [start]);
    await sync(mac!.d);
    await sync(phone!.d);
    // The folder was lost and `ore init` wrote a fresh settings file into an empty one.
    mac!.map.clear();
    mac!.map.set("skills.yaml", enc.encode("# fresh\nskills: []\n"));
    expect((await sync(mac!.d)).emptied).toEqual([{ folder: "cards", count: 12 }]);
    expect(deletes(server)).toBe(0);
    await sync({ ...mac!.d, emptied: { folders: ["cards"], back: true } });
    await sync(phone!.d);
    expect(mac!.text()).toEqual(start);
    expect(phone!.text()).toEqual(start);
    // All but one deleted by hand is his to do.
    for (let i = 1; i < 12; i++) mac!.map.delete(`cards/c${i}.md`);
    await sync(mac!.d);
    await sync(phone!.d);
    expect(Object.keys(phone!.text()).sort()).toEqual(["cards/c0.md", "skills.yaml"]);
  });
});

test.each([["new", null], ["one that was here", "as last synced\n"]])("a note saved by another program while a file coming in is being written (%s) stays, for the next sync to merge", async (_, was) => {
  const lib = await tempLibrary();
  const path = "items/2026/a/notes.md";
  const full = join(lib.root, path);
  if (was) await Bun.write(full, was);
  else (await import("node:fs")).mkdirSync(dirname(full), { recursive: true });
  // Saves its note as soon as anything new shows beside it, as an editor that takes no lock may.
  const editor = Bun.spawn([process.execPath, "-e", `
    const { readdirSync, writeFileSync } = require("node:fs");
    const [dir, full] = process.argv.slice(-2);
    process.stdout.write("ready");
    while (!readdirSync(dir).some((n) => n.endsWith(".tmp")));
    writeFileSync(full, "unsynced draft");
  `, dirname(full), full], { stdout: "pipe" });
  await editor.stdout.getReader().read();
  const files = folderFiles(lib);
  // Big enough that writing it takes far longer than the editor's save.
  const wrote = await files.write(path, new Uint8Array(100_000_000).fill(97), was === null ? null : enc.encode(was)).catch((e) => e);
  await editor.exited;
  expect(await Bun.file(full).slice(0, 20).text()).toBe("unsynced draft");
  expect(wrote).toBeInstanceOf(Changed);
  expect((await files.list()).filter((p) => p.startsWith("items/"))).toEqual([path]);
  expect([...new Bun.Glob("**/*.tmp").scanSync({ cwd: lib.root, dot: true })]).toEqual([]);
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
