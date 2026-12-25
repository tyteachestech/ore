import { beforeAll, expect, test } from "bun:test";
import { Database, ready, restoreIndex, snapshotIndex } from "../src/phone/sqlite";

beforeAll(() => ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", import.meta.dir)));

// A fresh process gives each launch an empty file map and isolates the SQLite adapter.
function launch(script: string, input?: string) {
  const result = Bun.spawnSync([process.execPath, "-e", script], {
    cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe",
    stdin: input === undefined ? "ignore" : Buffer.from(input),
  });
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  return result.stdout.toString().trim();
}

function inspect(version: string, text: string) {
  return launch(`
    import { fileStamp } from "../../packages/core/src/fsutil.ts";
    import { mountDisk, statSync } from "./src/phone/fs.ts";
    const path = "cards/01M9Z10SE0CYPN7FDF327YRJQP.md";
    const invoke = async (cmd) => {
      if (cmd === "library_scan") return { files: [[path, 123, ${JSON.stringify(version)}]] };
      if (cmd === "library_read") return [${JSON.stringify(text)}];
      throw new Error(cmd);
    };
    await mountDisk("/lib", "/same-library", invoke, { local: true, syncing: false });
    console.log(fileStamp(statSync("/lib/" + path)));
  `);
}

// F1766
test("a phone index recognises the same file on reopen but notices an equal-size replacement with the same date", () => {
  const first = inspect("123:3:4:5:101", "old");
  expect(inspect("123:3:4:5:101", "old")).toBe(first);
  expect(inspect("123:3:4:5:102", "new")).not.toBe(first);
});

function index(path: string) {
  const db = new Database(path);
  db.exec("create table files (stamp text); create virtual table fts using fts5(body)");
  db.run("insert into files values (?)", ["previous"]);
  return db;
}

test("the phone reuses its own index across launches, discarding another folder, a torn save and a late read", async () => {
  const owner = "app:Library";
  const first = index("first");
  const image = await snapshotIndex("first", owner);
  expect(image).toBeDefined();
  first.run("update files set stamp = 'newer'");
  const file = (db: Database) => db.query("select stamp from files").get()?.stamp;
  expect(await restoreIndex("next", "app:Other", image)).toBe(false);
  expect(await restoreIndex("next", owner, null)).toBe(false);
  const damaged = image!.bytes.slice();
  damaged[damaged.length - 1] = damaged.at(-1)! ^ 1;
  expect(await restoreIndex("next", owner, { ...image, bytes: damaged })).toBe(false);
  expect(await restoreIndex("next", owner, image)).toBe(true);
  expect(file(new Database("next"))).toBe("previous");
  expect(await restoreIndex("first", owner, image)).toBe(false);
  expect(file(first)).toBe("newer");

  // A verification finishing even one turn after the first open must not replace it.
  const late = restoreIndex("late", owner, image);
  new Database("late").exec("create table files (stamp text); insert into files values ('newest')");
  expect(await late).toBe(false);
  expect(file(new Database("late"))).toBe("newest");
});

test("a large index or one containing searchable article bodies stays in memory", async () => {
  const path = "after-search";
  const db = index(path);
  db.run("insert into fts values (?)", ["Private article text"]);
  expect(!!await snapshotIndex(path, "app:Library")).toBe(false);
  const big = index("large");
  big.exec("insert into files values (zeroblob(16777216))");
  expect(!!await snapshotIndex("large", "app:Library")).toBe(false);
});

// F1777
test("Today reconciles a review written after the phone saved its index, even across a container move", () => {
  const result = launch(`
    import { mock } from "bun:test";
    import { Database, ready, restoreIndex, snapshotIndex } from "./src/phone/sqlite";
    await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", process.cwd()));
    import * as sqlite from "bun:sqlite";
    mock.module("bun:sqlite", () => ({ ...sqlite, Database }));
    if ((await import("bun:sqlite")).Database !== Database) throw Error("SQLite did not switch");
    process.env.ORE_SEARCH_LATER = "1";
    const { tempLibrary } = await import("../../packages/core/test/helpers.ts");
    const { writeNewCard } = await import("../../packages/core/src/cards.ts");
    const { today } = await import("../../packages/core/src/today.ts");
    const { recordReview } = await import("../../packages/core/src/study.ts");
    const { paths } = await import("../../packages/core/src/library.ts");
    const { renameSync } = await import("node:fs");
    const lib = await tempLibrary();
    const next = { root: lib.root + "-reopen" };
    const card = writeNewCard(lib, { kind: "card", item: "A", skills: [], topics: [], content_type: "fact", question: "What?", answer: "Example", rubric: [] });
    const when = new Date(new Date(Date.now() + 864e5).setHours(12, 0, 0, 0));
    const before = today(lib, when).due;
    const owner = "app:Library";
    const copy = await snapshotIndex(paths.index(lib), owner);
    await recordReview(lib, card.meta.id, { rating: 4, confidence: 3, now: when, elapsed_ms: 60000 });
    renameSync(lib.root, next.root);
    const restored = await restoreIndex(paths.index(next), owner, copy);
    const after = today(next, when);
    console.log(JSON.stringify({ before, restored, after: after.due, elapsed: after.active_ms }));
  `);
  expect(JSON.parse(result)).toEqual({ before: 1, restored: true, after: 0, elapsed: 60000 });
});

function phoneLibrary(script: string, input?: string) {
  return launch(String.raw`
      import { mock } from "bun:test";
      import * as native from "node:fs";
      import * as sqlite from "bun:sqlite";
      import * as fs from "./src/phone/fs.ts";
      import { Database, ready } from "./src/phone/sqlite";
      await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm", process.cwd()));
      mock.module("bun:sqlite", () => ({ ...sqlite, Database }));
      mock.module("node:fs", () => ({ ...native, ...fs }));
      process.env.ORE_SEARCH_LATER = "1";
      const { today } = await import("../../packages/core/src/today.ts");
      const { dueQueue } = await import("../../packages/core/src/study.ts");
      const { sourceCatalog } = await import("../../packages/core/src/catalog.ts");
      const { getNotes } = await import("../../packages/core/src/notes.ts");
      const lib = { root: "/lib" };
      const id = "01M9X000000000000000000000", good = "01M9X000000000000000000001";
      const folder = "items/2026/saved-" + id, note = "skills/ai/notes.md";
      const doc = (id, title) => "---\nid: " + id + "\ntype: markdown\ntitle: " + title + "\ncaptured_at: '2026'\ntext_sha256: hash\nstatus: inbox\n---\nText";
      const files = {
        "skills.yaml": "skills: [{id: ai, name: AI, priority: P1}]",
        ["items/2025/ready-" + good + "/doc.md"]: doc(good, "Ready"),
        ["cards/" + good + ".md"]: "---\nid: " + good + "\nkind: card\nitem: " + good + "\ncontent_type: fact\nstate: live\ncreated: '2025-01-01'\n---\nWhat?\n---\nExample",
      };
      const localQuestion = () => {
        const dir = "items/2025/ready-" + good + "/";
        const question = { id: "01M9X000000000000000000002", item: good, rev: 1, ts: "2026-06-01",
          intent: "question", exact: "Text", prefix: "", suffix: "", start: 0, end: 4, status: "open" };
        files[dir + "annotations.mac.jsonl"] = JSON.stringify(question) + "\n";
        return { dir, question };
      };
      let blocked = [], waiting = [];
      const shell = async (cmd, args) => {
        if (cmd === "library_scan") return { files: Object.keys(files)
          .filter(p => !blocked.some(b => p === b || p.startsWith(b + "/")))
          .map(p => [p,1,"1"]), blocked: [...blocked, ...waiting] };
        if (cmd === "library_read") return args.paths.map(p => files[p]);
        if (cmd === "library_apply") return args.ops.map(([p, text]) => {
          if (text == null) delete files[p]; else files[p] = text;
          return [p, 1, "1"];
        });
        throw Error(cmd);
      };
      ${script}
  `, input);
}

// F2068
for (const document of [true, false]) test(`a phone waits for the renamed article’s missing history (${document ? "document here" : "both downloading"})`, () => {
  const result = phoneLibrary(String.raw`
    const { findItem, itemsForChange } = await import("../../packages/core/src/items.ts");
    const dir = "items/2025/ready-" + good + "/", original = "items/2025/My book/";
    files[dir + "doc.md"] = files[dir + "doc.md"].replace("'2026'", "'2025-02-01'");
    waiting = [original + "annotations.iphone.jsonl"];
    if (${document}) files[original + "doc.md"] = files[dir + "doc.md"];
    else waiting.push(original + "doc.md");
    await fs.mountDisk(lib.root, "/folder", shell);
    const lookup = f => { try { return f().dir; } catch (e) { return e.code ?? e.message; } };
    console.log(JSON.stringify({
      read: lookup(() => findItem(lib, good, { readOnly: true })),
      write: lookup(() => findItem(lib, good)),
      filing: lookup(() => itemsForChange(lib, new Set([good]))[0]),
      available: sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir),
    }));
  `);
  expect(JSON.parse(result)).toEqual({ read: "EBUSY", write: "EBUSY", filing: "EBUSY", available: [] });
});

// F2079
for (const log of [false, true]) test(`a phone keeps the original question unless a copied device log is missing (${log ? "note and log" : "note only"})`, () => {
  const result = phoneLibrary(String.raw`
    const { dir } = localQuestion();
    const copy = dir.slice(0, -1) + " copy/";
    for (const name of ["doc.md", "annotations.mac.jsonl"]) files[copy + name] = files[dir + name];
    waiting = [copy + "notes.md"];
    if (${log}) waiting.push(copy + "annotations.other.jsonl");
    await fs.mountDisk(lib.root, "/folder", shell);
    console.log(sourceCatalog(lib).filter(row => !row.unavailable).flatMap(row => row.questions).length);
  `);
  expect(Number(result)).toBe(log ? 0 : 1);
});

// F2067
for (const other of [true, false]) test(`a passage edit waits only for a device log that can belong to its source (${other ? "different source" : "same source"})`, () => {
  const result = phoneLibrary(String.raw`
    process.env.ORE_LIBRARY = lib.root;
    process.env.ORE_DEVICE = "iphone";
    const { itemCommands } = await import("../../packages/cli/src/cmd-items.ts");
    const { findAnnotation } = await import("../../packages/core/src/annotations.ts");
    const { dir, question } = localQuestion();
    files[folder + "/doc.md"] = doc(${other} ? id : good, "Saved");
    waiting = [folder + "/annotations.iphone.jsonl"];
    await fs.mountDisk(lib.root, "/folder", shell);
    const edit = itemCommands.highlight.run([good], { exact: "Text", intent: "question", note: "Why?" });
    const revision = await edit.then(r => r.data.rev, e => e.code);
    await fs.flush();
    let found;
    try { found = findAnnotation(lib, question.id).annotation.rev; } catch (e) { found = e.code; }
    console.log(JSON.stringify({ revision, found, saved: !!files[dir + "annotations.iphone.jsonl"] }));
  `);
  const revision = other ? 2 : "EBUSY";
  expect(JSON.parse(result)).toEqual({ revision, found: revision, saved: other });
});

// F2078
for (const pending of ["aaa", "zzz"]) for (const edit of ["annotate", "highlight"])
test(`a busy log cannot hide a newer question in another device’s file (${pending}, ${edit})`, () => {
  const result = phoneLibrary(String.raw`
    process.env.ORE_LIBRARY = lib.root;
    process.env.ORE_DEVICE = "iphone";
    const { itemCommands } = await import("../../packages/cli/src/cmd-items.ts");
    const { question } = localQuestion();
    files[folder + "/doc.md"] = doc(id, "Saved");
    files[folder + "/annotations.mac.jsonl"] = JSON.stringify({ ...question, rev: 2, note: "Newer" }) + "\n";
    waiting = [folder + "/annotations.${pending}.jsonl"];
    await fs.mountDisk(lib.root, "/folder", shell);
    const before = JSON.stringify(files);
    const edit = ${edit === "annotate"}
      ? itemCommands.annotate.run([question.id], { note: "Why?" })
      : itemCommands.highlight.run([good], { exact: "Text", intent: "question", note: "Why?" });
    const message = await edit.then(r => r.data.rev, e => e.message);
    await fs.flush();
    console.log(JSON.stringify({ message, unchanged: before === JSON.stringify(files) }));
  `);
  const { message, unchanged } = JSON.parse(result);
  expect(unchanged).toBe(true);
  expect(message).toMatch(/copy.*Finder/);
});

test("a ready article and its highlights can open and retry beside a slow file in the same read (F1917)", () => {
  const result = phoneLibrary(String.raw`
    const { findItem } = await import("../../packages/core/src/items.ts");
    const dir = "items/2025/ready-" + good + "/";
    const savedNote = dir + "notes.md", log = dir + "annotations.mac.jsonl";
    files[savedNote] = "Original note";
    files[log] = "Original highlight";
    const slow = folder + "/doc.md";
    files[slow] = doc(id, "Slow");
    const reading = Promise.withResolvers(), release = Promise.withResolvers();
    let attempts = 0;
    const mount = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
      if (cmd !== "library_read") return shell(cmd, args);
      if (args.paths.includes(slow)) {
        const old = await shell(cmd, args);
        reading.resolve();
        await release.promise;
        return old;
      }
      if (!args.paths.every(p => p.startsWith(dir))) throw Error("Asked for unrelated files");
      if (++attempts === 1) return args.paths.map(() => null);
      return shell(cmd, args);
    });
    await reading.promise;
    files[dir + "doc.md"] = doc(good, "New title");
    files[savedNote] = "New note";
    files[log] = "New highlight";
    const read = () => [findItem(lib, good).meta.title, getNotes(lib, good).text, fs.readFileSync(lib.root + "/" + log, "utf8")];
    const states = [];
    const article = (async () => {
      states.push(await fs.openingSource(good).catch(e => e.code));
      const retry = await Promise.all([fs.openingSource(good), fs.openingSource(good)]);
      if (retry.every(Boolean)) states.push(read());
    })();
    // Every unheld native response is synchronous. Check before we release the slow one.
    await new Promise(resolve => setImmediate(resolve));
    const before = states.slice();
    release.resolve();
    await Promise.all([mount, article]);
    console.log(JSON.stringify({ before, after: read(), attempts, due: today(lib).due }));
  `);
  const expected = ["New title", "New note", "New highlight"];
  expect(JSON.parse(result)).toEqual({ before: ["EBUSY", expected], after: expected, attempts: 2, due: 1 });
});

test("a Feed preview waits for every device’s marks even while another file holds the launch", () => {
  const result = phoneLibrary(String.raw`
    const log = "feeds/read.mac.jsonl";
    files[log] = "Read last night";
    files["feeds.yaml"] = "feeds: []";
    const states = [];
    for (blocked of [[log], ["feeds"], ["feeds.yaml"], []]) {
      const reading = Promise.withResolvers(), release = Promise.withResolvers();
      const mount = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
        if (cmd === "library_read" && args.paths.includes("skills.yaml")) {
          reading.resolve();
          await release.promise;
        }
        return shell(cmd, args);
      });
      await reading.promise;
      const preview = fs.openingFeed().then(ok => ok && fs.readFileSync(lib.root + "/" + log, "utf8"));
      await new Promise(resolve => setImmediate(resolve));
      release.resolve();
      await mount;
      states.push(await preview);
    }
    console.log(JSON.stringify(states));
  `);
  expect(JSON.parse(result)).toEqual([false, false, false, "Read last night"]);
});

// F1941, F1954, F1960
for (const stalled of [1, 2, 6]) test(`Feed checks only changed URLs and keeps opening beside a stalled document (${stalled} reads held)`, () => {
  const result = phoneLibrary(String.raw`
    const { previewFeed } = await import("./src/phone/feed-preview.ts");
    const feed = "https://example.org/rss", url = name => "https://example.org/" + name;
    const article = (id, slug) => doc(id, slug).replace("status: inbox", "status: inbox\nurl: " + url(slug) + "\narchived_at: '2026'");
    const slow = folder + "/doc.md", changed = "items/2026/changed/doc.md", added = "items/2026/added/doc.md";
    const heldPaths = [slow];
    files[slow] = article(id, "slow");
    for (let i = 1; i < ${stalled}; ++i) {
      const path = "items/2026/held-" + i + "/doc.md";
      heldPaths.push(path);
      files[path] = article(id.slice(0, -1) + (3 + i), "hold-" + i);
    }
    files[changed] = article(id.slice(0, -1) + "2", "then");
    files["feeds.yaml"] = JSON.stringify({ feeds: [{ url: feed, title: "News", followed_at: "2025" }] });
    await fs.mountDisk(lib.root, "/folder", shell);
    // The phone keeps downloaded posts on this device, outside the native folder being read.
    fs.writeFileSync(lib.root + "/.index/feeds.json", JSON.stringify({ feeds: { [feed]: { checked_at: "2026",
      posts: ["slow", "then", "here", "more", "open"].map(title => ({ feed, url: url(title), title })) } } }));
    sourceCatalog(lib);
    files[changed] = article(id.slice(0, -1) + "2", "here");
    files[added] = article(id.slice(0, -1) + "3", "more");
    const held = Promise.withResolvers(), invoked = [], started = Promise.withResolvers();
    let scans = 0;
    const mount = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
      if (cmd === "library_scan") {
        scans++;
        const scan = await shell(cmd, args);
        for (const entry of scan.files) if (entry[0] === changed || heldPaths.includes(entry[0])) entry[2] = "2";
        return scan;
      }
      if (cmd === "library_read" && args.paths.includes(slow)) {
        started.resolve();
        await held.promise;
      }
      if (cmd === "library_bytes") {
        invoked.push(args.path);
        if (heldPaths.includes(args.path)) {
          await held.promise;
          throw new Error("File still unavailable after the preview");
        }
        return Buffer.from(files[args.path]).toString("base64");
      }
      if (cmd === "library_apply") throw new Error("Preview wrote to the library");
      return shell(cmd, args);
    });
    await started.promise;
    const marks = await fs.openingFeed();
    // A preview that waits the full 500 ms opening budget has already missed it.
    const limit = setTimeout(() => held.resolve(), 500);
    const posts = async () => marks && (await previewFeed(lib))?.posts.map(p => p.title);
    const views = await Promise.all([posts(), posts()]);
    views.push(await posts());
    clearTimeout(limit);
    const opening = fs.mountingDisk();
    held.resolve();
    await mount;
    console.log(JSON.stringify({ scans, opening, views, onlyChanges:
      JSON.stringify(invoked.sort()) === JSON.stringify([added, changed, ...heldPaths].sort()) }));
  `);
  expect(JSON.parse(result)).toEqual({ scans: 1, opening: true, views: Array(3).fill(["then", "open"]), onlyChanges: true });
});

// F1961
test("Feed uses a finished launch batch beyond a stalled batch without rereading or exposing partial articles", () => {
  const result = phoneLibrary(String.raw`
    const stalled = Promise.withResolvers(), arrived = Promise.withResolvers();
    const held = [];
    for (let n = 0; n < 400; n++) files["items/2026/held-" + n + "/doc.md"] = "still downloading";
    const available = folder + "/doc.md";
    files[available] = doc(id, "Ready in the second batch");
    const mount = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
      if (cmd === "library_read") {
        if (args.paths.includes("skills.yaml")) await stalled.promise;
        else arrived.resolve();
      }
      if (cmd === "library_bytes") {
        held.push(args.path);
        await stalled.promise;
        throw Error("Unavailable");
      }
      return shell(cmd, args);
    });
    await arrived.promise;
    await new Promise(resolve => setImmediate(resolve));
    const visible = [];
    const stamps = new Map();
    const show = () => fs.openingDocuments(stamps, (path, text) => { if (path === available && text === files[path]) visible.push(path); });
    await Promise.all([show(), show()]);
    await show();
    let guarded = false;
    try { fs.readFileSync(lib.root + "/" + available, "utf8"); } catch (e) { guarded = e.code === "EBUSY"; }
    stalled.resolve();
    await mount;
    console.log(JSON.stringify({ previews: visible.length, guarded, reread: held.includes(available), requests: held.length }));
  `);
  const resultOfLaunch = JSON.parse(result);
  expect(resultOfLaunch).toMatchObject({ previews: 3, guarded: true, reread: false });
  expect(resultOfLaunch.requests).toBeLessThanOrEqual(20);
});

test("a phone launch retry drops the previous listing’s deleted sources and exercises (F1915)", () => {
  const result = phoneLibrary(String.raw`
    // One library spanning multiple native reads. Opening the first article
    // succeeds before an interruption while loading the last one.
    for (let n = 100; n <= 500; n++) {
      const key = id.slice(0, -3) + n;
      files["items/2026/article-" + key + "/doc.md"] = doc(key, "Reading " + n);
    }
    const stop = Promise.withResolvers();
    const late = "article-" + id.slice(0, -3) + "500/doc.md";
    const first = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
      if (cmd === "library_read" && args.paths.some(p => p.endsWith(late))) return stop.promise;
      return shell(cmd, args);
    }).then(() => "completed", e => e.message);
    const opened = await fs.openingSource(good);
    stop.reject(new Error("interrupted"));
    const error = await first;
    for (const path in files) if (path !== "skills.yaml") delete files[path];
    await fs.mountDisk(lib.root, "/folder", shell);
    console.log(JSON.stringify({ opened, error, due: today(lib).due, queue: dueQueue(lib).length, sources: sourceCatalog(lib).length }));
  `);
  expect(JSON.parse(result)).toEqual({ opened: true, error: "interrupted", due: 0, queue: 0, sources: 0 });
});

// F1916
for (const delayed of ["library_scan", "library_read"]) test(`a superseded phone ${delayed} cannot bring back deleted sources or exercises`, () => {
  const result = phoneLibrary(String.raw`
    const held = Promise.withResolvers(), release = Promise.withResolvers();
    const old = fs.mountDisk(lib.root, "/folder", async (cmd, args) => {
      const answer = await shell(cmd, args);
      if (cmd === "${delayed}") {
        held.resolve();
        await release.promise;
      }
      return answer;
    });
    await held.promise;
    for (const path in files) if (path !== "skills.yaml") delete files[path];
    await fs.mountDisk(lib.root, "/folder", shell);
    release.resolve();
    await old;
    console.log(JSON.stringify({ due: today(lib).due, queue: dueQueue(lib).length, sources: sourceCatalog(lib).length }));
  `);
  expect(JSON.parse(result)).toEqual({ due: 0, queue: 0, sources: 0 });
});

// F2082
for (const warm of [true, false]) test(`an open phone search follows Today’s new source and skill titles (${warm ? "already searched" : "first search"})`, () => {
  const result = phoneLibrary(String.raw`
    const { openIndex } = await import("../../packages/core/src/db.ts");
    const { dir } = localQuestion();
    files[dir + "notes.md"] = files[note] = "Obsidian";
    await fs.mountDisk(lib.root, "/folder", shell);
    const first = openIndex(lib), second = openIndex(lib);
    if (${warm}) first.search("Obsidian");
    fs.writeFileSync(lib.root + "/" + dir + "doc.md", doc(good, "Atlas"));
    fs.writeFileSync(lib.root + "/skills.yaml", files["skills.yaml"].replace("AI", "Geography"));
    today(lib);
    const found = first.search("Obsidian").map(row => row.title).sort();
    const marks = second.search("Text").filter(row => row.kind === "annotation").map(row => row.title);
    console.log(JSON.stringify({ found, marks }));
  `);
  expect(JSON.parse(result)).toEqual({ found: ["My notes: Atlas", "Notes: Geography"], marks: ["question: Atlas"] });
});

// F-new-index-phone-deferred. Stats has already scanned these files. A
// restored index can know about a highlight before even its folder is here.
for (const restored of [false, true]) test(`a first phone search recovers unchanged files after a blocked ${restored ? "year on reopen" : "folder"}`, () => {
  const setup = `
    const { openIndex, withIndex } = await import("../../packages/core/src/db.ts");
    const { paths } = await import("../../packages/core/src/library.ts");
    const { dir } = localQuestion();
    files[dir + "notes.md"] = "Text from my source";
  `;
  const snapshot = restored ? phoneLibrary(setup + `
    const { snapshotIndex } = await import("./src/phone/sqlite");
    await fs.mountDisk(lib.root, "/folder", shell);
    openIndex(lib).close();
    const copy = await snapshotIndex(paths.index(lib), "same");
    console.log(JSON.stringify({ ...copy, bytes: Buffer.from(copy.bytes).toString("base64") }));
  `) : undefined;
  const result = phoneLibrary(setup + `
    if (${restored}) {
      const { restoreIndex } = await import("./src/phone/sqlite");
      const copy = JSON.parse(await Bun.stdin.text());
      copy.bytes = Buffer.from(copy.bytes, "base64");
      if (!await restoreIndex(paths.index(lib), "same", copy)) throw new Error("Index restore failed");
      blocked = ["items/2025"];
      await fs.mountDisk(lib.root, "/folder", shell);
    } else {
      await fs.mountDisk(lib.root, "/folder", shell);
      openIndex(lib).close();
      blocked = [dir.slice(0, -1)];
      await fs.rescan();
    }
    const hits = () => withIndex(lib, undefined, i => i.search("Text").map(h => h.kind).sort());
    hits();
    blocked = [];
    await fs.rescan();
    console.log(JSON.stringify([hits(), hits()]));
  `, snapshot);
  const all = ["annotation", "item", "notes"];
  expect(JSON.parse(result)).toEqual([all, all]);
});

// A topics download can delay an edit, never a local review (F1912).
for (const scope of ["document", "source", "year", "skill note", "drawings", "topics", "reviews"]) {
  // F1778
  test(`Today on a cold iPhone can start another source’s review unless history is blocked (${scope})`, () => {
    const result = phoneLibrary(String.raw`
      const scope = "${scope}";
      const path = { document: folder + "/doc.md", source: folder, year: "items/2026", "skill note": note, drawings: "skills/ai/diagrams", topics: "topics", reviews: "reviews" }[scope];
      blocked = [path];
      if (scope !== "skill note") files[note] = "Remember this";
      await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
      const read = () => {
        const unavailable = [];
        const sources = sourceCatalog(lib, unavailable).map(r => r.meta.title).sort();
        const due = today(lib).due;
        return { sources, incomplete: unavailable.length > 0, due, queue: dueQueue(lib).map(e => e.question) };
      };
      const check = f => { try { return f(); } catch (e) { if (e.code !== "EBUSY") throw e; return "unavailable"; } };
      const before = scope === "reviews" ? check(read) : read();
      const words = () => getNotes(lib, { skill: "ai" }).text;
      const first = check(words);
      blocked = [];
      files[folder + "/doc.md"] = doc(id, "Saved");
      files[note] = "Remember this";
      await fs.rescan();
      console.log(JSON.stringify({ before, first, after: read(), recovered: words() }));
    `);
    const ready = { sources: ["Ready"], due: 1, queue: ["What?"] };
    expect(JSON.parse(result)).toEqual({
      before: scope === "reviews" ? "unavailable" : { ...ready, incomplete: ["document", "source", "year"].includes(scope) },
      first: scope === "skill note" ? "unavailable" : "Remember this",
      after: { ...ready, sources: ["Ready", "Saved"], incomplete: false },
      recovered: "Remember this",
    });
  });
}

for (const scope of ["year", "source", "document"]) {
  test(`a blocked ${scope} keeps the archived post out of Feed and its exercise at Focus (F1793)`, () => {
    const result = phoneLibrary(String.raw`
      const { feedView } = await import("../../packages/core/src/feeds.ts");
      const { withIndex } = await import("../../packages/core/src/db.ts");
      const feed = "https://example.org/rss", url = "https://example.org/one";
      const path = folder + "/doc.md", card = "cards/" + good + ".md";
      files["feeds.yaml"] = JSON.stringify({ feeds: [{ url: feed, title: "News", followed_at: "2025" }] });
      files[".index/feeds.json"] = JSON.stringify({ feeds: { [feed]: { checked_at: "2026", posts: [{ feed, url, title: "Saved" }] } } });
      files[path] = doc(id, "Saved").replace("status: inbox", "status: inbox\nurl: " + url + "\narchived_at: '2026'\npriority: P1");
      files["skills.yaml"] = files["skills.yaml"].replace("P1", "P3");
      files[card] = files[card].replace("item: " + good, "item: " + id + "\nskills: [ai]");
      await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
      const read = () => ({
        sources: sourceCatalog(lib).map(r => [r.meta.title, !!r.unavailable]).sort(),
        posts: feedView(lib).posts.length,
        priority: dueQueue(lib)[0]?.priority,
        retention: withIndex(lib, undefined, i => i.cards()[0]?.retention)
      });
      const before = read();
      blocked = [{ year: "items/2026", source: folder, document: path }["${scope}"]];
      await fs.rescan();
      const during = read();
      blocked = [];
      await fs.rescan();
      const recovered = read();
      delete files[path];
      await fs.rescan();
      console.log(JSON.stringify({ before, during, recovered, removed: read() }));
    `);
    const ready = { sources: [["Ready", false], ["Saved", false]], posts: 0, priority: "P1", retention: 0.92 };
    expect(JSON.parse(result)).toEqual({
      before: ready, during: { ...ready, sources: [["Ready", false], ["Saved", true]] }, recovered: ready,
      removed: { sources: [["Ready", false]], posts: 1, priority: "P3", retention: 0.8 },
    });
  });
}

for (const scope of ["file", "folder"]) for (const warm of [true, false]) {
  test(`an unreadable exercise cannot declare Today caught up (${scope}, ${warm ? "warm" : "cold"}, F1794)`, () => {
    const result = phoneLibrary(String.raw`
      const { isCaughtUp } = await import("../../packages/core/src/study.ts");
      const card = "cards/" + good + ".md";
      const check = f => { try { return f(); } catch (e) { if (e.code !== "EBUSY") throw e; return "incomplete"; } };
      const read = () => [check(() => today(lib).due), check(() => isCaughtUp(lib, new Date())), check(() => dueQueue(lib).length)];
      const path = "${scope}" === "folder" ? "cards" : card;
      if (!${warm}) blocked = [path];
      await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
      if (${warm}) {
        const before = read();
        if (before[0] !== 1 || before[1] !== false) throw Error("expected one due exercise");
        blocked = [path];
        await fs.rescan();
      }
      const during = read();
      blocked = [];
      await fs.rescan();
      const after = read();
      delete files[card];
      await fs.rescan();
      console.log(JSON.stringify({ during, after, removed: read() }));
    `);
    expect(JSON.parse(result)).toEqual({
      during: ["incomplete", "incomplete", "incomplete"], after: [1, false, 1], removed: [0, true, 0],
    });
  });
}

for (const independent of [true, false]) {
  test(`an exercise unavailable during an import keeps its own filing through Undo and Redo (${independent}, F1797)`, () => {
    const result = phoneLibrary(String.raw`
      const { fileItemSkills, itemCardSkills } = await import("../../packages/core/src/skills.ts");
      const { findItem } = await import("../../packages/core/src/items.ts");
      const path = "cards/" + good + ".md";
      if (${independent}) files[path] = files[path].replace("state: live", "state: live\nskills: [ai]");
      blocked = [path];
      await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
      const added = await fileItemSkills(lib, good, { filed: ["ai"], restore: true, keepPreview: true });
      blocked = [];
      await fs.rescan();
      const read = () => [findItem(lib, good).meta.skills, itemCardSkills(lib, good)[good]];
      const before = read();
      const undo = await fileItemSkills(lib, good, { filed: added.filed, preserved: added.preserved, undo: true });
      const undone = read();
      await fileItemSkills(lib, good, { filed: undo.filed, preserved: undo.preserved, undo: false });
      console.log(JSON.stringify({ before, undone, redone: read() }));
      await fs.flush();
    `);
    const mine = independent ? ["ai"] : [];
    expect(JSON.parse(result)).toEqual({ before: [["ai"], mine], undone: [[], mine], redone: [["ai"], mine] });
  });
}

for (const undo of [true, false]) for (const renamed of [false, true]) test(`a blocked exercise changed by an import waits for a complete ${undo ? "Undo" : "Redo"} (${renamed ? "F1894" : "F1798"})`, () => {
  const result = phoneLibrary(String.raw`
    const { fileItemSkills, itemCardSkills } = await import("../../packages/core/src/skills.ts");
    const { findItem } = await import("../../packages/core/src/items.ts");
    const original = "cards/" + good + ".md", path = ${renamed} ? "cards/Recall.md" : original;
    if (path !== original) {
      files[path] = files[original];
      delete files[original];
    }
    await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
    const added = await fileItemSkills(lib, good, { filed: ["ai"], restore: true, keepPreview: true });
    const replay = (step, undo) => fileItemSkills(lib, good, { filed: step.filed, preserved: step.preserved, undo });
    const step = ${undo} ? added : await replay(added, true);
    blocked = [path];
    await fs.rescan();
    const refused = await replay(step, ${undo}).then(() => false, e => e.code === "EBUSY");
    blocked = [];
    await fs.rescan();
    const read = () => [findItem(lib, good).meta.skills, itemCardSkills(lib, good)[good]];
    const during = read();
    await replay(step, ${undo});
    console.log(JSON.stringify({ refused, during, after: read() }));
    await fs.flush();
  `);
  const filed = [["ai"], ["ai"]], empty = [[], []];
  expect(JSON.parse(result)).toEqual({ refused: true, during: undo ? filed : empty, after: undo ? empty : filed });
});

// F1955
for (const scope of ["document", "year", "year with same name"]) test(`a phone import waits for the original document even when a second folder ends in its ID (${scope})`, () => {
  const result = phoneLibrary(String.raw`
    const { fileItemSkills } = await import("../../packages/core/src/skills.ts");
    const original = "items/2025/ready-" + good + "/doc.md";
    const copy = ${scope === "document"} ? "items/2025/zzz-" + good + "/doc.md" :
      "items/2026/ready-" + good + ${JSON.stringify(scope === "year" ? " copy" : "")} + "/doc.md";
    files[original] = files[original].replace("status: inbox", "status: inbox\nskills: [ai]");
    files[copy] = files[original];
    const before = files[copy];
    blocked = [${scope !== "document"} ? "items/2025" : original];
    await fs.mountDisk(lib.root, "/folder", shell);
    const undo = () => fileItemSkills(lib, good, { filed: ["ai"], preserved: {}, undo: true });
    const refused = await undo().then(() => false, e => e.code === "EBUSY");
    blocked = [];
    await fs.rescan();
    await undo();
    await fs.flush();
    console.log(JSON.stringify({ refused, copyUntouched: files[copy] === before, changed: files[original] !== before }));
  `);
  expect(JSON.parse(result)).toEqual({ refused: true, copyUntouched: true, changed: true });
});

test("Undo Delete on a cold phone waits for the whole topics folder (F1895)", () => {
  const result = phoneLibrary(String.raw`
    const { restoreSkill, loadSkills } = await import("../../packages/core/src/skills.ts");
    const { readTopic } = await import("../../packages/core/src/topics.ts");
    const skill = { id: "learning", name: "Learning", priority: "P3" };
    const undo = () => restoreSkill(lib, { skill, at: 1, items: [], cards: [], topics: [{ id: "spacing", at: 0 }] });
    files["topics/spacing.md"] = "---\nid: topic-id\nname: Spacing\nstatus: active\nskills: []\n---\nText";
    blocked = ["topics"];
    await fs.mountDisk(lib.root, "/folder", shell);
    const refused = await undo().then(() => false, e => e.code === "EBUSY");
    const during = loadSkills(lib).skills.map(s => s.id);
    blocked = [];
    await fs.rescan();
    if (refused) await undo();
    console.log(JSON.stringify({ refused, during, after: readTopic(lib, "spacing").meta.skills }));
    await fs.flush();
  `);
  expect(JSON.parse(result)).toEqual({ refused: true, during: ["ai"], after: ["learning"] });
});

test("iPhone search reflects a batch of edited notes once and preserves the other hits", () => {
  const result = phoneLibrary(`
    const { withIndex } = await import("../../packages/core/src/db.ts");
    const notes = [];
    for (let i = 10; i < 25; i++) {
      const ref = id.slice(0, -2) + i;
      const dir = "items/2026/lesson-" + ref;
      files[dir + "/doc.md"] = doc(ref, "Practice " + i);
      notes.push(dir + "/notes.md");
      files[notes.at(-1)] = "Earlier";
    }
    await fs.mountDisk(lib.root, "/folder", shell, { local: true, syncing: false });
    const counts = () => withIndex(lib, undefined, index =>
      ["Earlier", "Revised", "Practice"].map(word => index.search(word, 40).length));
    const before = counts();
    for (const file of notes.slice(2)) fs.writeFileSync(lib.root + "/" + file, "Revised");
    const after = counts();
    await fs.saveToDisk();
    console.log(JSON.stringify({ before, after, again: counts() }));
  `);
  expect(JSON.parse(result)).toEqual({ before: [15, 0, 30], after: [2, 13, 30], again: [2, 13, 30] });
});
