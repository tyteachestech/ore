// D222's actual path layout inside an isolated home. No system app, Keychain, iCloud or network.
import { afterEach, expect, test } from "bun:test";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { initLibrary } from "../src/init.ts";
import { createItem } from "../src/items.ts";
import { setNotes } from "../src/notes.ts";
import { folderFiles } from "../src/sync/folder.ts";

const homes: string[] = [];
afterEach(() => { for (const h of homes.splice(0)) rmSync(h, { recursive: true, force: true }); });
const cli = join(import.meta.dir, "../../cli/src/ore.ts");
async function mac() {
  const user = realpathSync(mkdtempSync(join(tmpdir(), "ore-local-test-#? copy-")));
  homes.push(user);
  const root = join(user, "Ore");
  const cloud = join(user, "Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents");
  const home = join(user, "app");
  const env = { ...process.env, HOME: user, ORE_LIBRARY: root, ORE_SYNC_HOME: home, ORE_CLOUD_URL: "http://127.0.0.1:9", ORE_NO_ENRICH: "1" };
  const ore = (...args: string[]) => {
    const r = Bun.spawnSync([process.execPath, cli, "sync", ...args, "--json"], { env });
    if (r.exitCode) throw new Error(r.stderr.toString());
    return JSON.parse(r.stdout.toString());
  };
  await initLibrary(root);
  // A Mac where Ore Sync was enabled already, then D222's move into iCloud Drive.
  const { code } = ore("on");
  mkdirSync(join(cloud, ".."), { recursive: true });
  renameSync(root, cloud);
  symlinkSync(cloud, root);
  return { user, root, cloud, home, env, ore, code };
}

test("only a confirmed local move switches ~/Ore, preserving hidden work, the original and the Mac's recovery code", async () => {
  const { root, cloud, ore, code } = await mac();
  mkdirSync(join(cloud, "skills/learning"), { recursive: true });
  const kept = ["skills/learning/.skill", ".ore/session", ".git/HEAD", ".custom-notes", ".index/feeds.json"];
  for (const p of kept.filter((p) => p !== ".git/HEAD")) writeFileSync(join(cloud, p), p);
  const before = kept.map((p) => readFileSync(join(cloud, p)));
  expect(ore("status").folder).toBe("icloud");
  expect(() => ore("local")).toThrow(/confirm/);
  expect(realpathSync(root)).toBe(cloud);
  expect(ore("code").code === code).toBe(true);
  expect(realpathSync(root)).toBe(cloud);

  const result = ore("local", "--confirm");
  const local = realpathSync(root);
  expect(local).not.toBe(cloud);
  expect(result).toMatchObject({ local, original: cloud });
  expect(result.files).toBeGreaterThan(kept.length);
  expect(readlinkSync(join(root, "CLAUDE.md"))).toBe("AGENTS.md");
  expect(kept.map((p) => readFileSync(join(root, p)))).toEqual(before);
  expect(ore("code").code === code).toBe(true);
  writeFileSync(join(root, ".custom-notes"), "newest");
  ore("off");
  expect(ore("status")).toMatchObject({ on: false, folder: "local" });
  expect(ore("local", "--confirm").local).toBe(local);
  expect(readFileSync(join(root, ".custom-notes"), "utf8")).toBe("newest");
  expect(kept.map((p) => readFileSync(join(cloud, p)))).toEqual(before);
  expect((ore("on").code === code)).toBe(true);
});

// F1650
test("iCloud stays the only writer until a new Ore Sync user confirms the move", async () => {
  const { root, cloud, ore, home, env } = await mac();
  rmSync(home, { recursive: true });
  expect(() => { ore("on"); }).toThrow(/local --confirm/);
  env.ORE_LIBRARY = cloud;
  expect(() => { ore("on"); }).toThrow(/iCloud/);
  env.ORE_LIBRARY = root;
  expect(realpathSync(root)).toBe(cloud);
  expect(existsSync(join(home, "sync-key"))).toBe(false);
  ore("local", "--confirm");
  expect(ore("status")).toMatchObject({ on: false, folder: "local" });
  ore("on");
  expect(ore("status")).toMatchObject({ on: true, folder: "local" });
});

// F1651
test("incomplete sync history cannot authorize a Mac switch or be silently replaced", async () => {
  const { root, cloud, ore, home } = await mac();
  const path = join(home, "sync-state.json");
  for (const state of ["null", JSON.stringify({ library: root, state: { seq: 13, files: [] } }), JSON.stringify({ library: root, state: { seq: 1, files: { a: {} } } })]) {
    writeFileSync(path, state);
    expect(() => ore("local", "--confirm")).toThrow(/read sync history/i);
    expect(readFileSync(path, "utf8")).toBe(state);
    expect(realpathSync(root)).toBe(cloud);
  }
});

test("an offloaded file anywhere in the tree or an incomplete source refuses the move before switching", async () => {
  const { root, cloud, ore, user } = await mac();
  const placeholder = join(cloud, ".ore/.my-note.icloud");
  writeFileSync(placeholder, "stand-in");
  expect(() => ore("local", "--confirm")).toThrow(/download/i);
  expect(realpathSync(root)).toBe(cloud);
  expect(existsSync(join(user, "Ore Libraries"))).toBe(false);
  rmSync(placeholder);
  const item = join(cloud, "items/2026/book-01HZX4QK7M2N8P3R5T6V9W0YAB");
  mkdirSync(item, { recursive: true });
  writeFileSync(join(item, "notes.md"), "I need this back");
  expect(() => ore("local", "--confirm")).toThrow(/doc.md/);
  expect(realpathSync(root)).toBe(cloud);
  writeFileSync(join(item, "doc.md"), "---\nid: cut");
  expect(() => ore("local", "--confirm")).toThrow(/doc.md/);
  expect(realpathSync(root)).toBe(cloud);
});

// F1905
test("empty Finder folders survive the move while a missing source still blocks it", async () => {
  const { cloud, root, ore } = await mac();
  const year = "items/2026";
  const empty = join(year, "untitled folder");
  const finder = join(year, "Reading", ".DS_Store");
  mkdirSync(join(cloud, empty), { recursive: true });
  mkdirSync(join(cloud, year, "Reading"));
  writeFileSync(join(cloud, finder), "Finder");
  const source = join(cloud, year, "notes-01HZX4QK7M2N8P3R5T6V9W0YAB");
  mkdirSync(source);
  expect(() => ore("local", "--confirm")).toThrow(/notes-01HZX.*doc.md/);
  expect(realpathSync(root)).toBe(cloud);
  rmSync(source, { recursive: true });
  writeFileSync(join(cloud, empty, "notes.md"), "The original was renamed");
  expect(() => ore("local", "--confirm")).toThrow(/untitled folder.*doc.md/);
  expect(realpathSync(root)).toBe(cloud);
  rmSync(join(cloud, empty, "notes.md"));
  const local = ore("local", "--confirm").local;
  for (const copy of [cloud, local]) {
    expect(existsSync(join(copy, empty))).toBe(true);
    expect(readFileSync(join(copy, finder), "utf8")).toBe("Finder");
  }
});

// F1751
test("a local move refuses missing originals regardless of the words in an advisory", async () => {
  const { cloud, root, ore } = await mac();
  const lib = { root: cloud };
  const item = await createItem(lib, { type: "article", title: "Practice", body: "Recall what happened." });
  await setNotes(lib, item.meta.id, "[The last exercise was cut off](ore:skill/old)");
  expect(() => ore("local", "--confirm")).toThrow(/no kept original/);
  expect(realpathSync(root)).toBe(cloud);
  writeFileSync(join(item.dir, "source.html"), "<p>Recall what happened.</p>");
  expect(ore("local", "--confirm").local).toBe(realpathSync(root));
});

test("a missing disposable index can be rebuilt, and a sync home inside the library is refused", async () => {
  const { root, cloud, home, env, ore } = await mac();
  rmSync(join(cloud, ".index"), { recursive: true });
  env.ORE_SYNC_HOME = join(cloud, ".ore/private");
  expect(() => ore("local", "--confirm")).toThrow(/sync settings.*outside/i);
  expect(realpathSync(root)).toBe(cloud);
  env.ORE_SYNC_HOME = home;
  ore("local", "--confirm");
  expect(existsSync(join(root, ".index/library.sqlite"))).toBe(true);
  expect(existsSync(join(cloud, ".index"))).toBe(false);
});

test("a link out of the library cannot redirect the move's lock files or copy data in from elsewhere", async () => {
  const { root, cloud, ore, user } = await mac();
  const outside = join(user, "outside");
  mkdirSync(outside);
  renameSync(join(cloud, ".ore"), join(cloud, "old"));
  symlinkSync(outside, join(cloud, ".ore"));
  expect(() => ore("local", "--confirm")).toThrow(/\.ore/);
  expect(realpathSync(root)).toBe(cloud);
  expect(existsSync(join(outside, "lock"))).toBe(false);
  rmSync(join(cloud, ".ore"));
  renameSync(join(cloud, "old"), join(cloud, ".ore"));
  symlinkSync(outside, join(cloud, "notes"));
  expect(() => ore("local", "--confirm")).toThrow(/notes/);
  expect(realpathSync(root)).toBe(cloud);
  rmSync(root);
  symlinkSync(outside, root);
  expect(() => ore("local", "--confirm")).toThrow(/iCloud Drive folder/);
  expect(realpathSync(root)).toBe(outside);
});

// Bun treats # and ? in an absolute preload path as URL delimiters. Keep the probes independent of TMPDIR.
const probeModule = (lines: string[]) => "data:text/javascript;base64," + Buffer.from(lines.join("\n")).toString("base64");

// Stop or alter a real copy at the OS boundary. The command, file reads, hashing, writes and rename all run.
function fault(device: Awaited<ReturnType<typeof mac>>, kind: "stop" | "prepared" | "switched" | "receipt" | "edit" | "corrupt" | "added" | "retarget" | "late-source" | "late-copy") {
  const preload = probeModule([
    'import { mock } from "bun:test";',
    'import fs from "node:fs";',
    'const { copyFileSync, renameSync } = fs;',
    'const kind = ' + JSON.stringify(kind) + ';',
    'mock.module("node:fs", () => ({ ...fs, default: fs,',
    '  copyFileSync(from, to, flags) {',
    '    copyFileSync(from, to, flags);',
    '    if (!from.endsWith("/.secret-lesson")) return;',
    '    if (kind === "stop") process.kill(process.pid, "SIGKILL");',
    '    if (kind === "edit") fs.writeFileSync(from, "B");',
    '    if (kind === "corrupt") fs.writeFileSync(to, "X");',
    '    if (kind === "added") fs.writeFileSync(from + "-new", "new");',
    '    if (kind === "retarget") { fs.unlinkSync(process.env.ORE_LIBRARY); fs.writeFileSync(process.env.ORE_LIBRARY, "leave this alone"); }',
    '  },',
    '  renameSync(from, to) {',
    '    if (kind === "receipt" && to.endsWith("/sync-local.json") && !JSON.parse(fs.readFileSync(from, "utf8")).before) throw new Error("Disk full");',
    '    renameSync(from, to);',
    '    if (to.endsWith("/sync-local.json")) {',
    '      if (kind === "prepared") process.kill(process.pid, "SIGKILL");',
    '      if (kind === "late-source") fs.writeFileSync(process.env.ORE_LIBRARY + "/.secret-lesson", "B");',
    '      if (kind === "late-copy") fs.writeFileSync(JSON.parse(fs.readFileSync(to, "utf8")).local + "/.secret-lesson", "X");',
    '    }',
    '    if (to === process.env.ORE_LIBRARY && kind === "switched") process.kill(process.pid, "SIGKILL");',
    '  },',
    '}));',
  ]);
  return Bun.spawnSync([process.execPath, "--preload", preload, cli, "sync", "local", "--confirm", "--json"], { env: device.env });
}

// F1750
test("a committed local move succeeds even when shortening its receipt fails", async () => {
  const device = await mac();
  const { root, cloud, ore, home } = device;
  const result = fault(device, "receipt");
  const selected = realpathSync(root);
  expect(selected).not.toBe(cloud);
  expect(JSON.parse(readFileSync(join(home, "sync-local.json"), "utf8"))).toMatchObject({ local: selected, pending: expect.any(String) });
  expect(ore("status").folder).toBe("local");
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toMatchObject({ local: selected, original: cloud });
  writeFileSync(join(root, ".fresh"), "local");
  expect(fault(device, "receipt").exitCode).toBe(0);
  expect(ore("local", "--confirm").local).toBe(selected);
  expect(readFileSync(join(root, ".fresh"), "utf8")).toBe("local");
  expect(existsSync(join(cloud, ".fresh"))).toBe(false);
});

test("real process death on either side of the link swap always leaves one whole library, and retry keeps newer edits", async () => {
  const device = await mac();
  const { root, cloud, ore } = device;
  const note = join(root, ".secret-lesson");
  writeFileSync(note, "A");
  expect(fault(device, "stop").signalCode).toBe("SIGKILL");
  expect(realpathSync(root)).toBe(cloud);
  expect(fault(device, "prepared").signalCode).toBe("SIGKILL");
  expect(ore("status").folder).toBe("icloud");
  writeFileSync(note, "after the interruption");
  expect(fault(device, "switched").signalCode).toBe("SIGKILL");
  const selected = realpathSync(root);
  expect(selected).not.toBe(cloud);
  expect(readFileSync(note, "utf8")).toBe("after the interruption");
  writeFileSync(note, "latest");
  expect(ore("local", "--confirm").local).toBe(selected);
  expect(readFileSync(note, "utf8")).toBe("latest");
  expect(readFileSync(join(cloud, ".secret-lesson"), "utf8")).toBe("after the interruption");
});

// F1647
test("a last edit after verification of either tree still blocks the switch and retry keeps the original", async () => {
  for (const kind of ["late-source", "late-copy"] as const) {
    const device = await mac();
    const { root, cloud, ore } = device;
    writeFileSync(join(root, ".secret-lesson"), "A");
    expect(fault(device, kind).stderr.toString()).toMatch(/changed|verify/);
    expect(realpathSync(root)).toBe(cloud);
    ore("local", "--confirm");
    expect(readFileSync(join(root, ".secret-lesson"), "utf8")).toBe(kind === "late-source" ? "B" : "A");
  }
}, 30_000);

// F1652
test("an abandoned staging folder cannot be selected later by replacing the active link", async () => {
  const device = await mac();
  const { root, cloud, ore, home } = device;
  writeFileSync(join(root, ".secret-lesson"), "A");
  expect(fault(device, "prepared").signalCode).toBe("SIGKILL");
  const pending = JSON.parse(readFileSync(join(home, "sync-local.json"), "utf8"));
  writeFileSync(join(cloud, ".secret-lesson"), "newer");
  renameSync(root, root + "-saved");
  symlinkSync(pending.local, root);
  expect(() => { ore("code"); }).toThrow(/verified local library/);
  renameSync(root + "-saved", root);
  ore("local", "--confirm");
  expect(readFileSync(join(root, ".secret-lesson"), "utf8")).toBe("newer");
});

test("a changed source, new entry, bad copy or replaced ~/Ore all prevent the switch", async () => {
  for (const kind of ["edit", "added", "corrupt", "retarget"] as const) {
    const device = await mac();
    const { root, cloud } = device;
    writeFileSync(join(root, ".secret-lesson"), "A");
    const r = fault(device, kind);
    expect(r.exitCode).not.toBe(0);
    expect(r.stderr.toString()).toMatch(/changed|verify/);
    if (kind === "retarget") expect(readFileSync(root, "utf8")).toBe("leave this alone");
    else expect(realpathSync(root)).toBe(cloud);
    expect(readFileSync(join(cloud, ".secret-lesson"), "utf8")).toBe(kind === "edit" ? "B" : "A");
  }
});

test("a moved library cannot silently sync a stale iCloud link, a lookalike copy or a replacement folder", async () => {
  const { root, cloud, user, ore } = await mac();
  const { local } = ore("local", "--confirm");
  const other = join(user, "Ore Libraries/Mac-unverified");
  mkdirSync(other);
  for (const target of [cloud, other]) {
    rmSync(root);
    symlinkSync(target, root);
    expect(() => { ore("code"); }).toThrow(/verified local library/);
    expect(() => ore("local", "--confirm")).toThrow(/verified local library/);
  }
  rmSync(root);
  symlinkSync(local, root);
  expect(ore("status").folder).toBe("local");
  renameSync(local, local + "-moved");
  mkdirSync(local);
  expect(() => ore("status")).toThrow(/verified local library/);
});

// F1642
test("sync can read a library while Git reorganizes local history but a move must verify it all", async () => {
  const { cloud, root, ore } = await mac();
  writeFileSync(join(cloud, "items/saved.md"), "Saved");
  const unavailable = /iCloud downloads|EACCES|permission/i;
  // A deterministic traversal error stands in for Git removing object directories under find.
  // Only the three local trees at the root are private. A nested .index is ordinary content.
  for (const rel of [".git/objects", ".ore/logs", ".index", "items/.index"]) {
    const dir = join(cloud, rel);
    mkdirSync(dir, { recursive: true });
    const mode = statSync(dir).mode & 0o777;
    chmodSync(dir, 0);
    try {
      if (rel === "items/.index" && process.getuid?.() !== 0) {
        await expect(async () => folderFiles({ root }).list()).toThrow(unavailable);
        continue;
      }
      expect(await folderFiles({ root }).list()).toContain("items/saved.md");
      if (rel === ".git/objects" && process.getuid?.() !== 0) {
        expect(() => ore("local", "--confirm")).toThrow(unavailable);
        expect(realpathSync(root)).toBe(cloud);
      }
    } finally {
      chmodSync(dir, mode);
    }
  }
});

// F1641
test("the Mac’s ordinary-name dataless files and directories are unavailable to sync and cannot be switched", async () => {
  const { root, cloud, env } = await mac();
  const file = join(cloud, "items/photo.bin");
  writeFileSync(file, "local placeholder");
  // The native process boundary only. This result models Darwin st_flags without asking iCloud for a file.
  const probe = probeModule([
    'Object.defineProperty(process, "platform", { value: "darwin" });',
    'const real = Bun.spawnSync;',
    'Bun.spawnSync = (cmd, ...args) => Array.isArray(cmd) && cmd[0] === "/usr/bin/find" && cmd.includes("+dataless")',
    '  ? { exitCode: 0, stdout: Buffer.from(' + JSON.stringify(file + "\0" + join(cloud, "cards") + "\0") + ') } : real(cmd, ...args);',
  ]);
  const script = [
    'import { folderFiles } from ' + JSON.stringify(join(import.meta.dir, "../src/sync/folder.ts")) + ';',
    'const files = folderFiles({ root: process.env.ORE_LIBRARY }, ["cards/prior.md"]);',
    'const list = await files.list();',
    'const unavailable = async (p) => files.read(p).then(() => false, (e) => e.constructor.name === "Away");',
    'console.log(JSON.stringify([list.includes("cards/prior.md"), await unavailable("items/photo.bin"), await unavailable("cards/prior.md")]));',
  ].join("\n");
  const check = Bun.spawnSync([process.execPath, "--preload", probe, "-e", script], { env });
  expect(check.stderr.toString()).toBe("");
  expect(JSON.parse(check.stdout.toString())).toEqual([true, true, true]);
  const move = Bun.spawnSync([process.execPath, "--preload", probe, cli, "sync", "local", "--confirm"], { env });
  expect(move.stderr.toString()).toMatch(/Download Now/);
  expect(realpathSync(root)).toBe(cloud);
});

// F1646
test("a CLI watch on the previous folder ends after another command switches the link", async () => {
  const { env, ore, user } = await mac();
  const signal = join(user, "watch-started");
  const preload = probeModule([
    'import { mock } from "bun:test";',
    'import fs from "node:fs";',
    'const { watch } = fs;',
    'mock.module("node:fs", () => ({ ...fs, default: fs, watch(...args) {',
    '  const watcher = watch(...args);',
    '  fs.writeFileSync(' + JSON.stringify(signal) + ', "watching");',
    '  return watcher;',
    '} }));',
  ]);
  const child = Bun.spawn([process.execPath, "--preload", preload, cli, "sync", "watch"], { env, stdout: "pipe", stderr: "pipe" });
  try {
    const by = Date.now() + 8_000;
    while (!existsSync(signal) && child.exitCode === null && Date.now() < by) await Bun.sleep(20);
    expect(existsSync(signal)).toBe(true);
    ore("local", "--confirm");
    expect(await Promise.race([child.exited, Bun.sleep(5000).then(() => "still on iCloud")])).toBe(0);
  } finally {
    if (child.exitCode === null) child.kill();
    await child.exited;
  }
}, 20_000);

// F2171
test("after the move the old iCloud folder is closed: opening it names where the library lives now, and it opens again only if that copy is gone", async () => {
  const { root, cloud, ore, env } = await mac();
  ore("local", "--confirm");
  const local = realpathSync(root);
  expect(JSON.parse(readFileSync(join(cloud, ".ore/retired.json"), "utf8")).movedTo).toBe(local);
  expect(existsSync(join(local, ".ore/retired.json"))).toBe(false);
  const open = (library: string) => Bun.spawnSync([process.execPath, cli, "doctor", "--json"], { env: { ...env, ORE_LIBRARY: library } });
  const refused = open(cloud);
  expect(refused.exitCode).not.toBe(0);
  expect(refused.stderr.toString()).toContain(local);
  expect(open(root).exitCode).toBe(0);
  // A Mac moved by an older Ore has no mark yet: the next look at its sync puts it there.
  rmSync(join(cloud, ".ore/retired.json"));
  expect(open(cloud).exitCode).toBe(0);
  expect(ore("local", "--confirm").local).toBe(local);
  expect(open(cloud).exitCode).not.toBe(0);
  // The mark never locks him out of the only copy left.
  renameSync(local, local + "-gone");
  expect(open(cloud).exitCode).toBe(0);
});

// F2166
test("a library restored to the same place (Time Machine, a new Mac) is still the verified one, and an empty folder there is not", async () => {
  const { home, ore, code } = await mac();
  const { local } = ore("local", "--confirm");
  const restore = () => {
    cpSync(local, local + "-restored", { recursive: true, verbatimSymlinks: true });
    rmSync(local, { recursive: true });
    renameSync(local + "-restored", local);
  };
  restore();
  expect(ore("status").folder).toBe("local");
  expect(ore("code").code === code).toBe(true);
  // A Mac moved by an older Ore has no id yet: the next move or sync gives it one while the old proof still holds.
  const receipt = join(home, "sync-local.json");
  const { id, ...old } = JSON.parse(readFileSync(receipt, "utf8"));
  expect(typeof id).toBe("string");
  rmSync(join(local, ".ore/library-id"));
  writeFileSync(receipt, JSON.stringify({ ...old, directory: identityOf(local) }));
  expect(ore("local", "--confirm").local).toBe(local);
  restore();
  expect(ore("status").folder).toBe("local");
  // The id alone is no proof anywhere else, and a folder without it is not the library.
  rmSync(join(local, ".ore/library-id"));
  expect(() => ore("status")).toThrow(/verified local library/);
});
// F-new-sync-stops-after-restart. His Mac, 2026-12-18: moved out of iCloud before the move wrote an id (F2166), restarted, never synced again.
test("a Mac's restart, which gives its disk another number, never stops Ore Sync on a library moved before it had an id (F-new-sync-stops-after-restart)", async () => {
  const { home, root, ore } = await mac();
  const { local } = ore("local", "--confirm");
  const receipt = join(home, "sync-local.json");
  const [dev, ino, born] = identityOf(local).split(":");
  const moved = (directory: string) => writeFileSync(receipt, JSON.stringify({ local, directory }));
  rmSync(join(local, ".ore/library-id"));
  moved([BigInt(dev!) + 4n, ino, born].join(":"));
  expect(ore("status").folder).toBe("local");
  // An ordinary sync, even one that can't reach the server, gives it its id.
  writeFileSync(join(home, "cloud-session"), "a session");
  expect(() => ore()).toThrow(/Can’t reach Ore Cloud/);
  expect(readFileSync(join(local, ".ore/library-id"), "utf8")).toBe(JSON.parse(readFileSync(receipt, "utf8")).id);
  // A library with another id is another library, whatever its numbers say.
  const settled = readFileSync(receipt, "utf8");
  writeFileSync(join(local, ".ore/library-id"), "another library");
  expect(() => ore("status")).toThrow(/verified local library/);
  writeFileSync(join(local, ".ore/library-id"), JSON.parse(settled).id);
  // An id lost from the folder comes back as the same one, so a receipt that can't be written still agrees.
  for (const lose of [() => rmSync(join(local, ".ore/library-id")), () => writeFileSync(join(local, ".ore/library-id"), "")]) {
    lose();
    expect(() => ore()).toThrow(/Can’t reach Ore Cloud/);
    expect(readFileSync(join(local, ".ore/library-id"), "utf8")).toBe(JSON.parse(settled).id);
  }
  // Both empty, as an older Ore could leave them: a new one.
  writeFileSync(join(local, ".ore/library-id"), "");
  writeFileSync(receipt, JSON.stringify({ ...JSON.parse(settled), id: "" }));
  expect(() => ore()).toThrow(/Can’t reach Ore Cloud/);
  expect(readFileSync(join(local, ".ore/library-id"), "utf8")).toMatch(/^[\da-f-]{36}$/);
  writeFileSync(receipt, settled);
  writeFileSync(join(local, ".ore/library-id"), JSON.parse(settled).id);
  // One that is a link, or can't be read, is no proof and is never written over.
  renameSync(join(local, ".ore/library-id"), join(home, "its-id"));
  for (const put of [() => symlinkSync(join(home, "its-id"), join(local, ".ore/library-id")), () => mkdirSync(join(local, ".ore/library-id"))]) {
    put();
    expect(() => ore("status")).toThrow(/verified local library/);
    rmSync(join(local, ".ore/library-id"), { recursive: true });
  }
  renameSync(join(home, "its-id"), join(local, ".ore/library-id"));
  // A crash just after the switch: the next sync finishes the move, id and all.
  rmSync(join(local, ".ore/library-id"));
  writeFileSync(receipt, JSON.stringify({ before: "1:2:3", pending: identityOf(root), local, directory: identityOf(local) }));
  expect(() => ore()).toThrow(/Can’t reach Ore Cloud/);
  expect(JSON.parse(readFileSync(receipt, "utf8"))).toEqual({ local, directory: identityOf(local), id: readFileSync(join(local, ".ore/library-id"), "utf8") });
  // An .ore that points out of the library is never written through.
  rmSync(join(local, ".ore/library-id"));
  renameSync(join(local, ".ore"), join(home, "elsewhere"));
  symlinkSync(join(home, "elsewhere"), join(local, ".ore"));
  moved(identityOf(local));
  expect(() => ore()).toThrow();
  expect(existsSync(join(home, "elsewhere/library-id"))).toBe(false);
  rmSync(join(local, ".ore"));
  renameSync(join(home, "elsewhere"), join(local, ".ore"));
  // Another folder at the same place is still refused, whatever its disk.
  moved([dev, BigInt(ino!) + 1n, born].join(":"));
  expect(() => ore("status")).toThrow(/verified local library/);
  moved([dev, ino, BigInt(born!) + 1n].join(":"));
  expect(() => ore("status")).toThrow(/verified local library/);
  // With Ore Sync off there is no sync to refuse: turning it on says it, not every launch.
  renameSync(join(home, "sync-key"), join(home, "sync-key-off"));
  expect(ore("status").on).toBe(false);
  expect(() => ore("on")).toThrow(/verified local library/);
});
function identityOf(path: string) {
  const s = lstatSync(path, { bigint: true });
  return [s.dev, s.ino, s.birthtimeNs].join(":");
}
