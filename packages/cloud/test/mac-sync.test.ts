// Ore Sync on the Mac: `ore sync` on two library folders through a real Ore Cloud server (in this process, on a
// port), each "Mac" with its own key, session and state beside the app's data (ORE_SYNC_HOME).
import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Away, Changed } from "@ore/core/sync/client";
import { folderFiles } from "@ore/core/sync/folder";
import { initLibrary } from "@ore/core/init";
import { openLibrary } from "@ore/core";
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

beforeAll(async () => {
  const { auth, as } = testAuth();
  const handle = makeHandler(auth, undefined, undefined, undefined, store);
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => handle(req) });
  session = await as();
});
afterAll(() => server?.stop(true));

async function mac() {
  const root = mkdtempSync(join(tmpdir(), "ore-sync-lib-"));
  await initLibrary(root);
  const home = mkdtempSync(join(tmpdir(), "ore-sync-home-"));
  writeFileSync(join(home, "cloud-session"), session);
  const ore = async (...args: string[]) => {
    const child = Bun.spawn(["bun", join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], {
      env: { ...process.env, ORE_LIBRARY: root, ORE_SYNC_HOME: home, ORE_CLOUD_URL: `http://127.0.0.1:${server.port}`, ORE_NO_ENRICH: "1" },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err, code] = [await new Response(child.stdout).text(), await new Response(child.stderr).text(), await child.exited];
    if (code) throw new Error(err || out);
    return JSON.parse(out);
  };
  const file = (p: string) => join(root, p);
  return { root, home, ore, file };
}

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
  await initLibrary(root);
  const files = folderFiles(openLibrary(root));
  writeFileSync(join(root, "n.md"), "his newest");
  await expect(files.write("n.md", new TextEncoder().encode("merged"), new TextEncoder().encode("older"))).rejects.toBeInstanceOf(Changed);
  expect(readFileSync(join(root, "n.md"), "utf8")).toBe("his newest");
  await expect(files.remove("n.md", null)).rejects.toBeInstanceOf(Changed);
  await expect(files.write("../escape.md", new Uint8Array(1), null)).rejects.toThrow(/outside the library/);
  await expect(files.write(".ore/x", new Uint8Array(1), null)).rejects.toThrow(/outside the library/);
  expect((await files.list()).some((p) => /^(\.ore|\.git|\.index)\//.test(p))).toBe(false);
});

test("a file iCloud took off the Mac's disk is still listed, and reading it waits for iCloud to bring it back", async () => {
  const root = mkdtempSync(join(tmpdir(), "ore-sync-folder-"));
  await initLibrary(root);
  const files = folderFiles(openLibrary(root));
  mkdirSync(join(root, "items"), { recursive: true });
  writeFileSync(join(root, "items/n.md"), "his note");
  renameSync(join(root, "items/n.md"), join(root, "items/.n.md.icloud"));
  expect(await files.list()).toContain("items/n.md");
  await expect(files.read("items/n.md")).rejects.toBeInstanceOf(Away);
});

test("Turn off then Turn on on the Mac keeps the same code, so the iPhone and the synced library still open", async () => {
  const a = await mac();
  const { code } = await a.ore("sync", "on");
  await a.ore("sync", "off");
  expect(await a.ore("sync", "status")).toEqual({ on: false, signedIn: true });
  expect((await a.ore("sync", "on")).code).toBe(code);
});

test("Ore Sync syncs only the library it was turned on for: a scratch library (a test, a journey) never touches the synced one", async () => {
  libs.clear(); // a library of its own on the server, under a key of its own
  const a = await mac();
  await a.ore("sync", "on");
  writeFileSync(a.file("mine.md"), "his");
  await a.ore("sync");
  // Another library with the same key and session: ORE_LIBRARY pointing elsewhere, as a test run does.
  const other = mkdtempSync(join(tmpdir(), "ore-sync-scratch-"));
  await initLibrary(other);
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
  await expect(a.ore("sync")).rejects.toThrow(/only for the library at/);
});

test("Show code only reads this library’s active key, even if Settings is stale (F-new-sync-code-binding)", async () => {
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
