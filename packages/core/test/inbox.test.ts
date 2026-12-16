// Links added on the iPhone wait in inbox/ for the Mac to import them (D223).
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { importQueued, queueFile, queueLink, queuedLinks, removeQueuedLink } from "../src/inbox.ts";
import { paths } from "../src/library.ts";
import { tempLibrary } from "./helpers.ts";

test("a queued link waits, the Mac imports it, and a failure keeps its reason", async () => {
  const lib = await tempLibrary();
  expect(() => queueLink(lib, "not a link")).toThrow(/isn’t a link/);
  const a = queueLink(lib, " https://example.com/a ", ["ai"]);
  const b = queueLink(lib, "https://example.com/broken");
  expect(queuedLinks(lib).map((l) => [l.url, l.skills])).toEqual([
    ["https://example.com/a", ["ai"]],
    ["https://example.com/broken", []],
  ]);

  const seen: [string, string[]][] = [];
  const r = await importQueued(lib, async (url, skills) => {
    seen.push([url, skills]);
    if (url.endsWith("broken")) throw new Error("Couldn’t open that page (HTTP 404 from example.com).");
    return { id: "01X", title: "A" };
  });
  expect(seen).toEqual([["https://example.com/a", ["ai"]], ["https://example.com/broken", []]]);
  // `inbox` names the waiting item it came from, so the phone can open what a share became.
  expect(r.added).toEqual([{ id: "01X", title: "A", url: "https://example.com/a", inbox: expect.any(String) }]);
  expect(queuedLinks(lib).map((l) => [l.id, l.error])).toEqual([[b.id, "Couldn’t open that page (HTTP 404 from example.com)."]]);

  // A failed one is tried again (the Mac may have been offline), and the same failure isn't reported twice.
  const again = await importQueued(lib, async () => {
    throw new Error("Couldn’t open that page (HTTP 404 from example.com).");
  });
  expect([again.added, again.failed]).toEqual([[], []]);
  expect(queuedLinks(lib)).toHaveLength(1);
  removeQueuedLink(lib, b.id);
  // A link pasted without its scheme gets https://.
  expect(queueLink(lib, "example.com/c").url).toBe("https://example.com/c");
  removeQueuedLink(lib, queuedLinks(lib)[0]!.id);
  expect(queuedLinks(lib)).toEqual([]);
  expect(existsSync(paths.inbox(lib)) ? readdirSync(paths.inbox(lib)) : []).toEqual([]);
  expect(a.device.length).toBeGreaterThan(0);
});

test("the device that captured a link imports it first; another takes it after a few minutes, or at once when the first couldn't", async () => {
  const lib = await tempLibrary();
  const l = queueLink(lib, "https://example.com/shared");
  const file = join(paths.inbox(lib), `${l.id}.link.json`);
  const from = (patch: object) => writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), ...patch }));
  const tried: string[] = [];
  const add = async (url: string) => {
    tried.push(url);
    throw new Error("offline");
  };
  // Shared on the iPhone a minute ago: this device leaves it for the phone.
  from({ device: "iphone", added: new Date(Date.now() - 60_000).toISOString() });
  expect((await importQueued(lib, add)).failed).toEqual([]);
  expect(tried).toEqual([]);
  expect(queuedLinks(lib)[0]!.error).toBeUndefined();
  // The phone tried and couldn't (a video needs the Mac's tools): this device takes it at once.
  from({ error: "only on the Mac" });
  await importQueued(lib, add);
  expect(tried).toEqual(["https://example.com/shared"]);
  // Still waiting six minutes on with no word from the phone (its app never opened): this device takes it.
  from({ error: undefined, added: new Date(Date.now() - 6 * 60_000).toISOString() });
  await importQueued(lib, add);
  expect(tried).toHaveLength(2);
});

test("a file waits beside its item, is handed to the import by its path, and leaves nothing behind", async () => {
  const lib = await tempLibrary();
  const src = join(lib.root, "picked.md");
  writeFileSync(src, "# Spacing\n\nSpace your reviews.\n");
  const q = queueFile(lib, src, ["ai"], "Spacing notes.md");
  expect(queuedLinks(lib).map((l) => [l.url, l.file, l.skills])).toEqual([["Spacing notes.md", `${q.id}/Spacing notes.md`, ["ai"]]]);
  // It fails once (the phone can't read this kind): the file stays for the next device.
  await importQueued(lib, async () => {
    throw new Error("only on the Mac");
  });
  expect(readFileSync(join(paths.inbox(lib), q.file!), "utf8")).toContain("Space your reviews");
  const seen: string[] = [];
  const r = await importQueued(lib, async (input) => {
    seen.push(readFileSync(input, "utf8"));
    return { id: "01F", title: "Spacing notes" };
  });
  expect(seen).toEqual(["# Spacing\n\nSpace your reviews.\n"]);
  expect(r.added).toEqual([{ id: "01F", title: "Spacing notes", url: "Spacing notes.md", inbox: q.id }]);
  expect(readdirSync(paths.inbox(lib))).toEqual([]);
  // Removed before any import: the file goes too. An item whose file hasn't arrived yet isn't listed.
  const again = queueFile(lib, src);
  removeQueuedLink(lib, again.id);
  expect(readdirSync(paths.inbox(lib))).toEqual([]);
  const late = queueFile(lib, src);
  unlinkSync(join(paths.inbox(lib), late.file!));
  expect(queuedLinks(lib)).toEqual([]);
  removeQueuedLink(lib, late.id);
  // A name with two dots in a row is a name, not a way out of the inbox; a path that leaves it is never listed.
  const dotted = queueFile(lib, src, [], "report..final.md");
  expect(queuedLinks(lib).map((l) => l.url)).toEqual(["report..final.md"]);
  writeFileSync(join(paths.inbox(lib), `${dotted.id}.file.json`), JSON.stringify({ ...dotted, file: "../skills.yaml" }));
  expect(queuedLinks(lib)).toEqual([]);
});

test("removing a waiting file with Undo keeps its bytes and descriptor through repeated restore (PHONE-02)", async () => {
  const { restoreQueuedLink } = await import("../src/inbox.ts");
  const lib = await tempLibrary();
  const input = join(lib.root, "paper.pdf");
  const bytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0xff, 0x00]);
  writeFileSync(input, bytes);
  const q = queueFile(lib, input, ["ai"]);
  unlinkSync(input);
  const descriptor = join(paths.inbox(lib), `${q.id}.file.json`);
  const original = readFileSync(descriptor, "utf8");
  for (let i = 0; i < 2; i++) {
    removeQueuedLink(lib, q.id, true);
    expect(queuedLinks(lib)).toEqual([]);
    expect(readFileSync(join(paths.inbox(lib), q.file!))).toEqual(bytes);
    restoreQueuedLink(lib, q.id);
    expect(queuedLinks(lib)).toEqual([q]);
    expect(readFileSync(descriptor, "utf8")).toBe(original);
  }
  removeQueuedLink(lib, q.id);
  expect(existsSync(join(paths.inbox(lib), q.file!))).toBe(false);
});

test("Undo of a waiting link keeps its original metadata and refuses to replace a live entry (PHONE-02)", async () => {
  const { restoreQueuedLink } = await import("../src/inbox.ts");
  const lib = await tempLibrary();
  const q = queueLink(lib, "https://example.com/a", ["ai"]);
  removeQueuedLink(lib, q.id, true);
  const descriptor = join(paths.inbox(lib), `${q.id}.link.json`);
  writeFileSync(descriptor, JSON.stringify({ ...q, url: "https://example.com/new" }));
  expect(() => restoreQueuedLink(lib, q.id)).toThrow(/already waiting/);
  expect(queuedLinks(lib)[0]!.url).toBe("https://example.com/new");
  unlinkSync(descriptor);
  restoreQueuedLink(lib, q.id);
  expect(queuedLinks(lib)).toEqual([q]);
});

test("a removed entry kept for Undo is dropped, with its file, a day after it was removed (PHONE-02)", async () => {
  const { restoreQueuedLink, KEEP_REMOVED_MS } = await import("../src/inbox.ts");
  const lib = await tempLibrary();
  const input = join(lib.root, "old.pdf");
  writeFileSync(input, "x");
  const old = queueFile(lib, input);
  const fresh = queueLink(lib, "https://example.com/b");
  removeQueuedLink(lib, old.id, true);
  const kept = join(paths.inbox(lib), "removed", `${old.id}.file.json`);
  // Queued long ago, removed just now: still there for an Undo.
  removeQueuedLink(lib, fresh.id, true);
  expect(existsSync(kept)).toBe(true);
  const then = new Date(Date.now() - KEEP_REMOVED_MS - 1000);
  utimesSync(kept, then, then);
  restoreQueuedLink(lib, fresh.id);
  removeQueuedLink(lib, fresh.id, true);
  expect(existsSync(kept)).toBe(false);
  expect(existsSync(join(paths.inbox(lib), old.id))).toBe(false);
  expect(() => restoreQueuedLink(lib, old.id)).toThrow(/no removed link/);
});

for (const removeOriginal of [false, true]) {
  test(`removing ${removeOriginal ? "the original" : "a sync copy"} preserves a queued file's surviving descriptor (feeds-01)`, async () => {
    const { copyFileSync } = await import("node:fs");
    const lib = await tempLibrary();
    const input = join(lib.root, "capture.md");
    writeFileSync(input, "Captured words");
    const q = queueFile(lib, input);
    const copyId = `${q.id} 2`;
    copyFileSync(join(paths.inbox(lib), `${q.id}.file.json`), join(paths.inbox(lib), `${copyId}.file.json`));
    removeQueuedLink(lib, removeOriginal ? q.id : copyId);
    expect(queuedLinks(lib).map((p) => p.id)).toEqual([removeOriginal ? copyId : q.id]);
    expect(readFileSync(join(paths.inbox(lib), q.file!), "utf8")).toBe("Captured words");
    removeQueuedLink(lib, removeOriginal ? copyId : q.id);
    expect(existsSync(join(paths.inbox(lib), q.file!))).toBe(false);
  });
}

test("a removed sync copy keeps its payload for Undo when the live copy is consumed (feeds-01)", async () => {
  const { copyFileSync } = await import("node:fs");
  const { restoreQueuedLink } = await import("../src/inbox.ts");
  const lib = await tempLibrary();
  const input = join(lib.root, "capture.md");
  writeFileSync(input, "Captured words");
  const q = queueFile(lib, input);
  copyFileSync(join(paths.inbox(lib), `${q.id}.file.json`), join(paths.inbox(lib), `${q.id} 2.file.json`));
  removeQueuedLink(lib, `${q.id} 2`, true);
  removeQueuedLink(lib, q.id);
  restoreQueuedLink(lib, `${q.id} 2`);
  expect(queuedLinks(lib)).toHaveLength(1);
  expect(readFileSync(join(paths.inbox(lib), q.file!), "utf8")).toBe("Captured words");
});

test("phone imports let a local read through and honour removal while the link waits (F1081)", async () => {
  const lib = await tempLibrary();
  const l = queueLink(lib, "https://example.org/lesson");
  const { importOnPhone } = await import("../src/ingest/index.ts");
  let busy = false, started = false;
  const turn = async <T>(f: () => Promise<T>) => {
    expect(busy).toBe(false);
    busy = true;
    try { return await f(); } finally { busy = false; }
  };
  const before = globalThis.fetch;
  const gate = Promise.withResolvers<void>();
  globalThis.fetch = Object.assign(async () => {
    started = true;
    await gate.promise;
    return new Response("<article><h1>Lesson</h1><p>" + "Practice helps people remember a new concept. ".repeat(20) + "</p></article>", { headers: { "content-type": "text/html" } });
  }, { preconnect: before.preconnect }) as typeof fetch;
  try {
    const importing = importOnPhone(lib, turn);
    for (let i = 0; !started && i < 100; ++i) await Bun.sleep(5);
    expect(started).toBe(true);
    await turn(async () => {
      expect(queuedLinks(lib)[0]?.id).toBe(l.id);
      removeQueuedLink(lib, l.id, true);
    });
    gate.resolve();
    expect(await importing).toMatchObject({ added: [], failed: [], errors: [] });
    expect(readdirSync(paths.items(lib))).toEqual([]);
  } finally {
    globalThis.fetch = before;
    gate.resolve();
  }
});

test("phone fetches the page and poster outside the write turn and commits the result once", async () => {
  const lib = await tempLibrary();
  queueLink(lib, "https://example.org/lesson");
  const { importOnPhone } = await import("../src/ingest/index.ts");
  const before = globalThis.fetch;
  let busy = false;
  const requests: { url: string; locked: boolean }[] = [];
  globalThis.fetch = Object.assign(async (input: unknown) => {
    const url = String(input);
    requests.push({ url, locked: busy });
    if (url.endsWith(".jpg")) return new Response(null, { status: 404 });
    const article = "<html><head><title>A lesson</title><meta property='og:image' content='https://example.org/poster.jpg'></head><body><article><h1>A lesson</h1><p>" +
      "Spacing helps people remember a new concept. ".repeat(22) + "</p></article></body></html>";
    return new Response(article, { headers: { "content-type": "text/html" } });
  }, { preconnect: before.preconnect }) as typeof fetch;
  try {
    const result = await importOnPhone(lib, async (f) => {
      busy = true;
      try { return await f(); } finally { busy = false; }
    });
    expect(result.added).toHaveLength(1);
    expect(requests.some((r) => r.url.endsWith("poster.jpg"))).toBe(true);
    expect(requests.filter((r) => r.locked)).toEqual([]);
    expect(queuedLinks(lib)).toEqual([]);
  } finally {
    globalThis.fetch = before;
  }
});

test("an image in a queued document never holds a phone write turn", async () => {
  const lib = await tempLibrary();
  const file = join(lib.root, "lesson.md");
  writeFileSync(file, "# A lesson\n\nUse a specific example.\n\n![Example](https://example.org/diagram.png)\n");
  queueFile(lib, file);
  const { importOnPhone } = await import("../src/ingest/index.ts");
  const before = globalThis.fetch;
  const locks: boolean[] = [];
  let busy = false;
  globalThis.fetch = Object.assign(async () => {
    locks.push(busy);
    return new Response(null, { status: 404 });
  }, { preconnect: before.preconnect }) as typeof fetch;
  try {
    const result = await importOnPhone(lib, async (f) => {
      busy = true;
      try { return await f(); } finally { busy = false; }
    });
    expect(result.added).toHaveLength(1);
    expect(locks).toEqual([false]);
  } finally { globalThis.fetch = before; }
});

test("retrying a share interrupted after its original was written imports it exactly once (F-new-share-interrupted)", async () => {
  const { importOnPhone } = await import("../src/ingest/index.ts");
  const { listItems } = await import("../src/items.ts");
  const { folderFiles } = await import("../src/sync/folder.ts");
  const lib = await tempLibrary();
  const path = join(import.meta.dir, "fixtures/intake/files/math-note.md");
  const q = queueFile(lib, path);
  // Stop the process at a real write boundary. No catch or cleanup can run.
  const child = Bun.spawnSync([process.execPath, "-e", `
    import { mock } from "bun:test";
    import * as fs from "node:fs";
    const rename = fs.renameSync;
    mock.module("node:fs", () => ({ ...fs,
      renameSync(a, b) { rename(a,b); if (b.endsWith("/source.md")) process.exit(42); }
    }));
    const { importOnPhone } = await import(${JSON.stringify(join(import.meta.dir, "../src/ingest/index.ts"))});
    await importOnPhone(${JSON.stringify(lib)}, f => f());
  `], { env: { ...process.env, ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" } });
  expect(child.exitCode).toBe(42);
  expect(readFileSync(join(paths.inbox(lib), q.file!))).toEqual(readFileSync(path));
  const visible = (await folderFiles(lib).list()).filter((p) => p.includes("source.md"));
  const next = await importOnPhone(lib, (f) => f());
  expect({ visible, errors: next.errors }).toEqual({ visible: [], errors: [] });
  expect(listItems(lib).map(i => i.meta.id)).toEqual([q.id]);
  expect(readFileSync(join(listItems(lib)[0]!.dir, "source.md"))).toEqual(readFileSync(path));
  expect(queuedLinks(lib)).toEqual([]);
  expect((await importOnPhone(lib, (f) => f())).added).toEqual([]);
});

test("a repeated share ID cannot overwrite an unrelated file or consume the new capture", async () => {
  const { importOnPhone } = await import("../src/ingest/index.ts");
  const { createItem, listItems } = await import("../src/items.ts");
  const { renameSync } = await import("node:fs");
  const lib = await tempLibrary();
  const saved = await createItem(lib, { type: "markdown", title: "Old", body: "This source must remain." });
  const path = join(lib.root, "new.md");
  writeFileSync(path, "# New\n\nA different file was shared.\n");
  const waiting = queueFile(lib, path);
  renameSync(join(paths.inbox(lib), waiting.id + ".file.json"), join(paths.inbox(lib), saved.meta.id + ".file.json"));
  const attempt = await importOnPhone(lib, async (run) => run());
  expect(attempt.errors[0]?.error).toContain("ID");
  expect(listItems(lib).map(i => i.body)).toEqual(["This source must remain."]);
  expect(readFileSync(join(paths.inbox(lib), queuedLinks(lib)[0]!.file!), "utf8")).toContain("A different file was shared.");
});

// F-new-archived-skill-import. The file and its request are one retry even when skills.yaml is still readable.
for (const shared of [true, false]) test(`an unavailable archived skill leaves a new ${shared ? "share" : "direct add"} intact for retry`, async () => {
  const { addSource, importOnPhone } = await import("../src/ingest/index.ts");
  const { archiveSkill, loadSkills } = await import("../src/skills.ts");
  const { allItems } = await import("../src/items.ts");
  const lib = await tempLibrary();
  const path = join(import.meta.dir, "fixtures/intake/files/math-note.md");
  const file = shared ? queueFile(lib, path, ["learning"]) : undefined;
  const waiting = file ? join(paths.inbox(lib), file.file!) : path;
  const original = readFileSync(path);
  await archiveSkill(lib, "learning", true);
  const blocked = join(lib.root, ".skills.yaml.icloud");
  writeFileSync(blocked, "unavailable");
  const add = () => addSource(lib, path, { skills: ["learning"] });
  const receive = () => importOnPhone(lib, f => f());
  if (file) expect(await receive()).toMatchObject({ added: [], errors: [{ id: file.id, error: expect.stringContaining("iCloud") }] });
  else await expect(add()).rejects.toThrow(/iCloud/);
  const ids = () => allItems(lib, { preview: true }).map(i => i.meta.id);
  expect({ published: ids(), waiting: queuedLinks(lib).map(l => l.id), intact: existsSync(waiting) })
    .toEqual({ published: [], waiting: file ? [file.id] : [], intact: true });
  expect(readFileSync(waiting)).toEqual(original);
  expect(loadSkills(lib).skills.find(s => s.id === "learning")!.archived).toBe(true);
  unlinkSync(blocked);
  const item = file ? (await receive()).added[0]! : await add();
  expect(item.revived).toEqual(["learning"]);
  expect(ids()).toEqual(["meta" in item ? item.meta.id : item.id]);
  if (file) expect(ids()).toEqual([file.id]);
  expect(queuedLinks(lib)).toEqual([]);
  expect(loadSkills(lib).skills.find(s => s.id === "learning")!.archived).toBeUndefined();
});

test("a repeated share under its existing archived skill still revives it and keeps the attachment on failure (F-new-archived-skill-repeat)", async () => {
  const { addSource, importOnPhone } = await import("../src/ingest/index.ts");
  const { archiveSkill, loadSkills } = await import("../src/skills.ts");
  const lib = await tempLibrary();
  const path = join(import.meta.dir, "fixtures/intake/files/math-note.md");
  const existing = await addSource(lib, path, { skills: ["learning"] });
  const file = queueFile(lib, path, ["learning"]);
  await archiveSkill(lib, "learning", true);
  const blocked = join(lib.root, ".skills.yaml.icloud");
  writeFileSync(blocked, "unavailable");
  const receive = () => importOnPhone(lib, f => f());
  expect(await receive()).toMatchObject({ added: [], errors: [{ id: file.id, error: expect.stringContaining("iCloud") }] });
  expect(queuedLinks(lib).map(q => q.id)).toEqual([file.id]);
  unlinkSync(blocked);
  expect(await receive()).toMatchObject({ added: [{ id: existing.meta.id, kept: true, revived: ["learning"] }] });
  expect(loadSkills(lib).skills.find(s => s.id === "learning")!.archived).toBeUndefined();
  expect(queuedLinks(lib)).toEqual([]);
});

test("a failed source write leaves its skill archived byte for byte", async () => {
  const { addSource } = await import("../src/ingest/index.ts");
  const { archiveSkill } = await import("../src/skills.ts");
  const lib = await tempLibrary();
  await archiveSkill(lib, "learning", true);
  const archived = readFileSync(paths.skills(lib));
  // A file where the year's source folder should go blocks a new source.
  const blocker = join(paths.items(lib), String(new Date().getUTCFullYear()));
  writeFileSync(blocker, "occupied");
  const path = join(import.meta.dir, "fixtures/intake/files/math-note.md");
  await expect(addSource(lib, path, { skills: ["learning"] })).rejects.toThrow();
  expect(readFileSync(paths.skills(lib))).toEqual(archived);
  expect(readFileSync(blocker, "utf8")).toBe("occupied");
});
