// The iPhone's library is a folder on the phone (D435): the core's writes reach the folder, and the
// Mac's edits (arriving through Ore Sync) reach the core. The folder here is a map standing in for the
// phone shell's file commands (apps/phone/src-tauri/src/lib.rs).
import { expect, test } from "bun:test";
import { Away, checkedState, emptyState, sync, type Remote } from "../../../packages/core/src/sync/client";
import { fileId, keysFrom, newLibraryKey, seal } from "../../../packages/core/src/sync/crypto";
import { library } from "../../../packages/cloud/src/library";
import { sqlite } from "../../../packages/cloud/src/sqlite";
import fs, { fresh, flush, landed, load, mountDisk, rescan, saveToDisk, syncFiles, syncState, wrote } from "../src/phone/fs";

const P = "/icloud";
let clock = 1000;
const folder = new Map<string, { text: string; mtime: number }>();
const sent: [string, string | null, boolean?][] = [];
const stamp = (rel: string) => `${folder.get(rel)!.mtime}:${folder.get(rel)!.text.length}`;
/** Files the scan lists but couldn't check (lib.rs `blocked`: an unreadable entry, an old iCloud placeholder). */
let waiting: string[] = [];
let other: string[] = [];
/** Files the folder holds that the phone lists but doesn't load, as base64. */
const shared = new Map<string, string>();

/** Files whose next read fails once, as lib.rs's `library_read` answers any failed read: null. */
const unreadable = new Set<string>();
/** Files no read ever gets (not UTF-8), and how many times each path was asked for. */
const broken = new Set<string>();
const asked = new Map<string, number>();
/** How many `library_read` calls are open at once, and the most there have been. */
const reading = { now: 0, most: 0 };

const invoke = async <T,>(cmd: string, args: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> => {
  // A binary file goes as its raw bytes (lib.rs `library_write`); kept here as base64 to compare.
  if (cmd === "library_write") {
    const rel = decodeURIComponent(options!.headers["x-path"]!);
    const text = Buffer.from(args as Uint8Array).toString("base64");
    sent.push([rel, text, true]);
    folder.set(rel, { text, mtime: ++clock });
    return [rel, clock, stamp(rel)] as T;
  }
  args = args as Record<string, unknown>;
  if (cmd === "library_scan") return { files: [...folder.keys()].map((r) => [r, folder.get(r)!.mtime, stamp(r)]), blocked: waiting, other } as T;
  if (cmd === "library_read") {
    reading.most = Math.max(reading.most, ++reading.now);
    await new Promise((r) => setTimeout(r, 1));
    reading.now--;
    for (const r of args.paths as string[]) asked.set(r, (asked.get(r) ?? 0) + 1);
    // A thumbnail or course cover comes as a data URL of its bytes (held here as base64), as lib.rs's `picture` has it.
    const read = (r: string) => {
      const text = folder.get(r)?.text;
      const kind = /\/(?:thumbnail|course-cover)\.(jpe?g|png)$/.exec(r)?.[1];
      return text !== undefined && kind ? `data:image/${kind.replace("jpg", "jpeg")};base64,${text}` : (text ?? null);
    };
    return (args.paths as string[]).map((r) => (unreadable.delete(r) || broken.has(r) ? null : read(r))) as T;
  }
  if (cmd === "library_bytes") return (shared.get(args.path as string) ?? null) as T;
  if (cmd === "library_apply") {
    if (applyHook) await applyHook();
    const out: [string, number, string][] = [];
    for (const [rel, text, b64] of args.ops as [string, string | null, boolean][]) {
      sent.push(b64 ? [rel, text, true] : [rel, text]);
      // The delete of a folder takes what is in it, as lib.rs removes a directory.
      if (text === null) for (const k of [...folder.keys()]) (k === rel || k.startsWith(rel + "/")) && folder.delete(k);
      else {
        folder.set(rel, { text, mtime: ++clock });
        out.push([rel, clock, stamp(rel)]);
      }
    }
    return out as T;
  }
  throw new Error(cmd);
};
/** Runs before each `library_apply`: holds or fails a save. */
let applyHook: (() => Promise<void>) | null = null;
/** An edit on the Mac, as iCloud brings it to the phone's folder. */
const mac = (rel: string, text: string | null) => (text === null ? folder.delete(rel) : folder.set(rel, { text, mtime: ++clock }));

test("the phone reads the folder, writes back to it, and reads in the Mac's edits", async () => {
  folder.set("skills.yaml", { text: "skills: []\n", mtime: 1 });
  folder.set("items/a-01/doc.md", { text: "# A", mtime: 1 });
  await mountDisk(P, "/root", invoke);
  expect(fs.readFileSync(`${P}/items/a-01/doc.md`, "utf8")).toBe("# A");
  expect(fs.statSync(`${P}/items/a-01/doc.md`).mtimeMs).toBe(1);

  // An atomic write sends the file once, never its temp file.
  fs.writeFileSync(`${P}/.skills.yaml.tmp`, "skills: [x]\n");
  fs.renameSync(`${P}/.skills.yaml.tmp`, `${P}/skills.yaml`);
  fs.appendFileSync(`${P}/reviews/2026-11.iphone.jsonl`, '{"a":1}\n');
  await flush();
  expect(sent).toEqual([
    ["skills.yaml", "skills: [x]\n"],
    ["reviews/2026-11.iphone.jsonl", '{"a":1}\n'],
  ]);
  expect(folder.get("skills.yaml")!.text).toBe("skills: [x]\n");
  // What the phone wrote itself isn't read back in as a change.
  expect(await rescan()).toBe(false);

  // The Mac edits a source and deletes another: both show after a rescan, and an emptied folder goes.
  mac("items/a-01/doc.md", "# A, edited");
  mac("items/b-02/doc.md", "# B");
  expect(await rescan()).toBe(true);
  expect(fs.readFileSync(`${P}/items/a-01/doc.md`, "utf8")).toBe("# A, edited");
  mac("items/b-02/doc.md", null);
  expect(await rescan()).toBe(true);
  expect(fs.existsSync(`${P}/items/b-02`)).toBe(false);
  expect(fs.readdirSync(`${P}/items`)).toEqual(["a-01"]);

  // A file the scan couldn't check is kept, not gone.
  folder.delete("items/a-01/doc.md");
  waiting = ["items/a-01/doc.md"];
  expect(await rescan()).toBe(false);
  expect(fs.readFileSync(`${P}/items/a-01/doc.md`, "utf8")).toBe("# A, edited");
  waiting = [];

  // Deleting a file the folder never had sends nothing.
  sent.length = 0;
  fs.writeFileSync(`${P}/scratch.md`, "x");
  fs.unlinkSync(`${P}/scratch.md`);
  await flush();
  expect(sent).toEqual([]);

  // A file deleted while its first write is still on its way is deleted from the folder too.
  fs.writeFileSync(`${P}/new.md`, "x");
  const first = flush();
  fs.unlinkSync(`${P}/new.md`);
  await first;
  await flush();
  expect(folder.has("new.md")).toBe(false);

  // A pasted picture reaches the folder as its bytes, and isn't dropped later as gone.
  sent.length = 0;
  fs.writeFileSync(`${P}/items/a-01/images/p.png`, new Uint8Array([137, 80, 78, 71]));
  await flush();
  expect(sent).toEqual([["items/a-01/images/p.png", "iVBORw==", true]]);
  await rescan();
  expect(fs.existsSync(`${P}/items/a-01/images/p.png`)).toBe(true);

  // A source deleted on the phone goes from the folder whole, with files the phone never loaded.
  sent.length = 0;
  fs.rmSync(`${P}/items/a-01`, { recursive: true });
  await flush();
  expect(sent[0]).toEqual(["items/a-01", null]);

  // A file the scan couldn't check can't be written over with what the phone wrongly thinks it holds.
  waiting = ["reviews/2026-10.iphone.jsonl"];
  await rescan();
  expect(() => fs.appendFileSync(`${P}/reviews/2026-10.iphone.jsonl`, "{}\n")).toThrow(/could not be read/);
  waiting = [];
});

test("a picture saved with an atomic write reaches the folder byte for byte", async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xd8, 0x00, 0x80]);
  sent.length = 0;
  fs.writeFileSync(`${P}/items/c-03/assets/.x.png.tmp`, png);
  fs.renameSync(`${P}/items/c-03/assets/.x.png.tmp`, `${P}/items/c-03/assets/x.png`);
  await flush();
  expect(sent).toEqual([["items/c-03/assets/x.png", Buffer.from(png).toString("base64"), true]]);
});

test("an episode's audio reaches the folder whole, then leaves memory and stays listed", async () => {
  // An hour's podcast is 60 MB or more: held after it was saved (and decoded as text), it cost the web view over a gigabyte.
  const mp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x80, 0x01]);
  sent.length = 0;
  fs.writeFileSync(`${P}/items/e-05/source.mp3`, mp3);
  expect(new Uint8Array(fs.readFileSync(`${P}/items/e-05/source.mp3`) as unknown as Uint8Array)).toEqual(mp3);
  await flush();
  expect(sent).toEqual([["items/e-05/source.mp3", Buffer.from(mp3).toString("base64"), true]]);
  expect(fs.existsSync(`${P}/items/e-05/source.mp3`)).toBe(true);
  expect(() => fs.readFileSync(`${P}/items/e-05/source.mp3`)).toThrow(/not loaded/);
  other = ["items/e-05/source.mp3"];
  await rescan();
  expect(fs.existsSync(`${P}/items/e-05/source.mp3`)).toBe(true);
  other = [];
});

test("a file the phone lists but doesn't load (audio, a PDF) is found, never copied as empty, and goes when the Mac deletes it", async () => {
  other = ["items/c-03/source.m4a"];
  await rescan();
  expect(fs.existsSync(`${P}/items/c-03/source.m4a`)).toBe(true);
  expect(() => fs.readFileSync(`${P}/items/c-03/source.m4a`)).toThrow(/not loaded/);
  sent.length = 0;
  expect(() => fs.renameSync(`${P}/items/c-03/source.m4a`, `${P}/items/c-03/moved.m4a`)).toThrow(/not loaded/);
  await flush();
  expect(sent).toEqual([]);
  other = [];
  await rescan();
  expect(fs.existsSync(`${P}/items/c-03/source.m4a`)).toBe(false);
});

test("a launch doesn't wait for a transcript the scan couldn't check", async () => {
  waiting = ["items/c-03/source.vtt"];
  const t0 = Date.now();
  await mountDisk(P, "/root", invoke);
  expect(Date.now() - t0).toBeLessThan(900);
  waiting = [];
});

test("a file the share sheet saved to the inbox is loaded when asked for, read as its bytes, and copied whole", async () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0x00, 0x80]);
  other = ["inbox/01X/paper.pdf"];
  shared.set("inbox/01X/paper.pdf", Buffer.from(pdf).toString("base64"));
  await rescan();
  expect(() => fs.readFileSync(`${P}/inbox/01X/paper.pdf`)).toThrow(/not loaded/);
  expect(await load(`${P}/inbox/01X/paper.pdf`)).toBe(true);
  expect(new Uint8Array(fs.readFileSync(`${P}/inbox/01X/paper.pdf`) as unknown as Uint8Array)).toEqual(pdf);
  sent.length = 0;
  fs.copyFileSync(`${P}/inbox/01X/paper.pdf`, `${P}/items/d-04/source.pdf`);
  await flush();
  expect(sent).toEqual([["items/d-04/source.pdf", Buffer.from(pdf).toString("base64"), true]]);
  // A shared text file reads as its text too.
  other = ["inbox/01X/paper.pdf", "inbox/01Z/notes.txt"];
  shared.set("inbox/01Z/notes.txt", Buffer.from("Spacing works.").toString("base64"));
  await rescan();
  await load(`${P}/inbox/01Z/notes.txt`);
  expect(fs.readFileSync(`${P}/inbox/01Z/notes.txt`, "utf8")).toBe("Spacing works.");
  // One that isn't in the folder (not downloaded yet) says so.
  expect(await load(`${P}/inbox/01Y/gone.pdf`)).toBe(false);
  // Imported and removed: it leaves the listing.
  other = [];
  await rescan();
  expect(fs.existsSync(`${P}/inbox/01X/paper.pdf`)).toBe(false);
});

test("a binary file is read back as one block copy, not byte by byte", async () => {
  // TypedArray.from walks its source one element at a time: on an hour's audio (60 MB) it took the web view
  // from 0.5 to 1.7 GB for half a second while the import renamed its temp file into place.
  const big = new Uint8Array([1, 2, 3, 255]);
  fs.writeFileSync(`${P}/items/c-03/source.mp3`, big);
  const from = Uint8Array.from;
  Uint8Array.from = (() => {
    throw new Error("read byte by byte");
  }) as typeof Uint8Array.from;
  try {
    expect([...(fs.readFileSync(`${P}/items/c-03/source.mp3`) as unknown as Uint8Array)]).toEqual([1, 2, 3, 255]);
  } finally {
    Uint8Array.from = from;
  }
});

test("a big folder is read in parts asked for together, not one after another", async () => {
  // Seven parts read in turn held the launch about 260 ms on a 950-source library.
  for (let i = 0; i < 900; i++) mac(`items/big-${i}/doc.md`, `# Big ${i}`);
  reading.most = 0;
  expect(await rescan()).toBe(true);
  expect(reading.most).toBe(3);
  expect(fs.readFileSync(`${P}/items/big-0/doc.md`, "utf8")).toBe("# Big 0");
  expect(fs.readFileSync(`${P}/items/big-899/doc.md`, "utf8")).toBe("# Big 899");
});

test("a failed save's retry never writes over a newer save of the same file that went through (F559)", async () => {
  // DATA-01 (deep scan 2026-11-24): the first save is held, a second save of the same note is queued behind
  // it, the first fails and the second lands; the next flush resent the first and the folder lost the second.
  mac("items/e-05/notes.md", "Base.");
  await rescan();
  let fail: (e: Error) => void = () => {};
  applyHook = () => new Promise<void>((_, reject) => (fail = reject));
  fs.writeFileSync(`${P}/items/e-05/notes.md`, "First draft.");
  const first = flush();
  await new Promise((r) => setTimeout(r, 0));
  applyHook = null;
  fs.writeFileSync(`${P}/items/e-05/notes.md`, "Second complete draft.");
  const second = flush();
  fail(new Error("offline"));
  await first;
  await second;
  expect(folder.get("items/e-05/notes.md")!.text).toBe("Second complete draft.");
  await flush();
  expect(folder.get("items/e-05/notes.md")!.text).toBe("Second complete draft.");
});

test("a Mac edit the phone failed to read once is read on the next scan, not left stale (F593)", async () => {
  folder.set("items/r-01/doc.md", { text: "Old source text.", mtime: ++clock });
  await rescan();
  expect(fs.readFileSync(`${P}/items/r-01/doc.md`, "utf8")).toBe("Old source text.");
  mac("items/r-01/doc.md", "New source text from the Mac.");
  unreadable.add("items/r-01/doc.md");
  await rescan();
  expect(fs.readFileSync(`${P}/items/r-01/doc.md`, "utf8")).toBe("Old source text.");
  expect(await rescan()).toBe(true);
  expect(fs.readFileSync(`${P}/items/r-01/doc.md`, "utf8")).toBe("New source text from the Mac.");
  // One that never reads (not UTF-8) is asked again, but a scan that read nothing new says nothing changed.
  folder.set("items/r-01/notes.md", { text: "\uFFFD", mtime: ++clock });
  unreadable.add("items/r-01/notes.md");
  await rescan();
  unreadable.add("items/r-01/notes.md");
  expect(await rescan()).toBe(false);
});

test("a file that never reads is asked a few scans in a row, then again only once it changes", async () => {
  const r = "items/r-02/doc.md";
  broken.add(r);
  folder.set(r, { text: "\uFFFD", mtime: ++clock });
  for (let i = 0; i < 6; i++) await rescan();
  expect(asked.get(r)).toBe(3);
  mac(r, "\uFFFD\uFFFD");
  await rescan();
  expect(asked.get(r)).toBe(4);
  broken.delete(r);
  mac(r, "Readable now.");
  await rescan();
  expect(fs.readFileSync(`${P}/${r}`, "utf8")).toBe("Readable now.");
});

test("a failed read blocks append and replacement until the existing file can be read (PHONE-01)", async () => {
  const r = "reviews/failed-read.iphone.jsonl";
  mac(r, '{"earlier":true}\n');
  unreadable.add(r);
  await rescan();
  expect(() => fs.appendFileSync(`${P}/${r}`, '{"new":true}\n')).toThrow(/could not be read/);
  fs.writeFileSync(`${P}/.replacement.tmp`, "replacement");
  expect(() => fs.renameSync(`${P}/.replacement.tmp`, `${P}/${r}`)).toThrow(/could not be read/);
  await flush();
  expect(folder.get(r)!.text).toBe('{"earlier":true}\n');
  await rescan();
  fs.appendFileSync(`${P}/${r}`, '{"new":true}\n');
  await flush();
  expect(folder.get(r)!.text).toBe('{"earlier":true}\n{"new":true}\n');
  fs.unlinkSync(`${P}/.replacement.tmp`);
  await flush();
});

test("sync stays pending through in-flight and queued batches, including a failed batch (PHONE-06)", async () => {
  let release!: () => void;
  const held = new Promise<void>((r) => release = r);
  let calls = 0;
  applyHook = async () => { if (++calls === 1) { await held; throw new Error("offline"); } };
  fs.writeFileSync(`${P}/pending-a.md`, "A");
  const first = flush();
  fs.writeFileSync(`${P}/pending-b.md`, "B");
  const second = flush();
  try {
    expect(syncState().unsent).toBe(2);
  } finally {
    release();
    await first;
    await second;
    applyHook = null;
  }
  expect(syncState().unsent).toBe(1); // failed A is still waiting to be retried
  await flush();
  expect(syncState().unsent).toBe(0);
  expect(folder.get("pending-a.md")!.text).toBe("A");
  expect(folder.get("pending-b.md")!.text).toBe("B");
});

test.each(["before retry", "during save"])("a queued deletion waits for the renamed copy, including edits %s", async (when) => {
  const old = `before-${when}.md`, next = `after-${when}.md`;
  mac(old, "Original");
  await mountDisk(P, "/root", invoke);
  const sync = syncFiles(P, f => f());
  const started = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  applyHook = async () => {
    applyHook = null;
    started.resolve();
    await release.promise;
    throw new Error("out of space");
  };
  try {
    await sync.write(next, new TextEncoder().encode("Edited"), null);
    const first = saveToDisk();
    await started.promise;
    await sync.remove(old, await sync.read(old));
    const second = saveToDisk();
    if (when === "during save") fs.writeFileSync(`${P}/${next}`, "Newest");
    release.resolve();
    expect((await Promise.allSettled([first, second])).map(r => r.status)).toEqual(["rejected", "rejected"]);
    expect(folder.get(old)?.text).toBe("Original");
    expect(folder.has(next)).toBe(false);
    expect(syncState().error).toContain("out of space");
    if (when === "before retry") fs.writeFileSync(`${P}/${next}`, "Newest");
  } finally {
    release.resolve();
    applyHook = null;
    sent.length = 0;
    await saveToDisk();
  }
  expect(sent).toEqual([[next, "Newest"], [old, null]]);
  expect(folder.get(next)?.text).toBe("Newest");
  expect(folder.has(old)).toBe(false);
});

test("a folder acknowledgment never reuses an indexed time for a newer local edit (PHONE-07)", async () => {
  const p = `${P}/skills/stamps/notes.md`;
  fs.writeFileSync(p, "alpha");
  const indexed = fs.statSync(p).mtimeMs;
  let release!: () => void;
  const held = new Promise<void>((r) => release = r);
  applyHook = () => held;
  const first = flush();
  fs.writeFileSync(p, "bravo");
  const newer = fs.statSync(p).mtimeMs;
  release();
  try {
    await first;
    expect(fs.statSync(p).mtimeMs).toBeGreaterThanOrEqual(newer);
    expect(fs.statSync(p).mtimeMs).toBeGreaterThan(indexed);
  } finally {
    applyHook = null;
    await flush();
  }
  const saved = fs.statSync(p).mtimeMs;
  mac("skills/stamps/notes.md", "delta");
  await rescan();
  expect(fs.statSync(p).mtimeMs).toBeGreaterThan(saved);
  expect(fs.readFileSync(p, "utf8")).toBe("delta");
});

test("a command reads the Mac's newer copy before it writes, so the phone never saves over an edit it hadn't read (F765)", async () => {
  const p = `${P}/items/b-01/source.md`;
  mac("items/b-01/source.md", "title: Old\nstatus: inbox\n");
  await rescan();
  // The Mac renames it; the phone, on screen, hasn't scanned since. Its next command reads the folder first.
  mac("items/b-01/source.md", "title: Mac's name\nstatus: inbox\n");
  await fresh(0);
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("inbox", "reading"));
  await flush();
  expect(folder.get("items/b-01/source.md")!.text).toBe("title: Mac's name\nstatus: reading\n");
  // What the command read in still counts as a change at the next rescan, so the screens show it.
  expect(await rescan()).toBe(true);
  expect(await rescan()).toBe(false);
});

// F1724
test("a command never waits on the phone's own upload to read the folder: the scan waits for the next one", async () => {
  let release!: () => void;
  applyHook = () => new Promise<void>((r) => (release = r));
  fs.writeFileSync(`${P}/items/b-01/audio-note.md`, "big");
  const going = flush();
  try {
    const t = Date.now();
    expect(await fresh(0)).toBe(false);
    expect(Date.now() - t).toBeLessThan(50);
  } finally {
    release();
    applyHook = null;
    await going;
  }
});

test("Ore Sync reads a thumbnail as the bytes on disk, not the data URL the folder shows it as, and writes one as bytes (F1259)", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
  mac("items/pic-09/thumbnail.jpg", Buffer.from(jpeg).toString("base64"));
  await rescan();
  const synced = syncFiles(P, (f) => f());
  expect(await synced.read("items/pic-09/thumbnail.jpg")).toEqual(jpeg);
  // One that came from Ore Sync lands as its bytes, and reads back the same.
  sent.length = 0;
  const next = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 7, 0xff, 0xd9]);
  await synced.write("items/pic-09/thumbnail.jpg", next, jpeg);
  await flush();
  expect(sent).toEqual([["items/pic-09/thumbnail.jpg", Buffer.from(next).toString("base64"), true]]);
  expect(await synced.read("items/pic-09/thumbnail.jpg")).toEqual(next);
  // Even when its bytes happen to read as text.
  const plain = new TextEncoder().encode("GIF89a");
  await synced.write("items/pic-09/course-cover.png", plain, null);
  await flush();
  expect(sent.at(-1)).toEqual(["items/pic-09/course-cover.png", Buffer.from(plain).toString("base64"), true]);
});

// F2163
test("a copy Ore Sync sets aside is written to the phone's disk, where nothing syncs", async () => {
  const synced = syncFiles(P, (f) => f());
  sent.length = 0;
  await synced.keep("items/b-01/meta.json", new TextEncoder().encode('{"title":"Old"}'));
  expect(sent).toHaveLength(1);
  const [path, body] = sent[0]!;
  expect(path).toMatch(/^\.ore\/conflicts\/[^/]+\/items\/b-01\/meta\.json$/);
  expect(Buffer.from(body as string, "base64").toString()).toBe('{"title":"Old"}');
  expect((await synced.list()).some((p) => p.startsWith(".ore/"))).toBe(false);
});

// F1656
test("a local phone uses its own disk even with sync disabled", async () => {
  const scans: unknown[] = [];
  await mountDisk(P, "/phone", async (cmd, args, options) => {
    if (cmd === "library_scan") scans.push(args);
    return invoke(cmd, args, options);
  }, { local: true, syncing: false });
  await rescan();
  expect(scans).toEqual([{ root: "/phone" }, { root: "/phone" }]);
  expect(syncState().shared).toBe(false);
});

// F1664
test("a phone never syncs a failed read as a deletion or as an older in-memory copy", async () => {
  const path = "items/still-here/doc.md";
  const library = syncFiles(P, (f) => f());
  mac(path, "on disk");
  unreadable.add(path);
  await rescan();
  expect(await library.list()).toContain(path);
  await expect(library.read(path)).rejects.toBeInstanceOf(Away);
  await rescan();
  expect(await library.read(path)).toEqual(new TextEncoder().encode("on disk"));
  mac(path, "newer");
  unreadable.add(path);
  await rescan();
  await expect(library.read(path)).rejects.toBeInstanceOf(Away);
  await rescan();
  expect(await library.read(path)).toEqual(new TextEncoder().encode("newer"));
});

// F1689
test("a waiting article never holds the rest of the phone library at launch", async () => {
  mac("skills.yaml", "skills: []\n");
  mac("items/ready/doc.md", "Already on this iPhone.");
  const missing = "items/wait/doc.md";
  const month = "reviews/2026-03.mac.jsonl";
  waiting = [missing, month];
  let scans = 0;
  try {
    await mountDisk(P, "/root", async (cmd, args, options) => {
      if (cmd === "library_scan" && ++scans > 1) throw new Error("waited for a single document before returning");
      return invoke(cmd, args, options);
    });
    expect(scans).toBe(1);
    expect(fs.readFileSync(P + "/items/ready/doc.md", "utf8")).toBe("Already on this iPhone.");
    expect(fs.readdirSync(P + "/items")).toContain("wait");
    expect(() => fs.readFileSync(P + "/" + missing, "utf8")).toThrow(/could not be read/);
    expect(fs.readdirSync(P + "/reviews")).toContain("2026-03.mac.jsonl");
    expect(() => fs.readFileSync(P + "/" + month, "utf8")).toThrow(/could not be read/);
  } finally {
    waiting = [];
    mac(missing, "Landed.");
    mac(month, "real history");
    await mountDisk(P, "/root", invoke);
  }
  expect(fs.readFileSync(P + "/" + missing, "utf8")).toBe("Landed.");
  expect(fs.readFileSync(P + "/" + month, "utf8")).toBe("real history");
});

// F1690
test("a waiting note or failed log prevents deleting its whole folder and only its folder", async () => {
  const prefix = "items/preview-wait";
  const note = prefix + "/notes.md";
  const log = prefix + "/annotations.ipad.jsonl";
  mac(prefix + "/doc.md", "A preview");
  mac(log, "My highlight");
  unreadable.add(log);
  waiting = [note];
  await rescan();
  sent.length = 0;
  try {
    expect(() => fs.rmSync(P + "/" + prefix, { recursive: true })).toThrow(/could not be read/);
    expect(fs.existsSync(P + "/" + prefix + "/doc.md")).toBe(true);
    expect(fs.existsSync(P + "/" + log)).toBe(true);
    expect(() => fs.unlinkSync(P + "/" + log)).toThrow(/could not be read/);
    fs.writeFileSync(P + "/items/ready/notes.md", "A different note");
    await flush();
    expect(sent).toEqual([["items/ready/notes.md", "A different note"]]);
  } finally {
    waiting = [];
    mac(note, "Arrived later");
    await rescan();
  }
  expect(fs.readFileSync(P + "/" + note, "utf8")).toBe("Arrived later");
  expect(fs.readFileSync(P + "/" + log, "utf8")).toBe("My highlight");
});

// F1691
test("a review log that went away cannot look current or disappear until the next scan", async () => {
  const r = "reviews/2026-04.mac.jsonl", path = P + "/" + r;
  mac(r, "my ratings");
  await rescan();
  const stamp = fs.statSync(path).mtimeMs;
  mac(r, "more ratings");
  unreadable.add(r);
  await rescan();
  expect(fs.statSync(path).mtimeMs).not.toBe(stamp);
  expect(() => fs.readFileSync(path, "utf8")).toThrow(/could not be read/);
  await rescan();
  expect(fs.readFileSync(path, "utf8")).toBe("more ratings");
  mac(r, null);
  waiting = [r];
  await rescan();
  try {
    expect(() => fs.readFileSync(path, "utf8")).toThrow(/could not be read/);
  } finally {
    waiting = [];
    await rescan();
  }
  expect(fs.existsSync(path)).toBe(false);
});

// F1696
test("a lost native read can't turn a waiting month or a changed note into an empty edit or sync", async () => {
  const month = "reviews/lost-batch.iphone.jsonl", note = "items/changed-batch/notes.md";
  mac(note, "before");
  waiting = [month];
  let interrupt = false;
  try {
    await mountDisk(P, "/root", async (cmd, args, options) => {
      if (interrupt && cmd === "library_read") throw new Error("read interrupted");
      return invoke(cmd, args, options);
    });
    waiting = [];
    mac(month, "my ratings");
    mac(note, "after");
    interrupt = true;
    await expect(rescan()).rejects.toThrow("read interrupted");
    const sync = syncFiles(P, (f) => f());
    for (const r of [month, note]) {
      const file = `${P}/${r}`;
      expect(() => fs.readFileSync(file, "utf8")).toThrow(/could not be read/);
      expect(() => fs.appendFileSync(file, "new")).toThrow(/could not be read/);
      await expect(sync.read(r)).rejects.toBeInstanceOf(Away);
    }
    interrupt = false;
    expect(await rescan()).toBe(true);
    expect(fs.readFileSync(P + "/" + month, "utf8")).toBe("my ratings");
    expect(fs.readFileSync(P + "/" + note, "utf8")).toBe("after");
  } finally {
    waiting = [];
    await mountDisk(P, "/root", invoke);
  }
});

// F1741
test("a failed folder scan cannot authorize a stale note write or sync and the next command checks again", async () => {
  const r = "items/scan-error/notes.md", article = "items/scan-error/doc.md";
  mac(r, "old");
  mac(article, "keep reading");
  let refused = false;
  try {
    await mountDisk(P, "/root", async (cmd, args, options) => {
      if (refused && cmd === "library_scan") throw new Error("scan interrupted");
      return invoke(cmd, args, options);
    });
    mac(r, "new from Mac");
    refused = true;
    await expect(fresh(0)).rejects.toThrow("scan interrupted");
    expect(fs.readFileSync(P + "/" + article, "utf8")).toBe("keep reading");
    expect(() => fs.appendFileSync(P + "/" + r, "typed on phone")).toThrow(/could not be read/);
    const sync = syncFiles(P, (f) => f());
    await expect(sync.read(r)).rejects.toBeInstanceOf(Away);
    await expect(sync.list()).rejects.toThrow(/check every file/);
    refused = false;
    expect(await fresh()).toBe(true);
    expect(fs.readFileSync(P + "/" + r, "utf8")).toBe("new from Mac");
    fs.appendFileSync(P + "/" + r, " and phone");
    await flush();
    expect(folder.get(r)?.text).toBe("new from Mac and phone");
  } finally {
    refused = false;
    await flush();
    await mountDisk(P, "/root", invoke);
  }
});

// F1697
test("Try again retries a now-readable file with the same size and date after automatic reads stop", async () => {
  const r = "items/retry-file/notes.md";
  mac(r, "still saved");
  broken.add(r);
  try {
    for (let n = 0; n < 4; n++) await rescan();
    expect(asked.get(r)).toBe(3);
  } finally {
    broken.delete(r);
  }
  await rescan({ retryFailed: true });
  expect(asked.get(r)).toBe(4);
  expect(fs.readFileSync(P + "/" + r, "utf8")).toBe("still saved");
});

test("a file put back after its folder was deleted is sent after the delete, so the folder keeps it", async () => {
  // Saves pile up unsent while the disk is full. He deletes a skill, then takes it back: the rewrite of its note
  // took the first write's place in the line, ahead of the folder's delete, and the folder lost the note.
  mac("skills/one/notes.md", "Base.");
  await rescan();
  applyHook = () => Promise.reject(new Error("out of space"));
  fs.writeFileSync(`${P}/skills/one/notes.md`, "First.");
  await flush();
  fs.rmSync(`${P}/skills/one`, { recursive: true });
  fs.mkdirSync(`${P}/skills/one`, { recursive: true });
  fs.writeFileSync(`${P}/skills/one/notes.md`, "Put back by Undo.");
  applyHook = null;
  await flush();
  expect(folder.get("skills/one/notes.md")?.text).toBe("Put back by Undo.");
  await rescan();
  expect(fs.readFileSync(`${P}/skills/one/notes.md`, "utf8")).toBe("Put back by Undo.");
});

// F2174
test("a command's writes are in the folder before it answers, and a command that wrote nothing waits on no one's", async () => {
  await flush();
  let release!: () => void;
  applyHook = () => new Promise<void>((ok) => (release = ok));
  try {
    const mark = wrote();
    fs.appendFileSync(`${P}/reviews/2026-12.iphone.jsonl`, '{"rating":3}\n');
    let answered = false;
    const answer = landed(mark).then(() => (answered = true));
    // A reader's command made meanwhile wrote nothing: it answers while the save is still out.
    await landed(wrote());
    await new Promise((r) => setTimeout(r, 20));
    expect(answered).toBe(false);
    expect(folder.has("reviews/2026-12.iphone.jsonl")).toBe(false);
    release();
    await answer;
    expect(folder.get("reviews/2026-12.iphone.jsonl")!.text).toBe('{"rating":3}\n');
  } finally {
    applyHook = null;
  }
});

test("a phone closed mid-rename resumes a folder spelling change from disk", async () => {
  const keys = await keysFrom(newLibraryKey());
  const blobs = new Map<string, Uint8Array>();
  const server = library(sqlite(":memory:"), {
    put: async (n, b) => void blobs.set(n, b), get: async n => blobs.get(n) ?? null,
    remove: async names => names.forEach(n => blobs.delete(n)),
  });
  const remote: Remote = {
    changes: async since => ({ ...server.changes(since), canReplace: true }),
    put: server.put, replace: server.replace, blob: async n => blobs.get(n)!,
  };
  const notes = Array.from({ length: 30 }, (_, i) => `${i}.md`);
  folder.clear();
  mac("skills.yaml", "skills: []\n");
  for (const name of notes) mac("notes/" + name, "Original " + name);
  const launch = async (visit: string) => {
    const disk: typeof import("../src/phone/fs") = await import("../src/phone/fs?" + visit);
    await disk.mountDisk(P, "/phone", invoke, { local: true, syncing: true });
    return disk;
  };
  const first = await launch("before-rename");
  const state = emptyState();
  const phone = { keys, remote, files: first.syncFiles(P, f => f(), state), state };
  await sync(phone);
  const replacements = await Promise.all(notes.map(async name => {
    const path = "Notes/" + name, id = await fileId(keys, path);
    return { id, base: 0, sealed: await seal(keys, id, path, new TextEncoder().encode("Edited " + name)) };
  }));
  const originals = await Promise.all(notes.map(async name => ({ id: await fileId(keys, "notes/" + name), base: 1 })));
  expect((await server.replace(replacements, originals)).ok).toBe(true);

  // As in phone/sync.ts, persist the cursor only after its writes, every 25 files.
  let saved = JSON.stringify(state), reads = 0;
  const checkpoint = async () => { await first.saveToDisk(); saved = JSON.stringify(state); };
  const progress = async (done: number) => { if (done % 25 === 0) await checkpoint(); };
  let atExit!: { files: typeof folder; saved: string };
  const interrupted = { ...remote, blob: async (n: string) => {
    if (++reads !== 26) return remote.blob(n);
    await first.saveToDisk();
    atExit = { files: new Map(folder), saved };
    throw new Error("iOS closed Ore");
  } };
  await expect(sync({ ...phone, remote: interrupted, checkpoint, progress })).rejects.toThrow("iOS closed Ore");
  // A process exit runs no finally. Ignore any rollback queued while unwinding the test.
  await first.saveToDisk();
  folder.clear();
  for (const [path, file] of atExit.files) folder.set(path, file);
  const next = await launch("after-rename");
  const history = checkedState(JSON.parse(atExit.saved));
  const result = await sync({ keys, remote, files: next.syncFiles(P, f => f(), history), state: history, checkpoint: next.saveToDisk });
  await next.saveToDisk();
  expect(result.pending || result.refused).toBeUndefined();
  for (const name of notes) {
    expect(folder.has("notes/" + name)).toBe(false);
    expect(folder.get("Notes/" + name)?.text).toBe("Edited " + name);
  }
});
