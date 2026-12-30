import { expect, test } from "bun:test";
import { probeInterpreter } from "../../../packages/core/test/helpers/read-probe";

// A fresh page and the real disk queue. No Keychain, session, push token or network.
async function phone(scenario: string) {
  const script = `
    import { mock } from "bun:test";
    const store = new Map([["ore.sync-state", "keep me"]]);
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
    const calls = [];
    let accepts = true, full = false, onKey;
    const { recoveryCode, keysFrom, fileId, seal } = await import("../../packages/core/src/sync/crypto.ts");
    const raw = new Uint8Array(32);
    let remote, applying, code = recoveryCode(raw);
    const invoke = async (cmd, args, opts) => {
      if (cmd === "sync_key") return code;
      if (cmd === "sync_call") {
        const body = await remote(decodeURIComponent(opts.headers["x-path"]), opts.headers["x-method"], args);
        if (body instanceof Response) return new Uint8Array([body.status >> 8, body.status & 255, ...new Uint8Array(await body.arrayBuffer())]).buffer;
        return new Uint8Array([0, 200, ...body]).buffer;
      }
      if (cmd === "library_scan") return { files: [], waiting: [] };
      if (cmd === "library_apply") {
        await applying;
        if (full) throw new Error("out of space");
        calls.push(args.ops[0][1]);
        return [];
      }
      if (cmd === "sync_set_key") {
        calls.push(args.code ? "on" : "off");
        if (accepts) {
          code = args.code || null;
          onKey?.();
        }
        return accepts;
      }
      throw new Error("unexpected " + cmd);
    };
    mock.module("@tauri-apps/api/core", () => ({ invoke }));
    const { mountDisk, writeFileSync, readFileSync, existsSync } = await import("./src/phone/fs.ts");
    await mountDisk("/lib", "/folder", invoke, { local: true, syncing: true });
    const { leaveSync, joinSync, syncNow, noteHistory, finishSyncChange } = await import("./src/phone/sync.ts");
    const run = () => syncNow("/lib", f => f());
    globalThis.dispatchEvent = () => true;
    const stop = () => leaveSync().then(() => true, () => false);
    const finish = () => finishSyncChange().then(() => true, () => false);
    const state = () => store.get("ore.sync-state");
    ${scenario}
  `;
  const p = Bun.spawn([process.execPath, "-e", script], {
    cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe", env: { ...process.env, ...probeInterpreter },
  });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  expect(err).toBe("");
  expect(code).toBe(0);
  return JSON.parse(out);
}

// F1747. Run through the real subprocess boundary. Disabling
// JIT in the parent would also affect Bun's Mac file-policy and timing checks.
test("a phone probe opts out of the Apple Silicon startup trap without changing the test runner", async () => {
  const parent = process.env.BUN_JSC_useJIT;
  const child = await phone(`console.log(JSON.stringify(process.env.BUN_JSC_useJIT ?? null));`);
  expect(child).toBe(process.platform === "darwin" && process.arch === "arm64" ? "0" : parent ?? null);
  expect(process.env.BUN_JSC_useJIT).toBe(parent);
});

// F1653
test("turning Ore Sync off never forgets sync history or restarts if the phone refused the change", async () => {
  const out = await phone(`
    accepts = false;
    console.log(JSON.stringify({ stopped: await stop(), state: state() }));
  `);
  expect(out).toEqual({ stopped: false, state: "keep me" });
});

// F1654
test("a local edit must reach disk before turning off Ore Sync can restart the phone app", async () => {
  const out = await phone(`
    full = true;
    writeFileSync("/lib/skills/one/notes.md", "My offline edit");
    const stopped = await stop(), held = state();
    full = false;
    console.log(JSON.stringify({ stopped, held, retried: await stop(), calls }));
  `);
  expect(out).toEqual({ stopped: false, held: "keep me", retried: true, calls: ["My offline edit", "off"] });
});

// F1732
test("a held push removal keeps the switch exclusive and a late edit must reach disk before restart", async () => {
  const out = await phone(`
    store.set("ore.sync-push", JSON.stringify({ device: "phone" }));
    const reached = Promise.withResolvers(), release = Promise.withResolvers();
    remote = async (path, method) => {
      reached.resolve(method);
      await release.promise;
      return [];
    };
    const switching = stop();
    const method = await reached.promise;
    const joined = await joinSync(recoveryCode(raw)).then(() => true, () => false);
    full = true;
    writeFileSync("/lib/skills/one/notes.md", "Still writing");
    release.resolve();
    const restarted = await switching;
    full = false;
    console.log(JSON.stringify({ method, joined, restarted, retried: await finish(), calls }));
  `);
  expect(out).toEqual({ method: "DELETE", joined: false, restarted: false, retried: true, calls: ["off", "Still writing"] });
});

// F1755
test("retry after Join saves late edits once without syncing the old iCloud folder", async () => {
  const out = await phone(`
    store.clear();
    code = null;
    await mountDisk("/lib", "/old", invoke, { local: false, syncing: false });
    let requests = 0;
    remote = () => { requests++; return Response.json({ seq: 0, entries: [] }); };
    onKey = () => {
      full = true;
      writeFileSync("/lib/skills/ai/notes.md", "Last line");
    };
    const join = () => joinSync(recoveryCode(raw)).then(() => true, () => false);
    const first = await join();
    await run();
    const second = await finish();
    full = false;
    const saved = await finish();
    await run();
    console.log(JSON.stringify({ first, second, saved, requests, calls }));
  `);
  expect(out).toEqual({ first: false, second: false, saved: true, requests: 0, calls: ["on", "Last line"] });
});

// F1663
test("a phone cannot record a completed sync if the pulled file never reached disk", async () => {
  const out = await phone(`
    store.clear();
    const path = "items/my-file/doc.md";
    const keys = await keysFrom(raw), id = await fileId(keys, path);
    const bytes = new TextEncoder().encode("Shared offline");
    const blob = await seal(keys, id, path, bytes);
    const entry = { id, seq: 1, version: 1, size: blob.length, blob: "only" };
    remote = path => path === "/sync/blobs/only" ? blob : new TextEncoder().encode(JSON.stringify({ seq: 1, entries: [entry] }));
    full = true;
    const first = await run(), held = state() ?? null;
    full = false;
    await run();
    console.log(JSON.stringify({ first, held, calls, saved: JSON.parse(state()).seq }));
  `);
  expect(out).toEqual({ first: null, held: null, calls: ["Shared offline"], saved: 1 });
});

// F1665
test("a sync response that arrives after turning sync off cannot restore old history or write a file", async () => {
  const out = await phone(`
    store.clear();
    const path = "items/late/doc.md";
    const keys = await keysFrom(raw), id = await fileId(keys, path);
    const blob = await seal(keys, id, path, new TextEncoder().encode("Late"));
    const entry = { id, seq: 1, version: 1, size: blob.length, blob: "only" };
    const requested = Promise.withResolvers(), pending = Promise.withResolvers();
    remote = async path => {
      if (path === "/sync/blobs/only") return blob;
      requested.resolve();
      await pending.promise;
      return new TextEncoder().encode(JSON.stringify({ seq: 1, entries: [entry] }));
    };
    const running = run();
    await requested.promise;
    const stopped = await stop();
    pending.resolve();
    await running;
    console.log(JSON.stringify({ stopped, calls, state: state() ?? null }));
  `);
  expect(out).toEqual({ stopped: true, calls: ["off"], state: null });
});

// A disposable Mac and phone, both using the server's in-memory routes.
const paired = String.raw`
    store.clear();
    const { library, syncRoute } = await import("../../packages/cloud/src/library.ts");
    const { sqlite } = await import("../../packages/cloud/src/sqlite.ts");
    const { httpRemote } = await import("../../packages/core/src/sync/http.ts");
    const { sync, emptyState } = await import("../../packages/core/src/sync/client.ts");
    const blobs = new Map();
    const lib = library(sqlite(":memory:"), { put: async (n,b) => blobs.set(n,b), get: async n => blobs.get(n) ?? null });
    const go = (url, init) => syncRoute(lib, new Request(url, init), new URL(url));
    remote = (path, method, bytes) => go("https://sync" + path, method === "PUT"
      ? { method, body: bytes, headers: { "content-length": String(bytes.length) } } : { method });
    const other = {
      keys: await keysFrom(raw), remote: httpRemote("https://sync", "", go), state: emptyState(),
      files: {
        list: async () => Object.keys(mac),
        read: async path => path in mac ? new TextEncoder().encode(mac[path]) : null,
        write: async (path, bytes) => mac[path] = new TextDecoder().decode(bytes),
        remove: async path => delete mac[path],
      },
    };
`;

// F1753
for (const ending of ["saved", "refused", "disk full", "stopped"]) test(`a long phone pull announces success only after a completed save (${ending})`, async () => {
  const out = await phone(String.raw`
    const ending = ${JSON.stringify(ending)};
    const mac = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["items/" + i + "/doc.md", "Lesson " + i]));
    ${paired}
    await sync(other);
    if (ending === "refused") {
      writeFileSync("/lib/mine.md", "new");
      const send = remote;
      remote = (p, method, b) => method === "PUT" ? Response.json({ refused: "No room" }, { status: 507 }) : send(p, method, b);
    }
    if (ending === "disk full") localStorage.setItem = () => { throw new Error("Full"); };
    const events = [];
    let stopping;
    globalThis.dispatchEvent = e => {
      if (e.type === "ore:sync-progress") {
        if (!events.length) events.push("progress");
        if (ending === "stopped" && !stopping) stopping = stop();
      } else if (e.type === "ore:sync-said") events.push(e.detail.kind);
      else if (e.type.startsWith("ore:sync-")) events.push(e.type.slice(9));
      return true;
    };
    await run();
    await stopping;
    console.log(JSON.stringify(events));
  `);
  expect(out).toEqual(ending === "saved" ? ["progress", "done"] : ending === "stopped" ? ["progress", "clear"] : ["progress", "error", "clear"]);
});

test("an emptied iPhone library cannot erase the Mac after a sync or a change to settings (F1720)", async () => {
  const out = await phone(String.raw`
    const { rescan } = await import("./src/phone/fs.ts");
    const { syncProblem } = await import("./src/sync-said.ts");
    const doc = "items/a/doc.md", log = "reviews/2026-12.mac.jsonl";
    const mac = { "skills.yaml": "before", [doc]: "keep", [log]: "rating" };
    ${paired}
    let disk = {};
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [] };
      if (cmd === "library_read") return args.paths.map(p => disk[p]);
      if (cmd === "library_apply") return args.ops.map(([p, text]) => { disk[p] = text; return [p,1,"1"]; });
      throw new Error(cmd);
    };
    await mountDisk("/lib", "/folder", shell, { local: true, syncing: true });
    await sync(other);
    await run(); // A first join must still download the whole library.
    const saved = state(), original = { ...disk };
    const requests = [], send = remote;
    remote = (p, method, b) => { requests.push(method); return send(p, method, b); };
    disk = {};
    await rescan();
    await run();
    const warning = syncProblem();
    mac["skills.yaml"] = "after";
    await sync(other);
    await run();
    const paused = { requests: [...requests], kept: state() === saved, warning };
    await sync(other);
    disk = { ...original };
    await rescan();
    await run();
    const resumed = !syncProblem(), restored = { ...disk };
    const waiting = Promise.withResolvers(), reply = Promise.withResolvers();
    remote = async (p, method, b) => { waiting.resolve(); await reply.promise; return send(p, method, b); };
    const running = run();
    await waiting.promise;
    disk = {};
    await rescan(); // A loss while the next pull is in flight must not send deletions either.
    reply.resolve();
    await running;
    await sync(other);
    console.log(JSON.stringify({ paused, original, mac, disk: restored, resumed }));
  `);
  const original = { "skills.yaml": "before", "items/a/doc.md": "keep", "reviews/2026-12.mac.jsonl": "rating" };
  const updated = { ...original, "skills.yaml": "after" };
  expect(out).toEqual({
    paused: { requests: [], kept: true, warning: expect.stringContaining("Sync is paused") },
    original, mac: updated, disk: updated, resumed: true,
  });
});

test("an iPhone whose exercises all went asks first, Put back brings them in again, and Delete everywhere is for the next sync alone (F2162)", async () => {
  const out = await phone(String.raw`
    const { rescan } = await import("./src/phone/fs.ts");
    const { syncEmptied } = await import("./src/sync-said.ts");
    const mac = { "skills.yaml": "s", "items/a/doc.md": "keep" };
    const cards = Array.from({ length: 12 }, (_, i) => "cards/c" + i + ".md");
    for (const c of cards) mac[c] = "q";
    ${paired}
    let disk = {};
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [] };
      if (cmd === "library_read") return args.paths.map(p => disk[p]);
      if (cmd === "library_apply") return args.ops.map(([p, text]) => { disk[p] = text; return [p,1,"1"]; });
      throw new Error(cmd);
    };
    await mountDisk("/lib", "/folder", shell, { local: true, syncing: true });
    await sync(other);
    await run();
    const lose = async () => { for (const c of cards) delete disk[c]; await rescan(); };
    const left = async () => (await sync(other), cards.filter(c => c in mac).length);
    await lose();
    await run();
    const asked = syncEmptied(), kept = await left();
    await syncNow("/lib", f => f(), true, { folders: ["cards"], back: true });
    const back = cards.filter(c => disk[c] === "q").length;
    await lose();
    await syncNow("/lib", f => f(), true, { folders: ["cards"] });
    const answered = syncEmptied() ?? null, deleted = await left();
    for (const c of cards) mac[c] = "again";
    await sync(other);
    await run();
    await lose();
    await run();
    console.log(JSON.stringify({ asked, kept, back, answered, deleted, again: syncEmptied(), still: await left() }));
  `);
  const cards = [{ folder: "cards", count: 12 }];
  expect(out).toEqual({ asked: cards, kept: 12, back: 12, answered: null, deleted: 0, again: cards, still: 12 });
});

// F1698
test("rejoining on this iPhone keeps the common version for edits, deletions, restored ratings and conflicting notes", async () => {
  const out = await phone(String.raw`
    const changed = "items/a/notes.md", gone = "items/b/doc.md", log = "reviews/2026-12.mac.jsonl", both = "skills/one/notes.md";
    const mac = { [changed]: "before", [gone]: "removed", [log]: "1\n2\n", [both]: "original" };
    ${paired}
    await sync(other);
    await run();
    await leaveSync();
    mac[changed] = "Mac edit";
    delete mac[gone];
    mac[log] = "1\n";
    mac[both] = "Mac conflict";
    writeFileSync("/lib/" + both, "iPhone edit");
    await sync(other);
    await joinSync(recoveryCode(raw));
    const result = await run();
    await sync(other);
    const conflict = (await noteHistory()).notes.find(n => n.conflict && n.path === both);
    console.log(JSON.stringify({
      changed: readFileSync("/lib/" + changed, "utf8"), gone: !existsSync("/lib/" + gone), log: readFileSync("/lib/" + log, "utf8"),
      local: readFileSync("/lib/" + both, "utf8"), recover: conflict && await noteHistory(conflict.blob),
      conflicts: result?.conflicts, mac, exposed: [...store.values()].some(v => v.includes(recoveryCode(raw))),
    }));
  `);
  expect(out).toEqual({
    changed: "Mac edit", gone: true, log: "1\n", local: "iPhone edit", recover: "Mac conflict",
    conflicts: ["skills/one/notes.md"], exposed: false,
    mac: { "items/a/notes.md": "Mac edit", "reviews/2026-12.mac.jsonl": "1\n", "skills/one/notes.md": "iPhone edit" },
  });
});

test("an upgrade keeps paused history only for the same key and folder, even after trying a different code offline", async () => {
  const out = await phone(`
    store.set("ore.sync-state", JSON.stringify({ seq: 11, files: {}, lastComplete: 123 }));
    const last = async () => (await noteHistory()).lastComplete ?? null;
    await leaveSync();
    await joinSync(recoveryCode(new Uint8Array(32).fill(8)));
    const differentKey = await last();
    remote = () => { throw new Error("offline"); };
    await run();
    // The line drops at the first send: the server took nothing it answered for.
    let puts = 0;
    writeFileSync("/lib/skills.yaml", "s");
    remote = (p, method) => { if (method === "PUT") { puts++; throw new Error("dropped"); } return Response.json({ seq: 0, entries: [] }); };
    await run();
    await leaveSync();
    await joinSync(recoveryCode(raw));
    const same = await last();
    await mountDisk("/lib", "/other", invoke, { local: true, syncing: true });
    console.log(JSON.stringify({ differentKey, puts, same, differentFolder: await last() }));
  `);
  expect(out).toEqual({ differentKey: null, puts: 1, same: 123, differentFolder: null });
});

// F1743
test("an iOS update can move the private folder without losing the common sync version", async () => {
  const out = await phone(`
    const mount = (container, relative) => mountDisk("/lib", container + "/" + relative, invoke, { local: true, syncing: true, relative });
    const history = async () => (await noteHistory()).lastComplete ?? null;
    await mount("/before", "library");
    store.set("ore.sync-state", JSON.stringify({ seq: 11, files: {}, lastComplete: 321 }));
    await leaveSync();
    await mount("/after", "library");
    await joinSync(recoveryCode(raw));
    const afterUpdate = await history();
    await mount("/after", "separate");
    console.log(JSON.stringify({ afterUpdate, separate: await history() }));
  `);
  expect(out).toEqual({ afterUpdate: 321, separate: null });
});

// F1699
test("damaged phone history pauses sync without replacing the cursor or sending a request", async () => {
  const out = await phone(`
    let requests = 0;
    remote = () => { requests++; throw new Error("unexpected transfer"); };
    const results = [];
    for (const bad of ["null", '{"seq":7,"files":[]}', '{"seq":1,"files":{"a":{}}}']) {
      store.set("ore.sync-state", bad);
      const warning = await noteHistory().then(() => "", e => e.message);
      await run();
      results.push([warning.includes("Couldn’t read sync history"), state() === bad]);
    }
    console.log(JSON.stringify({ results, requests }));
  `);
  expect(out).toEqual({ results: [[true, true], [true, true], [true, true]], requests: 0 });
});

test("the generated agent link lets a phone sync without claiming a missing file was deleted (F1792)", async () => {
  const out = await phone(`
    store.clear();
    const { mkdtempSync, symlinkSync, unlinkSync, rmSync, writeFileSync: put } = await import("node:fs");
    const { rescan } = await import("./src/phone/fs.ts");
    const { command } = await import("./scripts/mock/phone-shell.ts");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(tmpdir() + "/ore-link-");
    let seq = 0, readLink = false, removes = 0;
    const shell = async (cmd,args) => {
      if (cmd === "library_read" && args.paths.includes("CLAUDE.md")) readLink = true;
      return command(dir, cmd, args);
    };
    remote = (path, method) => {
      if (method === "GET") return Response.json({seq, entries: []});
      if (method === "DELETE") removes++;
      const id = path.split("/")[3].split("?")[0];
      return Response.json({entry:{id, seq:++seq, version:1, blob:method==="PUT"?"b"+seq:null, size:0}});
    };
    try {
      put(dir + "/skills.yaml", "skills: []");
      put(dir + "/AGENTS.md", "instructions");
      const path = dir + "/CLAUDE.md";
      symlinkSync("AGENTS.md", path);
      await mountDisk("/lib", dir, shell, { local:true, syncing:true });
      const r = await run();
      const first = { complete:!!r && !r.pending, uploaded:seq, readLink };
      unlinkSync(path);
      put(path, "a separate document");
      await rescan();
      await run();
      const afterFile = seq;
      unlinkSync(path);
      symlinkSync("AGENTS.md", path);
      await rescan();
      const blocked = await run();
      console.log(JSON.stringify({first, afterFile, protected:!blocked || !!blocked.pending, removes}));
    } finally { rmSync(dir, {recursive:true, force:true}); }
  `);
  expect(out).toEqual({ first: { complete: true, uploaded: 2, readLink: false }, afterFile: 3, protected: true, removes: 0 });
});

// F1701
test("an incomplete native scan cannot sync a deletion and available articles stay readable", async () => {
  const out = await phone(`
    store.clear();
    const { rescan, rmSync } = await import("./src/phone/fs.ts");
    const a = "items/a/notes.md", b = "reviews/2026-12.mac.jsonl", c = "items/c/doc.md";
    const ready = new Map([[a, "saved note"], [b, "rating"], [c, "read this"]]);
    let blocked = [], seq = 0;
    const removed = [];
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: [...ready.keys()].map(p => [p,1,"1"]), waiting: [], blocked };
      if (cmd === "library_read") return args.paths.map(p => ready.get(p));
      return invoke(cmd, args);
    };
    remote = (path, method) => {
      if (method === "GET") return Response.json({ seq, entries: [] });
      const id = path.split("/")[3].split("?")[0];
      if (method === "DELETE") removed.push(id);
      return Response.json({ entry: { id, seq: ++seq, version: 1, blob: method === "PUT" ? "b" + seq : null, size: 0 } });
    };
    await mountDisk("/lib", "/folder", shell, { local: true, syncing: true });
    await run();
    ready.delete(a);
    ready.delete(b);
    blocked = ["items/a", b];
    await rescan();
    await run();
    const readable = readFileSync("/lib/" + c, "utf8");
    const refused = [];
    for (const op of [() => rmSync("/lib/items"), () => writeFileSync("/lib/" + b, "replacement")]) {
      try { op(); } catch { refused.push(true); }
    }
    const before = removed.length;
    // The note is really gone. The rating comes back unchanged.
    blocked = [];
    ready.set(b, "rating");
    await rescan();
    await run();
    const expected = await fileId(await keysFrom(raw), a);
    console.log(JSON.stringify({ before, readable, refused, deletedOnce: removed.length === 1 && removed[0] === expected }));
  `);
  expect(out).toEqual({ before: 0, readable: "read this", refused: [true, true], deletedOnce: true });
});

for (const whole of [false, true]) test(`a cold iPhone cannot use incomplete ratings or highlights (${whole ? "folder" : "file"}, F1721)`, async () => {
  const out = await phone(String.raw`
    const fs = await import("./src/phone/fs.ts");
    import * as native from "node:fs";
    mock.module("node:fs", () => ({ ...native, ...fs }));
    if ((await import("node:fs")).mkdirSync !== fs.mkdirSync) throw new Error("Phone fs not mounted");
    const { readReviews } = await import("../../packages/core/src/reviews.ts");
    const { recordReview } = await import("../../packages/core/src/study.ts");
    const { addHighlight, readAnnotations } = await import("../../packages/core/src/annotations.ts");
    const whole = ${whole}, root = (await import("node:os")).tmpdir() + "/ore-phone-" + crypto.randomUUID();
    const item = { dir: root + "/items/a", body: "first second third", meta: { id: "A" } };
    const month = "reviews/2026-11.mac.jsonl", log = "items/a/annotations.mac.jsonl";
    const rating = day => JSON.stringify({ ts: day, card: "A", rating: 2, state_before: {}, state_after: {} });
    const mark = (id, start) => JSON.stringify({ id, rev: 1, item: "A", ts: "2026", intent: "keep", status: "open",
      exact: id, prefix: "", suffix: "", start, end: start + id.length });
    const disk = { "skills.yaml": "skills: []", "items/a/doc.md": item.body, "items/b/doc.md": "ready",
      "items/a/annotations.ipad.jsonl": mark("first", 0),
      "cards/B.md": "---\nid: B\nkind: card\nitem: B\ncontent_type: fact\nstate: live\ncreated: '2026'\n---\nQ\n---\nA" };
    if (!whole) disk["reviews/2026-10.ipad.jsonl"] = rating("2026-10-02");
    let blocked = [whole ? "reviews" : month, log];
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [], blocked };
      if (cmd === "library_read") return args.paths.map(p => disk[p]);
      return invoke(cmd, args);
    };
    await mountDisk(root, "/folder", shell, { local: true, syncing: true });
    const rate = () => recordReview({root}, "B", { rating: 3, confidence: 2 });
    const highlight = () => addHighlight(item, { exact: "third", intent: "keep" });
    const refused = [];
    for (const action of [() => readReviews({root}), rate, () => readAnnotations(item), highlight]) {
      try { await action(); refused.push(false); }
      catch (e) { if (e.code !== "EBUSY") throw e; refused.push(true); }
    }
    await fs.flush();
    const before = { refused, writes: calls.length, ready: readFileSync(root + "/items/b/doc.md", "utf8") };
    blocked = [];
    disk[month] = rating("2026-11-01");
    disk[log] = mark("second", 6);
    const came = await fs.rescan();
    await rate();
    highlight();
    console.log(JSON.stringify({ before, came, reviews: readReviews({root}).length, marks: readAnnotations(item).map(a => a.exact) }));
  `);
  expect(out).toEqual({
    before: { refused: [true, true, true, true], writes: 0, ready: "ready" },
    came: true, reviews: whole ? 2 : 3, marks: ["first", "second", "third"],
  });
});

test("the phone waits for an article’s own highlights across batches, while another article opens", async () => {
  const out = await phone(`
    const { openingSource, statSync } = await import("./src/phone/fs.ts");
    const a = "A".repeat(26), b = "B".repeat(26);
    const dir = "items/2026/a-" + a + "/", log = dir + "annotations.mac.jsonl";
    const names = ["skills.yaml", dir + "doc.md", "items/2026/b-" + b + "/doc.md"];
    while (names.length < 400) names.push("other/" + names.length + ".md");
    names.push(log);
    while (names.length < 800) names.push("other/" + names.length + ".md");
    names.push("last.md");
    const highlights = Promise.withResolvers(), last = Promise.withResolvers();
    const shell = async (cmd, args) => {
      if (cmd === "library_scan") return { files: names.map(p => [p, 1, "1"]), waiting: [] };
      if (cmd !== "library_read") return invoke(cmd, args);
      if (args.paths.includes(log)) await highlights.promise;
      if (args.paths.includes("last.md")) await last.promise;
      return args.paths.map(p => p === log ? "my highlight" : "");
    };
    const mount = mountDisk("/lib", "/folder", shell);
    let answered = false;
    const opening = openingSource(a).then(ok => (answered = ok));
    const other = await openingSource(b);
    const before = answered;
    highlights.resolve();
    const ready = await opening;
    const text = readFileSync("/lib/" + log, "utf8");
    last.resolve();
    await mount;
    console.log(JSON.stringify({ before, ready, other, text, mtime: statSync("/lib/" + log).mtimeMs }));
  `);
  expect(out).toEqual({ before: false, ready: true, other: true, text: "my highlight", mtime: 1 });
});

for (const elapsed of [1100, -1000]) test(`the first command rechecks a listing that aged while reading files (${elapsed} ms, F1900)`, async () => {
  const out = await phone(String.raw`
    const { phoneOpening } = await import("./src/phone/opening.ts");
    const { fresh } = await import("./src/phone/fs.ts");
    const started = Date.now();
    let now = started, scans = 0;
    Date.now = () => now;
    const listed = Promise.withResolvers(), reading = Promise.withResolvers(), release = Promise.withResolvers();
    const disk = { "skills.yaml": "skills: []" };
    const shell = async (cmd, args) => {
      if (cmd === "library_dir") return { root: "/folder", local: true, syncing: false };
      if (cmd === "share_inbox") return 0;
      if (cmd === "library_scan") {
        scans++;
        listed.resolve();
        return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [] };
      }
      if (cmd === "library_read") {
        reading.resolve();
        await release.promise;
        return args.paths.map(p => disk[p]);
      }
      return invoke(cmd, args);
    };
    const opening = phoneOpening(shell);
    await opening.prepare();
    await listed.promise;
    now += 700;
    const folder = await opening.directory();
    const mounting = mountDisk("/lib", folder.root, shell, folder, folder.firstScan());
    await reading.promise;
    const review = "reviews/2026-12.mac.jsonl";
    disk[review] = '{"rating":3}';
    now = started + ${elapsed};
    release.resolve();
    await mounting;
    await fresh();
    const path = "/lib/" + review;
    console.log(JSON.stringify({ scans, review: existsSync(path) && readFileSync(path, "utf8") }));
  `);
  expect(out).toEqual({ scans: 2, review: '{"rating":3}' });
});

for (const folder of ["skills", "skills/learning", "skills/habits", "skills/Study", "skills/Work", "skills/Work/My course", "skills/Work/My course/.skill"]) test(`the phone waits for the skill note's folder before opening an empty editor (${folder}, F1872)`, async () => {
  const out = await phone(String.raw`
    const fs = await import("./src/phone/fs.ts");
    import * as native from "node:fs";
    mock.module("node:fs", () => ({ ...native, ...fs }));
    const { getNotes, setNotes } = await import("../../packages/core/src/notes.ts");
    const { defaultSkillsYaml, TYLER_SKILLS } = await import("../../packages/core/src/skills.ts");
    const root = (await import("node:os")).tmpdir() + "/ore-phone-" + crypto.randomUUID();
    const ref = { skill: "learning" };
    let blocked = ["${folder}"];
    const dir = blocked[0].startsWith("skills/Work") ? "skills/Work/My course" : blocked[0] === "skills" ? "skills/learning" : blocked[0];
    const disk = { "skills.yaml": defaultSkillsYaml(TYLER_SKILLS) };
    if (blocked[0].endsWith(".skill")) disk[dir + "/notes.md"] = "Prior note";
    if (blocked[0] !== "skills") disk["skills/teaching/notes.md"] = "Ready";
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [], blocked, blockedDirs: blocked };
      if (cmd === "library_read") return args.paths.map(p => disk[p]);
      return invoke(cmd, args);
    };
    await mountDisk(root, "/folder", shell);
    const refused = [];
    for (const action of [() => getNotes({root}, ref), () => setNotes({root}, ref, "New text", "")]) {
      try { await action(); refused.push(false); }
      catch (e) { if (e.code !== "EBUSY") throw e; refused.push(true); }
    }
    await fs.flush();
    const before = { refused, writes: calls.length };
    if (blocked[0] !== "skills") before.other = getNotes({root}, {skill: "teaching"}).text;
    blocked = [];
    disk[dir + "/notes.md"] = "Prior note";
    disk[dir + "/.skill"] = "learning";
    await fs.rescan();
    console.log(JSON.stringify({ before, text: getNotes({root}, ref).text }));
  `);
  expect(out).toEqual({
    before: { refused: [true, true], writes: 0, ...(folder === "skills" ? {} : { other: "Ready" }) },
    text: "Prior note",
  });
});

for (const action of ["Accept", "Delete"]) for (const scope of ["year", "source"]) {
  test(`a cold phone checks the sources needed by skill Undo before any write (${action}, ${scope}, F1874)`, async () => {
    const out = await phone(String.raw`
      const fs = await import("./src/phone/fs.ts");
      import * as native from "node:fs";
      mock.module("node:fs", () => ({ ...native, ...fs }));
      const { loadSkills, restoreSkill, undoSuggestedSkill } = await import("../../packages/core/src/skills.ts");
      const { findItem } = await import("../../packages/core/src/items.ts");
      const root = (await import("node:os")).tmpdir() + "/ore-phone-" + crypto.randomUUID();
      const lib = {root}, accepted = ${action === "Accept"};
      const skill = { id: "learning", name: "Learning", priority: "P3" };
      const id = "01M9X000000000000000000000", other = "01M9X000000000000000000001";
      const folder = "items/2025/lesson-" + id;
      const doc = id => "---\nid: " + id + "\ntype: markdown\ntitle: Saved\ncaptured_at: '2025'\ntext_sha256: hash\nstatus: inbox\nskills: " + (accepted ? "[learning]" : "[]") + "\n---\nText";
      const disk = { "skills.yaml": JSON.stringify({ skills: accepted ? [skill] : [] }) };
      if (accepted) disk["items/2026/other-" + other + "/doc.md"] = doc(other);
      let blocked = ["${scope}" === "year" ? "items/2025" : folder];
      const shell = (cmd, args) => {
        if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [], blocked, blockedDirs: blocked };
        if (cmd === "library_read") return args.paths.map(p => disk[p]);
        return invoke(cmd, args);
      };
      await mountDisk(root, "/folder", shell);
      const undo = () => accepted
        ? undoSuggestedSkill(lib, other, { suggestion: { name: "Learning" }, skill: "learning", created: true, filed: true })
        : restoreSkill(lib, { skill, at: 0, items: [{ id, archived: false }], cards: [], topics: [] });
      let error;
      try { await undo(); } catch (e) { error = e.code; }
      await fs.flush();
      const before = { error, writes: calls.length, skills: loadSkills(lib).skills.length };
      blocked = [];
      disk[folder + "/doc.md"] = doc(id);
      await fs.rescan();
      if (before.writes === 0) await undo();
      console.log(JSON.stringify({ before, skills: loadSkills(lib).skills, lesson: findItem(lib, id).meta.skills,
        original: accepted ? findItem(lib, other).meta.skills : [] }));
    `);
    expect(out).toEqual({
      before: { error: "EBUSY", writes: 0, skills: action === "Accept" ? 1 : 0 },
      skills: [{ id: "learning", name: "Learning", priority: "P3" }], lesson: ["learning"], original: [],
    });
  });
}

// F1756, F1833
for (const scope of ["source", "year", "items", "renamed", "document", "unrelated"]) test(`a cold iPhone keeps a saved place when a source folder cannot be listed (${scope})`, async () => {
  const out = await phone(String.raw`
    const fs = await import("./src/phone/fs.ts");
    import * as native from "node:fs";
    mock.module("node:fs", () => ({ ...native, ...fs }));
    const { sourceCatalog } = await import("../../packages/core/src/catalog.ts");
    const { findItem } = await import("../../packages/core/src/items.ts");
    const scope = "${scope}", root = (await import("node:os")).tmpdir() + "/ore-phone-" + crypto.randomUUID();
    const id = "01M9X000000000000000000000", other = "01M9X000000000000000000001";
    const folder = scope === "renamed" || scope === "document" ? "items/2026/My Essays" : "items/2026/saved-" + id;
    const doc = (id, title) => "---\nid: " + id + "\ntype: markdown\ntitle: " + title + "\ncaptured_at: '2026'\ntext_sha256: hash\nstatus: inbox\n---\nText";
    const disk = { "skills.yaml": "skills: []" };
    if (scope !== "items") disk["items/2025/ready-" + other + "/doc.md"] = doc(other, "Ready");
    let blocked = { source: [folder], year: ["items/2026"], items: ["items"], renamed: [folder], document: [folder + "/doc.md"],
      unrelated: ["cards/a.md", "items/2026/memo.txt"] }[scope];
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: Object.keys(disk).map(p => [p,1,"1"]), waiting: [], blocked,
        blockedDirs: scope === "renamed" ? blocked : [] };
      if (cmd === "library_read") return args.paths.map(p => disk[p]);
      return invoke(cmd, args);
    };
    await mountDisk(root, "/folder", shell);
    const list = () => {
      const unavailable = [];
      const titles = sourceCatalog({root}, unavailable).map(row => row.meta.title).sort();
      return { titles, incomplete: unavailable.length > 0 };
    };
    const before = list();
    if (scope !== "items") before.opened = findItem({root}, other).meta.title;
    if (scope !== "unrelated") {
      try { findItem({root}, id); } catch (e) { before.waiting = e.code === "EBUSY"; }
    }
    blocked = [];
    disk[folder + "/doc.md"] = doc(id, "Saved");
    await fs.rescan();
    console.log(JSON.stringify({ before, after: list() }));
  `);
  const ready = scope === "items" ? [] : ["Ready"];
  expect(out).toEqual({
    before: { titles: ready, incomplete: scope !== "unrelated", ...(scope !== "items" && { opened: "Ready" }), ...(scope !== "unrelated" && { waiting: true }) },
    after: { titles: [...ready, "Saved"], incomplete: false },
  });
});

test("a shared source reaches the phone folder whole, before the inbox is cleared (F1723)", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, existsSync as onDisk, readFileSync as read, rmSync } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-phone-share-");
    const dest = "items/2026/lesson-01M9X000000000000000000000";
    const stage = fs.mkdtempSync("/lib/.ore/share-");
    full = true;
    const shell = async (cmd, args, options) => {
      if (cmd === "library_apply" && full && args.ops.some(([p]) => p.endsWith("/doc.md"))) throw new Error("full");
      return command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? ""));
    };
    try {
      command(disk, "library_apply", { ops: [["inbox/lesson.file.json", "waiting", false]] });
      await mountDisk("/lib", disk, shell, { local: true, syncing: true });
      writeFileSync(stage + "/source.bin", new Uint8Array([1,0,255]));
      writeFileSync(stage + "/assets/a.jpg", new Uint8Array([9,0,1]));
      writeFileSync(stage + "/doc.md", "complete");
      fs.renameSync(stage, "/lib/" + dest);
      fs.unlinkSync("/lib/inbox/lesson.file.json");
      await fs.flush();
      const before = [onDisk(disk + "/" + dest), onDisk(disk + "/inbox/lesson.file.json")];
      full = false;
      await fs.flush();
      const file = name => read(disk + "/" + dest + "/" + name);
      console.log(JSON.stringify({ before, cleared: !onDisk(disk + "/inbox/lesson.file.json"),
        paths: (await fs.syncFiles("/lib", f => f()).list()).sort().map(p => p.slice(dest.length)),
        doc: file("doc.md").toString(), source: [...file("source.bin")], image: [...file("assets/a.jpg")] }));
    } finally { rmSync(disk, { recursive: true, force: true }); }
  `);
  expect(out).toEqual({ before: [false, true], cleared: true, paths: ["/assets/a.jpg", "/doc.md", "/source.bin"],
    doc: "complete", source: [1,0,255], image: [9,0,1] });
});

// F1752
test("an unpublished phone import cannot delete the Mac’s last inbox copy", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, existsSync as onDisk, rmSync } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-phone-publish-");
    const inbox = "inbox/lesson.link.json";
    const dest = "items/2026/lesson-01M9X000000000000000000000";
    const mac = {};
    ${paired}
    const shell = async (cmd, args, options) => {
      if (cmd === "library_publish" && full) throw new Error("full");
      return command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? ""));
    };
    try {
      command(disk, "library_apply", { ops: [[inbox, "waiting", false], ["skills.yaml", "settings", false]] });
      await mountDisk("/lib", disk, shell, { local: true, syncing: true });
      await run();
      await sync(other);
      const first = mac[inbox];
      full = true;
      const stage = fs.mkdtempSync("/lib/.ore/share-");
      writeFileSync(stage + "/doc.md", "published");
      fs.renameSync(stage, "/lib/" + dest);
      fs.unlinkSync("/lib/" + inbox);
      await fs.flush();
      await run();
      await sync(other);
      const held = [mac[inbox], mac[dest + "/doc.md"], onDisk(disk + "/" + inbox)];
      full = false;
      await run();
      await sync(other);
      console.log(JSON.stringify({ first, held, after: [mac[inbox], mac[dest + "/doc.md"], onDisk(disk + "/" + inbox)] }));
    } finally { rmSync(disk, { recursive: true, force: true }); }
  `);
  expect(out).toEqual({ first: "waiting", held: ["waiting", null, true], after: [null, "published", false] });
});

// F1702
test("hidden files outside device folders sync and a real deletion reaches the phone disk", async () => {
  const out = await phone(`
    const { syncFiles, flush } = await import("./src/phone/fs.ts");
    const nested = "skills/.index/notes.md";
    const shell = (cmd, args) => {
      if (cmd === "library_scan") return { files: [[nested, 1, "1"]], waiting: [], other: [".gitignore"] };
      if (cmd === "library_read") return ["real note"];
      if (cmd === "library_bytes") return btoa("hidden");
      if (cmd === "library_apply") { calls.push(...args.ops); return []; }
      throw new Error(cmd);
    };
    await mountDisk("/lib", "/folder", shell, { local: true, syncing: true });
    const fs = syncFiles("/lib", f => f());
    const paths = (await fs.list()).sort();
    await fs.remove(".gitignore", new TextEncoder().encode("hidden"));
    await flush();
    console.log(JSON.stringify({ paths, calls }));
  `);
  expect(out).toEqual({ paths: [".gitignore", "skills/.index/notes.md"], calls: [[".gitignore", null, false]] });
});

// F1762
test("a renamed skill opens its note before the first sync and keeps its marker on iPhone", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import * as native from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = native.mkdtempSync(tmpdir() + "/ore-phone-skill-");
    const root = tmpdir() + "/ore-phone-" + crypto.randomUUID();
    const dir = "skills/Work/My course/";
    try {
      command(disk, "library_apply", { ops: [
        ["skills.yaml", "skills: [{id: learning, name: Learning, priority: P1}]", false],
        [dir + ".skill", "learning\n", false], [dir + "notes.md", "Saved before the rename", false],
        [".hidden/file.txt", "spare", false], [".index/temp.md", "index", false], [".ore/session", "private", false],
      ] });
      await mountDisk(root, disk, (cmd, args) => command(disk, cmd, args), { local: true, syncing: true });
    } finally { native.rmSync(disk, { recursive: true, force: true }); }
    mock.module("node:fs", () => ({ ...native, ...fs }));
    const { getNotes } = await import("../../packages/core/src/notes.ts");
    const text = getNotes({root}, { skill: "learning" }).text;
    const paths = (await fs.syncFiles(root, f => f()).list()).sort();
    console.log(JSON.stringify({ text, paths }));
  `);
  expect(out).toEqual({ text: "Saved before the rename", paths: [".hidden/file.txt", "skills.yaml", "skills/Work/My course/.skill", "skills/Work/My course/notes.md"] });
});

// F1768. The phone and the shell must agree about which paths a scan follows.
test("a phone scan reads only changed files after acknowledging a skill marker, text and covers", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, rmSync } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-marker-");
    const marker = "skills/Work/.skill", read = [];
    const shell = async (cmd, args, options) => {
      if (cmd === "library_read") read.push(...args.paths);
      return command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? ""));
    };
    try {
      await mountDisk("/lib", disk, shell, { local: true, syncing: true });
      for (const name of [marker, "notes.MD", "tags.yml", "edits.JSONL", "other.skill", ".SKILL"]) writeFileSync("/lib/" + name, "saved");
      for (const name of ["thumbnail.jpg", "course-cover.PNG", "other.gif"]) writeFileSync("/lib/" + name, new Uint8Array([0,1,255]));
      await fs.saveToDisk();
      const listed = command(disk, "library_scan", {}).files.map(([name]) => name).sort();
      const unchanged = await fs.rescan();
      command(disk, "library_apply", { ops: [[marker, "learning", false]] });
      const changed = await fs.rescan();
      console.log(JSON.stringify({ listed, unchanged, changed, read, current: readFileSync("/lib/" + marker, "utf8") }));
    } finally { rmSync(disk, { recursive: true, force: true }); }
  `);
  expect(out).toEqual({
    listed: ["course-cover.PNG", "edits.JSONL", "notes.MD", "skills/Work/.skill", "tags.yml", "thumbnail.jpg"],
    unchanged: false, changed: true, read: ["skills/Work/.skill"], current: "learning",
  });
});

// F1769. A command can import a share during the network wait between two files.
test("an inbox entry removed during a push stays on the Mac until a fresh phone listing", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, existsSync as onDisk, rmSync } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-mid-push-");
    const inbox = "inbox/lesson.link.json";
    const dest = "items/2026/lesson-01M9X000000000000000000000";
    const mac = {};
    ${paired}
    const reached = Promise.withResolvers(), release = Promise.withResolvers();
    const shell = async (cmd, args, options) => {
      if (cmd === "library_publish" && full) {
        reached.resolve();
        await release.promise;
        throw new Error("full");
      }
      return command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? ""));
    };
    try {
      await mountDisk("/lib", disk, shell, { local: true, syncing: true });
      writeFileSync("/lib/skills.yaml", "settings");
      writeFileSync("/lib/" + inbox, "waiting");
      const phone = { ...other, files: fs.syncFiles("/lib", f => f()), state: emptyState() };
      await sync(phone);
      await sync(other);
      writeFileSync("/lib/skills.yaml", "changed");
      let saving;
      const remote = { ...other.remote, put: async (...args) => {
        if (!saving) {
          full = true;
          const stage = fs.mkdtempSync("/lib/.ore/share-");
          writeFileSync(stage + "/doc.md", "published");
          fs.renameSync(stage, "/lib/" + dest);
          fs.unlinkSync("/lib/" + inbox);
          saving = fs.flush();
          await reached.promise;
        }
        return other.remote.put(...args);
      }};
      const pushed = await sync({ ...phone, remote });
      release.resolve();
      await saving;
      await sync(other);
      const held = [mac["skills.yaml"], mac[inbox], mac[dest + "/doc.md"], onDisk(disk + "/" + inbox), pushed.pending];
      full = false;
      const retried = await sync(phone);
      await sync(other);
      console.log(JSON.stringify({ held, after: [mac[inbox], mac[dest + "/doc.md"], onDisk(disk + "/" + inbox), !!retried.pending] }));
    } finally { rmSync(disk, { recursive: true, force: true }); }
  `);
  expect(out).toEqual({ held: ["changed", "waiting", null, true, true], after: [null, "published", false, false] });
});

// F1770. A second flush can queue behind a failed folder save.
for (const queued of [true, false]) test(`a note written during a failed phone share waits for its source folder (queued: ${queued})`, async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import * as native from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = native.mkdtempSync(tmpdir() + "/ore-share-note-");
    const dest = "items/2026/lesson-01M9X000000000000000000000";
    const inbox = "inbox/lesson.link.json";
    const reached = Promise.withResolvers(), release = Promise.withResolvers();
    const shell = async (cmd, args, options) => {
      if (cmd === "library_publish" && full) {
        reached.resolve();
        await release.promise;
        throw new Error("full");
      }
      return command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? ""));
    };
    try {
      command(disk, "library_apply", { ops: [[inbox, "waiting", false]] });
      await mountDisk("/lib", disk, shell, { local: true, syncing: true });
      full = true;
      const stage = fs.mkdtempSync("/lib/.ore/share-");
      writeFileSync(stage + "/source.bin", new Uint8Array([1,0,255]));
      writeFileSync(stage + "/doc.md", "document");
      fs.renameSync(stage, "/lib/" + dest);
      const saving = fs.flush();
      await reached.promise;
      // F1771. A pull can meet the share after
      // checking the path and before the shell publishes it.
      const { Away, Changed } = await import("../../packages/core/src/sync/client.ts");
      const files = fs.syncFiles("/lib", f => f());
      const busy = await files.read(dest + "/doc.md").then(() => false, e => e instanceof Away);
      const deferred = await files.write(dest + "/remote.md", new TextEncoder().encode("remote"), null)
        .then(() => false, e => e instanceof Changed);
      writeFileSync("/lib/" + dest + "/notes.md", "my note");
      fs.unlinkSync("/lib/" + inbox);
      const next = ${queued} ? fs.flush() : undefined;
      release.resolve();
      await saving;
      await next;
      const held = [native.existsSync(disk + "/" + dest), native.existsSync(disk + "/" + inbox)];
      full = false;
      await fs.flush();
      const pending = fs.syncState().unsent;
      // Mount at a fresh path to prove that the folder alone has the complete source.
      await mountDisk("/restart", disk, shell, { local: true, syncing: true });
      const path = "/restart/" + dest + "/";
      await fs.load(path + "source.bin");
      console.log(JSON.stringify({ held, busy, deferred, pending, inbox: existsSync("/restart/" + inbox),
        doc: readFileSync(path + "doc.md", "utf8"), original: [...readFileSync(path + "source.bin")],
        note: readFileSync(path + "notes.md", "utf8") }));
    } finally { native.rmSync(disk, { recursive: true, force: true }); }
  `);
  expect(out).toEqual({
    held: [false, true], busy: true, deferred: true, pending: 0, inbox: false,
    doc: "document", original: [1,0,255], note: "my note",
  });
});

test("F2410: on the iPhone, a file that comes in during the ten-second save doesn't stop it", async () => {
  const out = await phone(`
    const keys = await keysFrom(raw);
    const note = "skills/one/notes.md", head = new Map(), blobs = new Map();
    let seq = 0;
    const take = (id, body) => {
      const entry = { id, seq: ++seq, version: (head.get(id)?.version ?? 0) + 1, blob: "b" + seq, size: body.length };
      blobs.set(entry.blob, new Uint8Array(body)), head.set(id, entry);
      return entry;
    };
    const other = async (path, words) => { const id = await fileId(keys, path); take(id, await seal(keys, id, path, new TextEncoder().encode(words))); };
    // The phone's own queue (core.ts, exclusive): one piece of file work at a time.
    let line = Promise.resolve();
    const synced = (from = syncNow) => from("/lib", f => (line = line.then(f, f)));
    // Ten seconds pass when the test says so.
    const wait = globalThis.setTimeout;
    let tenSeconds;
    globalThis.setTimeout = (f, ms, ...rest) => (ms === 10000 ? (tenSeconds = f, 1) : wait(f, ms, ...rest));
    let onBlob = () => {}, onPut = async () => {};
    remote = async (path, method, body) => {
      const url = new URL("https://x" + path), id = url.pathname.split("/").pop();
      if (url.pathname.startsWith("/sync/blobs/")) return (await onBlob(id)) ?? blobs.get(id);
      if (method === "GET") return Response.json({ seq, log: "L", entries: [...head.values()].filter(e => e.seq > Number(url.searchParams.get("since"))).sort((a, b) => a.seq - b.seq) });
      await onPut();
      const was = head.get(id);
      return (was?.version ?? 0) === Number(url.searchParams.get("base")) ? Response.json({ entry: take(id, body) }) : Response.json({ current: was }, { status: 409 });
    };
    store.delete("ore.sync-state");
    for (const [path, words] of [["skills.yaml", "skills: []\\n"], [note, "Notes\\n"], ["skills/two/notes.md", "two"]]) writeFileSync("/lib/" + path, words);
    await synced();
    // Two edits here. The Mac wins the second, with three more files, so the phone reads the log again.
    writeFileSync("/lib/" + note, "Notes\\nOne\\n");
    writeFileSync("/lib/skills/two/notes.md", "two here");
    let puts = 0;
    onPut = async () => { if (++puts === 2) for (const path of ["skills/two/notes.md", "skills/a.md", "skills/b.md", "skills/c.md"]) await other(path, "from the Mac"); };
    const first = seq + 3, stalled = Promise.withResolvers();
    onBlob = async (blob) => {
      const n = Number(blob.slice(1));
      if (n === first + 1) {
        // The first new file is written and the ten-second save is putting it on disk when the second arrives.
        const slow = Promise.withResolvers();
        applying = slow.promise;
        void tenSeconds();
        wait(() => (applying = undefined, slow.resolve()), 50);
        await new Promise(r => wait(r, 5));
      }
      if (n === first + 2) return stalled.resolve(), new Promise(() => {});
    };
    void synced();
    await stalled.promise;
    await new Promise(r => wait(r, 80));
    // The app is closed there and opened again, after one more line.
    onBlob = () => {}, onPut = async () => {};
    writeFileSync("/lib/" + note, readFileSync("/lib/" + note, "utf8") + "Two\\n");
    await synced((await import("./src/phone/sync.ts?opened-again")).syncNow);
    console.log(JSON.stringify(readFileSync("/lib/" + note, "utf8")));
    process.exit(0);
  `);
  expect(out).toBe("Notes\nOne\nTwo\n");
});

test("F2407: the first sync with a new code, cut off part way, remembers what the server took, so a file deleted next stays deleted", async () => {
  const out = await phone(`
    const { rmSync } = await import("./src/phone/fs.ts");
    store.set("ore.sync-state", JSON.stringify({ seq: 5, log: "Z", files: {}, owner: "the code before" }));
    const notes = "skills/one/notes.md";
    for (const path of ["skills.yaml", notes, "skills/two/notes.md"]) writeFileSync("/lib/" + path, path);
    const blobs = new Map(), entries = [], sent = [];
    // The Mac wrote between this phone's pull and its first upload, so no upload is next in the phone's log.
    let seq = 0, cut = true;
    remote = (path, method, body) => {
      if (path.startsWith("/sync/blobs/")) return blobs.get(path.split("/").pop());
      if (method === "GET") return Response.json({ seq, entries, log: "L" });
      if (cut && sent.length === 2) throw new Error("the connection dropped");
      sent.push(method);
      const url = new URL("https://x" + path), base = Number(url.searchParams.get("base"));
      const entry = { id: url.pathname.split("/").pop(), seq: (seq ||= 1, ++seq), version: base + 1, size: 40, blob: method === "PUT" ? "b" + seq : null };
      if (entry.blob) blobs.set(entry.blob, new Uint8Array(body));
      entries.push(entry);
      return Response.json({ entry });
    };
    await run();
    cut = false;
    rmSync("/lib/" + notes);
    await run();
    console.log(JSON.stringify({ back: existsSync("/lib/" + notes), sent }));
  `);
  expect(out).toEqual({ back: false, sent: ["PUT", "PUT", "DELETE", "PUT"] });
});

// The iPhone's clock runs fast here: each second Ore waits for the shell passes in 2 ms.
const FAST = `const every = setInterval; globalThis.setInterval = (f, ms) => every(f, ms / 500);`;

test("a save iOS never answers is asked again, and holds up neither the next save nor the next sync", async () => {
  const out = await phone(`
    ${FAST}
    const { flush, saveToDisk } = await import("./src/phone/fs.ts");
    store.clear();
    writeFileSync("/lib/skills.yaml", "settings");
    let lost = 1;
    const saved = [], turns = [];
    await mountDisk("/lib", "/folder", async (cmd, args) => {
      if (cmd === "library_scan") return { files: [], other: [] };
      if (cmd !== "library_apply") throw new Error(cmd);
      turns.push(args.turn);
      if (lost-- > 0) return new Promise(() => {});
      saved.push(...args.ops.map(([path, text]) => path + ": " + text));
      return [];
    }, { local: true, syncing: true });
    const blob = await seal(await keysFrom(raw), await fileId(await keysFrom(raw), "skills/one/notes.md"), "skills/one/notes.md", new TextEncoder().encode("from the Mac"));
    remote = (path, method) => path.startsWith("/sync/blobs/") ? blob
      : method === "GET" ? Response.json({ seq: 0, entries: [], log: "L" })
      : Response.json({ entry: { id: new URL("https://x" + path).pathname.split("/").pop(), seq: 1, version: 1, size: 1, blob: "b" } });
    writeFileSync("/lib/skills/one/notes.md", "first");
    const first = flush().then(() => "saved", (e) => e.message);
    writeFileSync("/lib/skills/two/notes.md", "second");
    const second = saveToDisk().then(() => "saved", (e) => e.message);
    const late = new Promise((r) => setTimeout(() => r("still waiting"), 3000));
    const answers = [await Promise.race([first, late]), await Promise.race([second, late])];
    const synced = await Promise.race([run().then((r) => !!r), late]);
    console.log(JSON.stringify({ answers, synced, saved: saved.slice(-2), inOrder: turns.length > 2 && turns.every((n, i) => !i || n > turns[i - 1]) }));
    process.exit(0);
  `);
  expect(out).toEqual({ answers: ["saved", "saved"], synced: true, saved: ["skills/one/notes.md: first", "skills/two/notes.md: second"], inOrder: true });
});

test("a shared source whose publish went through but was never answered counts as published, and a refusal never does", async () => {
  const out = await phone(String.raw`
    ${FAST}
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, readdirSync, readFileSync as read, rmSync } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-phone-lost-");
    let lose = 0;
    const said = [];
    globalThis.dispatchEvent = (e) => said.push(e.type);
    const place = (name, n) => "items/2026/" + name + "-01M9X00000000000000000000" + n;
    const share = (dest, text) => {
      const stage = fs.mkdtempSync("/lib/.ore/share-");
      writeFileSync(stage + "/doc.md", text);
      fs.renameSync(stage, "/lib/" + dest);
    };
    const save = () => fs.saveToDisk().then(() => "saved", () => "not saved");
    const doc = (dest) => read(disk + "/" + dest + "/doc.md", "utf8");
    try {
      await mountDisk("/lib", disk, async (cmd, args, options) => {
        const answer = (async () => command(disk, cmd, args, args, decodeURIComponent(options?.headers["x-path"] ?? "")))();
        if (cmd !== "library_publish" || lose-- <= 0) return answer;
        await answer.catch(() => {});
        return new Promise(() => {});
      }, { local: true, syncing: true });
      lose = 1;
      share(place("once", 0), "once");
      const once = [await save(), said.length];
      // Both answers lost: the next save finds it published, and stages nothing again.
      lose = 2;
      share(place("twice", 1), "twice");
      const twice = [await save(), await save()];
      const staged = readdirSync(disk + "/.ore").filter((n) => n.startsWith("share-"));
      // Another folder is already there: refused, whether or not the refusal is heard.
      command(disk, "library_apply", { ops: [[place("theirs", 2) + "/doc.md", "theirs", false]] });
      share(place("theirs", 2), "mine");
      const theirs = [await save()];
      lose = 2;
      theirs.push(await save(), await save());
      console.log(JSON.stringify({ once, twice, staged, theirs, docs: [place("once", 0), place("twice", 1), place("theirs", 2)].map(doc) }));
    } finally { rmSync(disk, { recursive: true, force: true }); }
    process.exit(0);
  `);
  expect(out).toEqual({ once: ["saved", 0], twice: ["not saved", "saved"], staged: [], theirs: ["not saved", "not saved", "not saved"], docs: ["once", "twice", "theirs"] });
});

test("a folder's delete that must be tried again never takes a note written there since", async () => {
  const out = await phone(String.raw`
    ${FAST}
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, existsSync as onDisk, readFileSync as read, rmSync as rm } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-phone-order-");
    let lose = 0;
    try {
      command(disk, "library_apply", { ops: [["skills/one/old.md", "old", false]] });
      await mountDisk("/lib", disk, async (cmd, args) => {
        if (cmd === "library_apply" && lose-- > 0) return new Promise(() => {});
        return command(disk, cmd, args, args, "");
      }, { local: true, syncing: true });
      lose = 2;
      fs.rmSync("/lib/skills/one", { recursive: true, force: true });
      // As the failure is said, another save starts, before the one already waiting has run.
      globalThis.dispatchEvent = () => void fs.flush();
      void fs.flush();
      fs.mkdirSync("/lib/skills/one", { recursive: true });
      writeFileSync("/lib/skills/one/notes.md", "new");
      await fs.flush();
      await fs.saveToDisk();
      console.log(JSON.stringify({ note: onDisk(disk + "/skills/one/notes.md") && read(disk + "/skills/one/notes.md", "utf8"), old: onDisk(disk + "/skills/one/old.md") }));
    } finally { rm(disk, { recursive: true, force: true }); }
    process.exit(0);
  `);
  expect(out).toEqual({ note: "new", old: false });
});

test("a folder's delete tried again for a waiting save brings back everything saved there with it", async () => {
  const out = await phone(String.raw`
    import { command } from "./scripts/mock/phone-shell.ts";
    import { mkdtempSync, existsSync as onDisk, rmSync as rm } from "node:fs";
    import { tmpdir } from "node:os";
    const fs = await import("./src/phone/fs.ts");
    const disk = mkdtempSync(tmpdir() + "/ore-phone-restore-");
    try {
      await mountDisk("/lib", disk, async (cmd, args, options) => {
        const path = decodeURIComponent(options?.headers["x-path"] ?? "");
        if (path === "skills/two/picture.png") throw new Error("This picture won't save");
        return command(disk, cmd, args, args, path);
      }, { local: true, syncing: true });
      writeFileSync("/lib/skills/one/old.md", "old");
      await fs.flush();
      // The delete and the note land, then the picture fails: all three are tried again.
      fs.rmSync("/lib/skills/one", { recursive: true, force: true });
      writeFileSync("/lib/skills/one/notes.md", "restored");
      writeFileSync("/lib/skills/two/picture.png", new Uint8Array([1]));
      void fs.flush();
      writeFileSync("/lib/skills/one/other.md", "other");
      await fs.flush();
      console.log(JSON.stringify(["old", "notes", "other"].map((n) => onDisk(disk + "/skills/one/" + n + ".md"))));
    } finally { rm(disk, { recursive: true, force: true }); }
    process.exit(0);
  `);
  expect(out).toEqual([false, true, true]);
});
