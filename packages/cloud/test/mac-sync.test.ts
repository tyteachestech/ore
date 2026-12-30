// Ore Sync on the Mac: `ore sync` on two library folders through a real Ore Cloud server (in this process, on a
// port), each "Mac" with its own key, session and state beside the app's data (ORE_SYNC_HOME).
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Away, Changed } from "@ore/core/sync/client";
import { folderFiles } from "@ore/core/sync/folder";
import { initLibrary } from "@ore/core/init";
import { TYLER_SKILLS } from "@ore/core/skills";
import { openIndex, openLibrary, readReviews, replay } from "@ore/core";
import type { Sync } from "../src/handler.ts";
import { library, syncRoute, type Blobs, type Library } from "../src/library.ts";
import { makeHandler } from "../src/server.ts";
import { sqlite } from "../src/sqlite.ts";
import { testAuth } from "./apple.ts";

const libs = new Map<string, Library>();
const of = (p: string) => {
  if (!libs.has(p)) {
    const map = new Map<string, Uint8Array>();
    const blobs: Blobs = { put: async (n, b) => void map.set(n, b), get: async (n) => map.get(n) ?? null, remove: async (ns) => ns.forEach((n) => map.delete(n)) };
    libs.set(p, library(sqlite(":memory:"), blobs));
  }
  return libs.get(p)!;
};
const store: Sync = { route: (p, req, url) => syncRoute(of(p), req, url), wipe: (p) => of(p).wipe() };
let server: ReturnType<typeof Bun.serve>;
let session = "";
let hold: ((req: Request, answer: Response) => Promise<void>) | undefined;
const homes: string[] = [];
afterEach(() => {
  hold = undefined;
  libs.clear(); // A fresh library per test, even though the server issues one disposable account.
  for (const dir of homes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

beforeAll(async () => {
  const { auth, as } = testAuth();
  const handle = makeHandler(auth, undefined, undefined, undefined, store);
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(req) {
    const answer = await handle(req);
    await hold?.(req, answer);
    return answer;
  } });
  session = await as();
});
afterAll(() => server?.stop(true));

async function mac(device = "mac") {
  const user = realpathSync(mkdtempSync(join(tmpdir(), "ore-sync-test-")));
  homes.push(user);
  const root = join(user, "Ore");
  await initLibrary(root, TYLER_SKILLS);
  const home = join(user, "app");
  mkdirSync(home);
  writeFileSync(join(home, "cloud-session"), session);
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: user, ORE_DEVICE: device, ORE_LIBRARY: root, ORE_SYNC_HOME: home, ORE_CLOUD_URL: `http://127.0.0.1:${server.port}`, ORE_NO_ENRICH: "1", NO_PROXY: "*", no_proxy: "*" };
  const start = (...args: string[]) =>
    Bun.spawn([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], {
      env,
      stdout: "pipe",
      stderr: "pipe",
    });
  const ore = async (...args: string[]) => {
    const child = start(...args);
    const [out, err, code] = [await new Response(child.stdout).text(), await new Response(child.stderr).text(), await child.exited];
    if (code) throw new Error(err || out);
    return JSON.parse(out);
  };
  const file = (p: string) => join(root, p);
  const intoCloud = () => {
    const cloud = join(user, "Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents");
    mkdirSync(join(cloud, ".."), { recursive: true });
    renameSync(root, cloud);
    symlinkSync(cloud, root);
    return cloud;
  };
  return { root, home, ore, file, env, start, intoCloud };
}

// Stop the real CLI after the local server accepted a request, before its response can reach disk.
async function interrupt(device: Awaited<ReturnType<typeof mac>>, match: (req: Request) => boolean, during?: () => Promise<void>) {
  const seen = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  hold = async (req, answer) => {
    if (!answer.ok || !match(req)) return;
    hold = undefined;
    seen.resolve();
    await resume.promise;
  };
  const child = device.start("sync");
  try {
    await Promise.race([seen.promise, child.exited.then(async () => { throw new Error("Transfer finished before interruption: " + await new Response(child.stderr).text()); })]);
    await during?.();
  } finally {
    child.kill("SIGKILL");
    await child.exited;
    resume.resolve();
    hold = undefined;
  }
  expect(child.signalCode).toBe("SIGKILL");
}

// F1639
test("a live transfer keeps the original until it finishes, and a dead owner cannot strand the move", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const cloud = a.intoCloud();
  await interrupt(a, (r) => new URL(r.url).pathname === "/sync/changes", async () => {
    await expect(a.ore("sync", "off")).rejects.toThrow(/busy|in progress/);
    await expect(a.ore("sync", "local", "--confirm")).rejects.toThrow(/busy|in progress/);
    expect(realpathSync(a.root)).toBe(cloud);
  });
  expect((await a.ore("sync", "local", "--confirm")).original).toBe(cloud);
  expect(realpathSync(a.root)).not.toBe(cloud);
  expect((await a.ore("sync")).conflicts).toEqual([]);
}, 30_000);

// F1644
test("a stale transfer never writes through a replaced ~/Ore link or saves that folder’s cursor", async () => {
  const a = await mac();
  const b = await mac();
  const { code } = await a.ore("sync", "on");
  await b.ore("sync", "join", code);
  await b.ore("notes", "--skill", "ai", "--set", "private lesson");
  await b.ore("sync");
  a.intoCloud();
  const { local } = await a.ore("sync", "local", "--confirm");
  const unrelated = await mac();
  hold = async (request) => {
    if (new URL(request.url).pathname !== "/sync/changes") return;
    hold = undefined;
    rmSync(a.root);
    symlinkSync(unrelated.root, a.root);
  };
  await expect(a.ore("sync")).rejects.toThrow(/library.*changed|verified local library/i);
  expect((await unrelated.ore("notes", "--skill", "ai")).text).toBe("");
  expect(existsSync(join(a.home, "sync-state.json"))).toBe(false);
  rmSync(a.root);
  symlinkSync(local, a.root);
  await a.ore("sync");
  expect((await a.ore("notes", "--skill", "ai")).text).toBe("private lesson");
}, 30_000);

test("ore sync: on makes a code, join takes it on the other device, and the library comes across; a note edited on both merges", async () => {
  const a = await mac();
  const b = await mac();
  expect(await a.ore("sync", "status")).toEqual({ on: false, signedIn: true });
  const { code } = await a.ore("sync", "on");
  expect(code).toMatch(/^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/);
  expect((await a.ore("sync", "on")).code).toBe(code);
  mkdirSync(a.file("notes"), { recursive: true });
  writeFileSync(a.file("notes/n.md"), "one\ntwo\nthree");
  const first = await a.ore("sync");
  expect(first.changed).toBe(0);
  await b.ore("sync", "join", code.toLowerCase());
  const pulled = await b.ore("sync");
  expect(pulled.changed).toBeGreaterThan(0);
  expect(readFileSync(b.file("notes/n.md"), "utf8")).toBe("one\ntwo\nthree");
  // Both Macs edit the note while apart.
  writeFileSync(a.file("notes/n.md"), "ONE\ntwo\nthree");
  writeFileSync(b.file("notes/n.md"), "one\ntwo\nTHREE");
  await a.ore("sync");
  expect((await b.ore("sync")).conflicts).toEqual([]);
  await a.ore("sync");
  expect(readFileSync(a.file("notes/n.md"), "utf8")).toBe("ONE\ntwo\nTHREE");
  expect(readFileSync(b.file("notes/n.md"), "utf8")).toBe("ONE\ntwo\nTHREE");
  // The key and the state are beside the app's data, only his to read; nothing of them in the library.
  expect((await Bun.file(join(a.home, "sync-key")).stat()).mode & 0o777).toBe(0o600);
  expect(existsSync(join(a.root, ".ore", "sync-state.json"))).toBe(false);
}, 60_000);

test("ore sync stops at a folder found empty and says how to go on; --put-back brings its files back, --emptied deletes its files on the other device (F2162)", async () => {
  const [a, b] = [await mac("mac-a"), await mac("mac-b")];
  mkdirSync(a.file("items/2026/s"), { recursive: true });
  writeFileSync(a.file("items/2026/s/doc.md"), "# A source\n");
  for (let i = 0; i < 12; i++) writeFileSync(a.file(`cards/c${i}.md`), `question: ${i}\n`);
  const { code } = await a.ore("sync", "on");
  await a.ore("sync");
  await b.ore("sync", "join", code);
  await b.ore("sync");
  renameSync(a.file("cards"), a.file(".ore/cards"));
  mkdirSync(a.file("cards"));
  expect((await a.ore("sync")).emptied).toEqual([{ folder: "cards", count: 12 }]);
  await b.ore("sync");
  expect(existsSync(b.file("cards/c0.md"))).toBe(true);
  for (const wrong of [["--put-back", "Cards"], ["--put-back", ""], ["--put-back", "cards", "--emptied", "cards"]]) await expect(a.ore("sync", ...wrong)).rejects.toThrow("Give --put-back or --emptied");
  renameSync(a.file("items/2026"), a.file(".ore/2026"));
  await expect(a.ore("sync", "--put-back", "cards")).rejects.toThrow("Give all of them at once: items,cards");
  renameSync(a.file(".ore/2026"), a.file("items/2026"));
  expect((await a.ore("sync", "--put-back", "cards")).changed).toBe(12);
  expect(await Bun.file(a.file("cards/c3.md")).text()).toBe("question: 3\n");
  rmSync(a.file("cards"), { recursive: true });
  mkdirSync(a.file("cards"));
  expect((await a.ore("sync", "--emptied", "cards")).emptied).toBeUndefined();
  await b.ore("sync");
  expect(existsSync(b.file("cards/c0.md"))).toBe(false);
  expect((await a.ore("sync", "restore", "--deleted")).restored).toHaveLength(12);
}, 60_000);

test("ore sync says what's wrong in words: off, or not signed in", async () => {
  const a = await mac();
  await expect(a.ore("sync")).rejects.toThrow(/off on this Mac/);
  await a.ore("sync", "on");
  writeFileSync(join(a.home, "cloud-session"), "");
  await expect(a.ore("sync")).rejects.toThrow(/Sign in to Ore Cloud/);
  await expect(a.ore("sync", "join", "nope")).rejects.toThrow(/recovery code/);
});

test("a file the app wrote while sync was merging it is left for the next sync, never overwritten", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-sync-folder-"));
  homes.push(root);
  await initLibrary(root, TYLER_SKILLS);
  const files = folderFiles(openLibrary(root));
  writeFileSync(join(root, "n.md"), "his newest");
  await expect(files.write("n.md", new TextEncoder().encode("merged"), new TextEncoder().encode("older"))).rejects.toBeInstanceOf(Changed);
  expect(readFileSync(join(root, "n.md"), "utf8")).toBe("his newest");
  await expect(files.remove("n.md", null)).rejects.toBeInstanceOf(Changed);
  // A change of the same length is a change too.
  await expect(files.write("n.md", new TextEncoder().encode("merged"), new TextEncoder().encode("his oldest"))).rejects.toBeInstanceOf(Changed);
  await expect(files.remove("n.md", new TextEncoder().encode("his oldest"))).rejects.toBeInstanceOf(Changed);
  expect(readFileSync(join(root, "n.md"), "utf8")).toBe("his newest");
  await expect(files.write("../escape.md", new Uint8Array(1), null)).rejects.toThrow(/outside the library/);
  await expect(files.write(".ore/x", new Uint8Array(1), null)).rejects.toThrow(/outside the library/);
  expect((await files.list()).some((p) => /^(\.ore|\.git|\.index)\//.test(p))).toBe(false);
});

test("a file iCloud took off the Mac's disk is still listed, and reading it waits for iCloud to bring it back", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-sync-folder-"));
  homes.push(root);
  await initLibrary(root, TYLER_SKILLS);
  const files = folderFiles(openLibrary(root));
  mkdirSync(join(root, "items"), { recursive: true });
  writeFileSync(join(root, "items/n.md"), "his note");
  renameSync(join(root, "items/n.md"), join(root, "items/.n.md.icloud"));
  expect(await files.list()).toContain("items/n.md");
  await expect(files.read("items/n.md")).rejects.toBeInstanceOf(Away);
});

test("a write cut off midway (a power cut) leaves no file on the other devices", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-sync-folder-"));
  homes.push(root);
  await initLibrary(root, TYLER_SKILLS);
  mkdirSync(join(root, "items"), { recursive: true });
  writeFileSync(join(root, "items/n.md"), "his note");
  writeFileSync(join(root, "items/.n.md.4242.1798300000000.tmp"), "his no");
  expect((await folderFiles(openLibrary(root)).list()).filter((p) => p.startsWith("items/"))).toEqual(["items/n.md"]);
});

// F1645
test("a linked folder cannot redirect a pulled write or hide a synced child as deleted", async () => {
  const a = await mac();
  const b = await mac();
  const name = "skills/linked/note.md";
  mkdirSync(a.file("skills"));
  const files = folderFiles(openLibrary(a.root), [name]);
  symlinkSync(b.root, a.file("skills/linked"));
  await expect(files.write(name, new TextEncoder().encode("secret"), null)).rejects.toThrow();
  expect(existsSync(b.file("note.md"))).toBe(false);
  expect(await files.list()).toContain(name);
  await expect(files.read(name)).rejects.toBeInstanceOf(Away);
});

test("Turn off then Turn on on the Mac keeps the same code, so the iPhone and the synced library still open", async () => {
  const a = await mac();
  const { code } = await a.ore("sync", "on");
  await a.ore("sync", "off");
  expect(await a.ore("sync", "status")).toEqual({ on: false, signedIn: true });
  expect((await a.ore("sync", "on")).code).toBe(code);
});

// F2137
test("Mac note history opens a saved version whose name starts with a dash", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const note = ["notes", "--skill", "ai"];
  await a.ore(...note, "--set", "first version");
  await a.ore("sync");
  await a.ore(...note, "--set", "keep this");
  await a.ore("sync");
  const state = join(a.home, "sync-state.json");
  const saved = JSON.parse(readFileSync(state, "utf8"));
  const earlier = saved.state.notes[0];
  // Give the real saved bytes two possible server names without waiting for
  // a random ID to start with "-" or "--".
  const remote = a.env.ORE_CLOUD_URL + "/sync/blobs/" + earlier.blob;
  const alias = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(req) {
    if (new URL(req.url).pathname !== "/sync/blobs/" + earlier.blob) return new Response(null, { status: 404 });
    return fetch(remote, { headers: req.headers });
  } });
  try {
    a.env.ORE_CLOUD_URL = "http://127.0.0.1:" + alias.port;
    for (const prefix of ["-r", "--"]) {
      earlier.blob = prefix + "a".repeat(19) + "A";
      writeFileSync(state, JSON.stringify(saved));
      expect(await a.ore("sync", "history", earlier.blob)).toBe("first version");
      expect((await a.ore(...note)).text).toBe("keep this");
    }
    await expect(a.ore("sync", "history", "--typo")).rejects.toThrow(/unknown option/);
  } finally {
    alias.stop(true);
  }
}, 30_000);

test("rejoining the same Mac library keeps newer phone edits and note history (F1722)", async () => {
  const a = await mac(), phone = await mac("iphone");
  const { code } = await a.ore("sync", "on");
  const note = ["notes", "--skill", "ai"];
  await a.ore(...note, "--set", "original");
  await a.ore("sync");
  await a.ore(...note, "--set", "common version");
  await a.ore("sync");
  const history = await a.ore("sync", "history");
  expect(history.notes.length).toBeGreaterThan(0);
  await phone.ore("sync", "join", code);
  await phone.ore("sync");
  await a.ore("sync", "off");
  await phone.ore(...note, "--set", "newer phone edit");
  await phone.ore("sync");
  await a.ore("sync", "join", code.toLowerCase());
  const afterPause = await a.ore("sync", "history");
  await a.ore("sync", "join", code);
  const active = await a.ore("sync", "history");
  const { conflicts } = await a.ore("sync");
  await phone.ore("sync");
  expect({ conflicts, mac: (await a.ore(...note)).text, phone: (await phone.ore(...note)).text })
    .toEqual({ conflicts: [], mac: "newer phone edit", phone: "newer phone edit" });
  expect(afterPause).toEqual(history);
  expect(active).toEqual(history);
}, 30_000);

test("Ore Sync syncs only the library it was turned on for: a scratch library (a test, a journey) never touches the synced one", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  writeFileSync(a.file("mine.md"), "his");
  await a.ore("sync");
  // Another library with the same key and session: ORE_LIBRARY pointing elsewhere, as a test run does.
  const other = mkdtempSync(join(tmpdir(), "ore-sync-scratch-"));
  homes.push(other);
  await initLibrary(other, TYLER_SKILLS);
  const run = (...args: string[]) =>
    Bun.spawn(["bun", join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], {
      env: { ...process.env, ORE_LIBRARY: other, ORE_SYNC_HOME: a.home, ORE_CLOUD_URL: `http://127.0.0.1:${server.port}`, ORE_NO_ENRICH: "1" },
      stdout: "pipe",
      stderr: "pipe",
    });
  const status = run("sync", "status");
  expect(JSON.parse(await new Response(status.stdout).text())).toEqual({ on: false, signedIn: true });
  const sync = run("sync");
  expect(await sync.exited).not.toBe(0);
  expect(await new Response(sync.stderr).text()).toMatch(/only for the library at/);
  expect(existsSync(join(other, "mine.md"))).toBe(false);
  // A stale Settings window on another library can neither print its code nor change its binding.
  const otherCode = (await (await mac()).ore("sync", "on")).code;
  for (const command of [["on"], ["off"], ["code"], ["join", otherCode]]) {
    const wrong = run("sync", ...command);
    expect(await wrong.exited).not.toBe(0);
    expect(await new Response(wrong.stderr).text()).toMatch(/only for the library at/);
  }
  expect(readFileSync(join(a.home, "sync-library"), "utf8")).toBe(a.root);
  expect((await a.ore("sync", "status")).on).toBe(true);
});

test("a key from before libraries were named belongs to the default library (~/Ore) only", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  rmSync(join(a.home, "sync-library"));
  expect((await a.ore("sync", "status")).on).toBe(true);
  a.env.ORE_LIBRARY = (await mac()).root;
  await expect(a.ore("sync")).rejects.toThrow(/only for the library at/);
});

test("Show code only reads this library’s active key, even if Settings is stale (F1638)", async () => {
  const a = await mac();
  const { code } = await a.ore("sync", "on");
  expect((await a.ore("sync", "code")).code === code).toBe(true);
  await a.ore("sync", "off");
  await expect(a.ore("sync", "code")).rejects.toThrow(/off on this Mac/);
  expect((await a.ore("sync", "status")).on).toBe(false);
});

test("unreadable sync history on Mac stays intact and explains the pause (F1304)", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const state = join(a.home, "sync-state.json");
  writeFileSync(state, "{");
  await expect(a.ore("sync", "history")).rejects.toThrow(/Couldn’t read sync history.*paused/);
  expect(readFileSync(state, "utf8")).toBe("{");
});

// Followed here, another library's history says every file it lists was deleted.
test("a sync history of another library is refused, not followed, and stays as it was", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const state = join(a.home, "sync-state.json");
  const other = JSON.stringify({ library: "/elsewhere/Ore", state: { seq: 3, files: {} } });
  writeFileSync(state, other);
  await expect(a.ore("sync")).rejects.toThrow(/belongs to another library/);
  expect(readFileSync(state, "utf8")).toBe(other);
});

// Offline (a lid opened on a train), the Mac's toast read "Ore Sync couldn’t sync: getaddrinfo ENOTFOUND
// api.getore.app", or Bun's "ECONNREFUSED: Unable to connect. Is the computer able to access the url?"
// (F1389). The iPhone's shell already says it in these words.
test("ore sync with no way to Ore Cloud says so in plain words", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const away = Bun.spawn(["bun", join(import.meta.dir, "../../cli/src/ore.ts"), "sync", "--json"], {
    env: { ...process.env, ORE_LIBRARY: a.root, ORE_SYNC_HOME: a.home, ORE_CLOUD_URL: "http://127.0.0.1:9", ORE_NO_ENRICH: "1", NO_PROXY: "*", no_proxy: "*" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = (await new Response(away.stdout).text()) + (await new Response(away.stderr).text());
  expect(await away.exited).not.toBe(0);
  expect(out).toContain("Can’t reach Ore Cloud. Check your connection.");
  expect(out).not.toMatch(/ECONNREFUSED|ENOTFOUND|Unable to connect/);
});

// Two fresh CLI processes and sync homes. Stop one midway through a pull, then kill it after a same-line
// conflict's PUT has committed but before it can see the reply. No test-only shortcuts in the sync protocol.
// F1640
test("two offline libraries keep every rating, highlight, exercise and both edits after interrupted pull and upload", async () => {
  const a = await mac("desktop");
  const b = await mac("phone");
  const { code } = await a.ore("sync", "on");
  const source = await a.ore("snippet", "--text", "Recall a fact before checking your notes.", "--skill", "learning");
  const { writeNewCard } = await import("@ore/core/cards");
  const card = writeNewCard(openLibrary(a.root), {
    item: source.id, kind: "card", skills: ["learning"], topics: [], content_type: "concept",
    question: "What comes before checking?", answer: "Recall.", rubric: [],
  }).meta.id;
  const { path } = await a.ore("notes", source.id, "--set", "Base note");
  await a.ore("sync");
  await b.ore("sync", "join", code);
  let blobs = 0;
  await interrupt(b, (r) => new URL(r.url).pathname.startsWith("/sync/blobs/") && ++blobs === 3);
  await b.ore("sync");
  expect((await b.ore("notes", source.id)).text).toBe("Base note");
  expect((await b.ore("card", "show", card)).answer).toBe("Recall.");

  const cloud = a.intoCloud();
  await a.ore("sync", "local", "--confirm");
  const first = await a.ore("review", card, "--rating", "2", "--confidence", "1", "--answer", "First attempt");
  const undo = await a.ore("review", card, "--rating", "1", "--confidence", "1");
  await a.ore("review", card, "--undo", undo.ts);
  const next = await b.ore("review", card, "--rating", "3", "--confidence", "2", "--answer", "Second attempt");
  const ha = await a.ore("highlight", source.id, "--exact", "Recall", "--intent", "card", "--note", "Desktop highlight");
  const hb = await b.ore("highlight", source.id, "--exact", "a fact", "--intent", "keep", "--note", "Phone highlight");
  const extra = await b.ore("snippet", "--text", "New while offline.");
  await a.ore("card", "set", card, "--question", "What comes first?");
  await a.ore("notes", source.id, "--set", "Desktop edit");
  await b.ore("notes", source.id, "--set", "Phone edit");
  expect(readFileSync(join(cloud, path), "utf8")).toBe("Base note");
  await a.ore("sync");
  const { keysFrom, fromRecoveryCode, fileId } = await import("@ore/core/sync/crypto");
  const noteId = await fileId(await keysFrom(fromRecoveryCode(code)), path);
  await interrupt(b, (r) => r.method === "PUT" && new URL(r.url).pathname === "/sync/files/" + noteId);
  await b.ore("sync");
  await a.ore("sync");
  for (const device of [a, b]) {
    const result = await device.ore("sync");
    expect(result).toEqual({ changed: 0, conflicts: [] });
    expect((await device.ore("show", extra.id)).body).toContain("New while offline.");
    const read = await device.ore("show", source.id);
    expect(read.body).toContain("Recall a fact before checking");
    expect(read.annotations).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: ha.id, note: "Desktop highlight" }),
      expect.objectContaining({ id: hb.id, note: "Phone highlight" }),
    ]));
    expect(read.annotations).toHaveLength(3);
    expect((await device.ore("notes", source.id)).text).toBe("Phone edit");
    await device.ore("reindex");
    const exercise = await device.ore("card", "show", card);
    expect(exercise.question).toBe("What comes first?");
    expect(exercise.history.reviews.map(({ ts, rating }: { ts: string; rating: number }) => ({ ts, rating }))).toEqual([{ ts: first.ts, rating: 2 }, { ts: next.ts, rating: 3 }]);
    const lib = openLibrary(device.root);
    const index = openIndex(lib);
    try {
      const [row] = index.cards();
      const log = readReviews(lib);
      expect(log.map((r) => r.answer)).toEqual(["First attempt", "Second attempt"]);
      expect(row!.fsrs?.reps).toBe(2);
      expect(row!.fsrs).toEqual(replay(log, row!.retention));
    } finally { index.close(); }
  }
  const versions = (await b.ore("sync", "history")).notes;
  const conflict = versions.find((v: { conflict: boolean }) => v.conflict);
  expect(conflict?.path).toBe(path);
  const other = await b.ore("sync", "history", conflict.blob);
  expect(other).toBe("Desktop edit");
  await b.ore("notes", source.id, "--set", "Phone edit\n" + other);
  await b.ore("sync");
  await a.ore("sync");
  expect((await a.ore("notes", source.id)).text).toBe("Phone edit\nDesktop edit");
  expect(readFileSync(join(cloud, path), "utf8")).toBe("Base note");
  const left = folderFiles(openLibrary(a.root));
  const right = folderFiles(openLibrary(b.root));
  const names = (await left.list()).sort();
  expect((await right.list()).sort()).toEqual(names);
  for (const name of names) expect(await left.read(name)).toEqual(await right.read(name));
}, 60_000);

test("a previously synced note missing without a placeholder cannot turn a partial copy into a deletion", async () => {
  const a = await mac();
  await a.ore("sync", "on");
  const { path } = await a.ore("notes", "--skill", "learning", "--set", "still coming");
  await a.ore("sync");
  const original = a.intoCloud();
  rmSync(a.file(path));
  await expect(a.ore("sync", "local", "--confirm")).rejects.toThrow(/notes.md/);
  expect(realpathSync(a.root)).toBe(original);
  writeFileSync(a.file(path), "restored");
  await a.ore("sync", "local", "--confirm");
  expect(readFileSync(a.file(path), "utf8")).toBe("restored");
});

// F1643, F1942
test("offloaded folders preserve every previously synced child and don’t hold back an available note", async () => {
  const a = await mac();
  const b = await mac("phone");
  const { code } = await a.ore("sync", "on");
  await b.ore("sync", "join", code);
  await a.ore("notes", "--skill", "learning", "--set", "unavailable");
  // Its own marker identifies the available note even while a sibling is missing.
  await a.ore("notes", "--skill", "ai", "--set", "before");
  await a.ore("sync");
  await b.ore("sync");
  expect((await b.ore("notes", "--skill", "ai")).text).toBe("before");

  const held = join(a.home, "off-disk");
  renameSync(a.file("skills/learning"), held);
  writeFileSync(a.file("skills/.learning.icloud"), "stand-in");
  // A first note is different. The missing folder could already hold it after a rename.
  await expect(a.ore("notes", "--skill", "teaching", "--set", "first draft")).rejects.toThrow(/learning.*iCloud/);
  expect(existsSync(a.file("skills/teaching"))).toBe(false);
  await a.ore("notes", "--skill", "ai", "--set", "available");
  // No iCloud helper or external tools in this simulated home.
  a.env.PATH = a.home;
  expect((await a.ore("sync")).pending).toBe(true);
  await b.ore("sync");
  expect((await b.ore("notes", "--skill", "ai")).text).toBe("available");
  expect((await b.ore("notes", "--skill", "learning")).text).toBe("unavailable");
  await b.ore("notes", "--skill", "learning", "--set", "the phone’s edit");
  await b.ore("sync");
  expect((await a.ore("sync")).pending).toBe(true);
  expect(existsSync(a.file("skills/learning"))).toBe(false);
  rmSync(a.file("skills/.learning.icloud"));
  renameSync(held, a.file("skills/learning"));
  await a.ore("sync");
  expect((await a.ore("notes", "--skill", "learning")).text).toBe("the phone’s edit");
  await a.ore("notes", "--skill", "teaching", "--set", "first draft");
  await a.ore("sync");
  await b.ore("sync");
  expect((await b.ore("notes", "--skill", "teaching")).text).toBe("first draft");
  expect((await b.ore("notes", "--skill", "ai")).text).toBe("available");
}, 30_000);

test("ore sync restore lists what a sync deleted or replaced and brings it back on both Macs", async () => {
  const a = await mac();
  const b = await mac();
  const { code } = await a.ore("sync", "on");
  mkdirSync(a.file("items/2026/lesson"), { recursive: true });
  writeFileSync(a.file("items/2026/lesson/doc.md"), "the lesson");
  writeFileSync(a.file("items/2026/lesson/notes.md"), "first");
  await a.ore("sync");
  await b.ore("sync", "join", code);
  await b.ore("sync");
  // The other Mac loses the source and edits nothing else; a sync carries the loss here.
  rmSync(b.file("items/2026/lesson"), { recursive: true });
  await b.ore("sync");
  await a.ore("sync");
  expect(existsSync(a.file("items/2026/lesson/doc.md"))).toBe(false);
  const list = await a.ore("sync", "restore");
  expect(list.map((v: { path: string; deleted: boolean }) => [v.path, v.deleted]).sort()).toEqual([["items/2026/lesson/doc.md", true], ["items/2026/lesson/notes.md", true]]);
  const one = list.find((v: { path: string }) => v.path.endsWith("doc.md"));
  expect(await a.ore("sync", "restore", one.blob)).toEqual({ restored: ["items/2026/lesson/doc.md"] });
  expect(readFileSync(a.file("items/2026/lesson/doc.md"), "utf8")).toBe("the lesson");
  expect((await a.ore("sync", "restore", "--deleted")).restored).toEqual(["items/2026/lesson/notes.md"]);
  await a.ore("sync");
  await b.ore("sync");
  expect(readFileSync(b.file("items/2026/lesson/doc.md"), "utf8")).toBe("the lesson");
  expect(readFileSync(b.file("items/2026/lesson/notes.md"), "utf8")).toBe("first");
  expect(await a.ore("sync", "restore", "--deleted")).toEqual({ restored: [] });
});

test("a synced library that was moved, or whose disk isn't there, is never replaced by an empty one whose sync deletes it everywhere (F2372)", async () => {
  const a = await mac();
  const b = await mac("other");
  const { code } = await a.ore("sync", "on");
  mkdirSync(a.file("items/lesson"));
  writeFileSync(a.file("items/lesson/notes.md"), "my lesson");
  await a.ore("sync");
  await b.ore("sync", "join", code);
  await b.ore("sync");
  const notes = () => [a, b].map((m) => existsSync(m.file("items/lesson/notes.md")) && readFileSync(m.file("items/lesson/notes.md"), "utf8"));
  const away = a.root + "-moved";
  renameSync(a.root, away);
  // What the app does when it opens and finds no library, then its next sync.
  const opens = async () => {
    await expect(a.ore("init")).rejects.toThrow(/Your library isn’t at .*Ore Sync is on/);
    await expect(a.ore("sync")).rejects.toThrow(/no library/);
  };
  await opens();
  expect(existsSync(a.root)).toBe(false);
  // ~/Ore links to a folder on a disk that isn't connected, or in iCloud Drive before it is there.
  symlinkSync(join(a.home, "disk"), a.root);
  await opens();
  // The folder is there and nothing is in it yet.
  mkdirSync(join(a.home, "disk"));
  await opens();
  rmSync(a.root);
  renameSync(away, a.root);
  await a.ore("init");
  await a.ore("sync");
  await b.ore("sync");
  expect(notes()).toEqual(["my lesson", "my lesson"]);

  // The same after a first sync that stopped part way: files came, with no place in the log yet.
  const state = join(a.home, "sync-state.json");
  const whole = readFileSync(state, "utf8");
  const part = JSON.parse(whole);
  part.state.seq = 0;
  writeFileSync(state, JSON.stringify(part));
  renameSync(a.root, away);
  await opens();
  renameSync(away, a.root);
  writeFileSync(state, whole);

  // With Ore Sync off he may start again at the same place. Turned on later, the synced library comes back into it.
  await a.ore("sync", "off");
  // A library that couldn't be made (its disk is away) leaves the sync history as it was.
  writeFileSync(a.file("items/lesson/notes.md"), "my lesson, and more");
  renameSync(a.root, away);
  writeFileSync(a.root, "");
  await expect(a.ore("init")).rejects.toThrow();
  rmSync(a.root);
  renameSync(away, a.root);
  await a.ore("sync", "on");
  await a.ore("sync");
  await b.ore("sync");
  expect(notes()).toEqual(["my lesson, and more", "my lesson, and more"]);

  await a.ore("sync", "off");
  renameSync(a.root, away);
  await a.ore("init");
  await a.ore("sync", "on");
  await a.ore("sync");
  await b.ore("sync");
  expect(notes()).toEqual(["my lesson, and more", "my lesson, and more"]);
}, 60_000);
