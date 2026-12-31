// Never let these tests talk to launchd, GitHub or a phone.
import { afterAll, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFileSync, symlinkSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pass } from "../scripts/auto-update";
import type { Run } from "../scripts/master-checks";

const home = mkdtempSync(join(tmpdir(), "ore-paused-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));
const bin = join(home, "bin");
mkdirSync(bin);
mkdirSync(join(home, "Library/LaunchAgents"), { recursive: true });
const cache = join(home, "Library/Caches/ore");
mkdirSync(cache, { recursive: true });
for (const file of ["app-built", "phone-built"]) writeFileSync(join(cache, file), "old");
const attempts = join(home, "attempts");
for (const name of ["git", "bun", "xcrun", "launchctl", "memory_pressure", "ps"]) {
  writeFileSync(join(bin, name), `#!/bin/sh
echo "${name} $*" >> "$HOME/attempts"
exit 1
`, { mode: 0o755 });
}
function run(script: string, ...args: string[]) {
  return Bun.spawnSync([process.execPath, resolve(import.meta.dir, script), ...args], {
    cwd: home, env: { PATH: bin, HOME: home, TMPDIR: home, ORE_LIBRARY: join(home, "library"), ORE_SYNC_HOME: join(home, "sync"), ORE_CLOUD_URL: "http://127.0.0.1:9" },
  });
}

/** What `pmset -g assertions` says while an app has the speakers open. */
const SOUND = '   pid 544(coreaudiod): [0x1] 00:40:15 PreventUserIdleSystemSleep named: "x"  \n\tCreated for PID: ';

// D433, amended 2026-12-29: automatic installs, only of a green master, while he uses the Mac too, unless Ore is open (2026-12-30). The iPhone
// can't be reached unless a test says what it runs.
function mac() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "ore-auto-")));
  const at = { cache: join(root, "cache"), applications: join(root, "Applications"), releases: join(root, "releases") };
  const macos = join(at.applications, "Ore.app/Contents/MacOS");
  for (const d of [at.cache, at.releases, macos]) mkdirSync(d, { recursive: true });
  for (const f of ["ore", "ore-cli"]) writeFileSync(join(macos, f), f, { mode: 0o755 });
  const old = "a".repeat(40), sha = "b".repeat(40);
  const is = { newer: [sha], docs: [] as string[], idle: 600, back: false, locked: false, dark: false, playing: "", load: "2.0", open: true, closes: true, red: [] as string[], dirty: "", promote: () => {}, build: () => {}, running: [] as string[], phone: "", phoneNewer: [sha], unchecked: "", phoneInstall: () => {}, crowded: false, testing: false, speed: () => {}, opening: false, moved: false, offline: false, checked: () => {}, signs: true, keychain: "", now: 1e12, tries: 0 };
  const did: string[] = [], built: string[] = [], warned: string[] = [];
  let asked = "";
  const run: Run = (cmd) => {
    const c = cmd.join(" ");
    if (c.startsWith("ioreg -c")) return `"HIDIdleTime" = ${is.idle * 1e9}`;
    if (c.startsWith("ioreg -n")) return is.locked ? "<key>CGSSessionScreenIsLocked</key>\n\t<true/>" : "";
    if (c === "ps -o comm= -p 2070") return "/Applications/Klack.app/Contents/MacOS/Klack";
    if (c === "ps -o comm= -p 2071") return "/Applications/Ore.app/Contents/MacOS/ore";
    if (c.startsWith("pmset")) return `PreventUserIdleDisplaySleep    0\n${is.playing}`;
    if (c.startsWith("sysctl")) return `{ ${is.load} 3.0 3.0 }`;
    if (c === "git branch --show-current") return "master";
    if (c === "git status --porcelain") return is.dirty;
    if (c.startsWith("git pull")) return "";
    if (c === "bun run phone:install --status") {
      if (!is.phone) throw new Error("not reachable");
      return is.phone;
    }
    if (c === "bun install --frozen-lockfile") return "";
    if (c === "nice -n 10 bun run phone:install --install-if-closed") { did.push("phone"); is.phoneInstall(); return ""; }
    if (c === "git rev-parse HEAD~3") return "e".repeat(40);
    if (c.startsWith(`git rev-list --first-parent ${"e".repeat(40)}..HEAD -- apps/desktop `)) { expect(c).toEndWith(" apps/phone"); return is.phoneNewer.join("\n"); }
    if (c.startsWith(`git diff --name-only ${is.phoneNewer[0]} HEAD -- `)) return is.unchecked;
    if (c === "git rev-parse HEAD") return is.docs[0] ?? is.newer[0]!;
    if (c.startsWith(`git rev-list --first-parent ${old}..HEAD -- apps/desktop `)) return is.newer.join("\n");
    if (!is.newer.length && c === `git rev-list --first-parent ${is.phoneNewer.at(-1)}^..HEAD`) return is.phoneNewer.join("\n");
    if (c === `git rev-list --first-parent ${is.newer.at(-1)}^..HEAD`) return [...is.docs, ...is.newer].join("\n");
    if (c.startsWith("bun apps/desktop/scripts/mac-load.ts")) { if (is.crowded || (is.testing && c.endsWith("--alone"))) throw new Error("wait for them"); return ""; }
    if (cmd[0] === "security") return is.signs ? `1) ${"A".repeat(40)} "Apple Development: x"` : "0 valid identities found";
    if (c.startsWith("codesign --force")) is.tries++;
    if (c.startsWith("codesign --force") && is.keychain === "locked") throw new Error(`${c} failed. ETIMEDOUT`);
    if (cmd[0] === "codesign") return "";
    if (c.startsWith("gh api")) return is.moved ? "ahead" : "identical";
    if (c.startsWith("gh run list") && c.includes("status,conclusion")) {
      if (is.offline) throw new Error("HTTP 502");
      const of = cmd[cmd.indexOf("--commit") + 1]!;
      return JSON.stringify([is.running.includes(of) ? { status: "in_progress", conclusion: "" } : { status: "completed", conclusion: is.red.includes(of) ? "failure" : "success" }]);
    }
    if (c.startsWith("gh run list")) { asked = cmd[cmd.indexOf("--commit") + 1]!; if (is.back) is.idle = 1; return JSON.stringify([{ databaseId: c.includes("test.yml") ? 1 : 2 }]); }
    if (c.startsWith("gh run view")) {
      const jobs = (cmd[3] === "1" ? ["test", "test (another day)", ...Array.from({ length: 10 }, (_, i) => `e2e (${i + 1}/10)`)] : ["bench", "stress (mac)", "stress (phone)"]).map((name) => ({ name, status: "completed", conclusion: "success" }));
      return JSON.stringify({ headSha: asked, headBranch: "master", event: "push", status: is.running.includes(asked) ? "in_progress" : "completed", conclusion: is.red.includes(asked) ? "failure" : "success", jobs });
    }
    if (cmd[0] === "lsappinfo") {
      const now = is.open;
      if (is.opening) is.open = true; // he clicks it just after this look
      return now ? "ASN:0x0" : "";
    }
    if (c.includes("CGDisplayIsAsleep")) return is.dark ? "1" : "0";
    if (c.includes("display notification")) { warned.push(c); return ""; }
    if (c === "caffeinate -di bun run app:speed") { did.push("speed"); is.speed(); return ""; }
    if (cmd[0] === "osascript") { did.push("quit"); is.open = !is.closes; return ""; }
    if (c.startsWith("caffeinate -i nice -n 10 bun run app:prepare ")) {
      built.push(cmd.at(-1)!);
      is.build();
      const at = join(root, "cache/promote-prepare", cmd.at(-1)!);
      mkdirSync(at, { recursive: true });
      writeFileSync(join(at, "built"), "");
      return "";
    }
    if (cmd[0] === "caffeinate") {
      did.push(`promote ${cmd.at(-1)}`);
      is.promote();
      mkdirSync(join(at.releases, cmd.at(-1)!), { recursive: true }); // the way back app:promote leaves
      return "";
    }
    if (cmd[0] === "open") { did.push("open"); is.open = true; return ""; }
    throw new Error(`unexpected: ${c}`);
  };
  // The receipt app:promote leaves for the build now installed.
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  mkdirSync(join(at.releases, old));
  writeFileSync(join(at.releases, old, "receipt.json"), JSON.stringify({ sha: old, after: `${hash("ore")}.${hash("ore-cli")}` }));
  return { is, did, built, warned, sha, releases: at.releases, applications: at.applications, go: () => pass({ repo: root, ...at, run, sleep: async (ms) => { if (ms === 20_000) is.checked(); }, now: () => is.now }) };
}

test("automatic installs: an open Ore he has left closes, the checked install runs, and Ore opens again", async () => {
  const { did, sha, go } = mac();
  expect(await go()).toBe(`Mac: installed ${sha.slice(0, 9)}; iPhone: waiting: it can't be reached`);
  expect(did).toEqual(["quit", `promote ${sha}`, "open"]);
});

test("automatic installs: an update that can't be signed waits, warns once, asks hourly and isn't counted as failed", async () => {
  const { is, did, built, warned, sha, go } = mac();
  is.signs = false;
  for (let i = 0; i < 3; i++) {
    expect(await go()).toStartWith("Mac: waiting: This Mac has no valid Apple Development certificate");
    is.crowded = !is.crowded; // a pass that waits for something else in between doesn't make it news again
    await go();
    is.crowded = !is.crowded;
  }
  expect(warned.length).toBe(1);
  is.signs = true;
  is.keychain = "locked";
  is.now += 3_600_000;
  for (let i = 0; i < 3; i++) await go();
  expect(warned.length).toBe(2);
  expect(is.tries).toBe(1);
  expect([...did.filter((d) => d !== "speed"), ...built]).toEqual([]);
  // The keychain locks while the build goes on.
  is.build = () => { is.keychain = "locked"; throw new Error("no identity found"); };
  for (let i = 0; i < 3; i++) { is.keychain = ""; is.now += 3_600_000; await go(); }
  expect(built.length).toBe(3);
  is.keychain = "";
  is.build = () => {};
  expect(await go()).toStartWith(`Mac: installed ${sha.slice(0, 9)}`);
});

test("automatic installs: while the newest merge is red or still running, the newest green one goes on", async () => {
  const { is, did, sha, go } = mac();
  is.newer.unshift("c".repeat(40));
  is.red = ["c".repeat(40)];
  await go();
  expect(did).toContain(`promote ${sha}`);
});

test("automatic installs: an app change GitHub tested only as part of the docs merge after it still goes on", async () => {
  const { is, did, sha, go } = mac();
  is.docs = ["d".repeat(40)];
  is.red = [sha];
  await go();
  expect(did).toContain(`promote ${is.docs[0]}`);
});

test("automatic installs: over a build of unknown age only master's newest goes on, and Ore stays open while that one is red", async () => {
  const { is, did, releases, go } = mac();
  rmSync(join(releases, "a".repeat(40)), { recursive: true });
  is.docs = ["d".repeat(40)];
  is.red = [...is.docs];
  expect(await go()).toContain("has not passed");
  expect(did).toEqual([]);
  is.red = [];
  is.moved = true;
  expect(await go()).toContain("master moved on");
  expect(did).toEqual([]);
  is.moved = false;
  await go();
  expect(did).toContain(`promote ${is.docs[0]}`);
});

test("automatic installs: the last three can be undone, older ones make room, and one made by hand is never removed", async () => {
  const { is, releases, go } = mac();
  const [a, b, c, d, e, f] = [..."abcdef"].map((x) => x.repeat(40)) as [string, string, string, string, string, string];
  const install = async (sha: string) => {
    is.newer = [sha];
    expect(await go()).toStartWith(`Mac: installed ${sha.slice(0, 9)};`);
    await Bun.sleep(5); // the order is the marks' times
  };
  for (const sha of [b, c, d, e]) await install(sha);
  expect(readdirSync(releases).sort()).toEqual([a, c, d, e]);
  // A rollback takes e's folder away: c is then still one of the last three.
  rmSync(join(releases, e), { recursive: true });
  await install(f);
  expect(readdirSync(releases).sort()).toEqual([a, c, d, f]);
});

test("automatic installs: Ore stays closed if it was closed", async () => {
  const { is, did, sha, go } = mac();
  is.open = false;
  await go();
  expect(did).toEqual([`promote ${sha}`]);
});

test("automatic installs: with Ore closed, the update goes on while he uses the Mac, whatever else the Mac is doing", async () => {
  const { is, did, sha, go } = mac();
  Object.assign(is, { open: false, idle: 0, locked: true, dark: true, playing: "PreventUserIdleDisplaySleep    1", load: "14.2", testing: true });
  expect(await go()).toStartWith(`Mac: installed ${sha.slice(0, 9)};`);
  expect(did).toEqual([`promote ${sha}`]);
});

test("automatic installs: an Ore he left open is updated on a locked, dark or busy Mac too", async () => {
  const { is, did, sha, go } = mac();
  Object.assign(is, { locked: true, dark: true, load: "14.2", testing: true });
  await go();
  expect(did).toEqual(["quit", `promote ${sha}`, "open"]);
});

test("automatic installs: nothing closes Ore while he is there, something plays, memory is low, a check is red, or only docs changed", async () => {
  const waits: [string, (is: ReturnType<typeof mac>["is"]) => void][] = [
    ["Ore is open", (is) => (is.idle = 60)],
    ["Ore is open", (is) => (is.back = true)], // he came back while GitHub was asked
    ["playing", (is) => (is.playing = "pid 410(coreaudiod): [0x1] PreventUserIdleSystemSleep")],
    ["playing", (is) => (is.playing = `${SOUND}2070. \n${SOUND}2071. `)],
    ["playing", (is) => (is.playing = "PreventUserIdleDisplaySleep    1")],
    ["memory is low", (is) => (is.crowded = true)],
    ["has not passed", (is) => (is.red = is.newer)],
    ["clean master", (is) => (is.dirty = " M package.json")],
    ["up to date", (is) => { is.newer = []; is.idle = 0; }],
  ];
  for (const [says, set] of waits) {
    const { is, did, go } = mac();
    set(is);
    expect(await go()).toContain(says);
    expect(did.filter((d) => d !== "speed")).toEqual([]);
  }
});

test("automatic installs: a build that fails twice waits for the next merge, and Ore opens again each time", async () => {
  const { is, did, go } = mac();
  is.promote = () => { throw new Error("too slow"); };
  expect(await go()).toContain("too slow");
  await go();
  expect(await go()).toContain("waits for the next merge");
  expect(did.filter((d) => d === "open").length).toBe(2);
  is.newer.unshift("c".repeat(40));
  is.promote = () => {};
  expect(await go()).toStartWith("Mac: installed ccccccccc;");
});

test("automatic installs: coming back while a check runs doesn't count against the build", async () => {
  const { is, go } = mac();
  is.promote = () => { is.idle = 1; throw new Error("Quit Ore before changing builds."); };
  for (let i = 0; i < 3; i++) { is.idle = 600; expect(await go()).toContain("Quit Ore"); }
});

test("automatic installs: a merge is built beside its checks and goes on once they pass; a red one doesn't", async () => {
  for (const red of [false, true]) {
    const { is, did, built, sha, go } = mac();
    const older = "9".repeat(40);
    is.newer = red ? [sha] : [sha, older];
    is.running = [sha];
    is.open = false;
    let looks = 0;
    is.checked = () => { if (++looks === 3) { is.running = []; if (red) is.red = [sha]; } };
    const said = await go();
    expect(looks).toBe(3);
    if (red) expect(said).toContain("has not passed");
    else expect(said).toStartWith("Mac: installed bbbbbbbbb");
    expect([built, did]).toEqual([[sha], red ? [] : [`promote ${sha}`]]);
  }
});

test("automatic installs: a rollback, or work begun in the checkout, while a build waits for its checks stops it", async () => {
  for (const [says, change] of [["paused", (m: ReturnType<typeof mac>) => writeFileSync(join(m.releases, "paused"), "x")], ["clean master", (m: ReturnType<typeof mac>) => { m.is.dirty = " M a"; }]] as const) {
    const m = mac();
    m.is.running = [m.sha];
    m.is.checked = () => { m.is.running = []; change(m); };
    expect(await m.go()).toContain(says);
    expect(m.did).toEqual([]);
  }
});

test("automatic installs: that stops the iPhone's too, which is built from the checkout as it stands", async () => {
  for (const change of [(m: ReturnType<typeof mac>) => writeFileSync(join(m.releases, "paused"), "x"), (m: ReturnType<typeof mac>) => { m.is.dirty = " M a"; }]) {
    const m = mac();
    m.is.phone = "The phone runs build 1122, 3 commits behind this checkout (1125).";
    m.is.running = [m.sha];
    m.is.checked = () => { m.is.running = []; change(m); };
    await m.go();
    expect(m.did).toEqual([]);
  }
});

test("automatic installs: when the newest merge turns out red, the green one before it goes on in the same pass", async () => {
  const { is, did, built, sha, go } = mac();
  const newest = "c".repeat(40);
  is.newer.unshift(newest);
  is.running = [newest];
  is.checked = () => { is.running = []; is.red = [newest]; };
  await go();
  expect(built).toEqual([newest, sha]);
  expect(did).toContain(`promote ${sha}`);
});

test("automatic installs: checks that outlast the wait keep the build made beside them, and Ore isn't closed for an older one", async () => {
  const { is, did, built, go } = mac();
  const newest = "c".repeat(40);
  is.newer.unshift(newest);
  is.running = [newest];
  expect(await go()).toContain("Mac: waiting: ");
  expect([built, did]).toEqual([[newest], []]);
  is.running = [];
  await go();
  expect([built, did]).toEqual([[newest], ["quit", `promote ${newest}`, "open"]]);
});

test("automatic installs: one unanswered question to GitHub doesn't end the wait", async () => {
  const { is, did, sha, go } = mac();
  is.running = [sha];
  let looks = 0;
  is.checked = () => { is.offline = ++looks === 1; if (looks === 2) is.running = []; };
  expect(await go()).toStartWith("Mac: installed");
  expect(did).toContain(`promote ${sha}`);
});

test("automatic installs: once work begins in the checkout, a red merge starts no other build", async () => {
  const { is, built, go } = mac();
  const newest = "c".repeat(40);
  is.newer.unshift(newest);
  is.running = [newest];
  is.checked = () => { is.running = []; is.red = [newest]; is.dirty = " M a"; };
  expect(await go()).toContain("clean master");
  expect(built).toEqual([newest]);
});

test("automatic installs: a newer build's failure doesn't bring back one that failed twice", async () => {
  const { is, built, sha, go } = mac();
  const newest = "c".repeat(40);
  is.build = () => { throw new Error("cargo"); };
  await go(); await go();
  is.newer.unshift(newest);
  is.running = [newest];
  for (let i = 0; i < 3; i++) await go();
  expect(built).toEqual([sha, sha, newest, newest]);
});

test("automatic installs: with Ore open the build is made once and waits, so leaving Ore costs seconds", async () => {
  const { is, did, built, sha, go } = mac();
  is.idle = 0;
  for (let i = 0; i < 3; i++) expect(await go()).toContain("Mac: waiting: Ore is open");
  expect([built, did]).toEqual([[sha], []]);
  is.idle = 600;
  await go();
  expect(did).toEqual(["quit", `promote ${sha}`, "open"]);
});

test("automatic installs: a build that fails twice is left alone, and Ore never closes for it", async () => {
  const { is, did, built, go } = mac();
  is.locked = true;
  is.build = () => { throw new Error("cargo"); };
  expect(await go()).toContain("was not built. cargo");
  await go();
  expect(await go()).toContain("waits for the next merge");
  expect([built.length, did.length]).toEqual([2, 0]);
});

test("automatic installs: opening Ore while a check runs doesn't count against the build", async () => {
  const { is, go } = mac();
  is.promote = () => { is.open = true; throw new Error("Quit Ore before changing builds."); };
  for (let i = 0; i < 3; i++) { is.open = false; is.idle = 0; expect(await go()).toContain("Quit Ore"); }
});

test("speed check: the installed build is timed once, when the Mac is quiet, and Ore stays open", async () => {
  const waits: [string, (is: ReturnType<typeof mac>["is"]) => void][] = [
    ["in use", (is) => (is.idle = 60)],
    ["locked", (is) => (is.locked = true)],
    ["display is off", (is) => (is.dark = true)],
    ["playing", (is) => (is.playing = "PreventUserIdleDisplaySleep    1")],
    ["busy", (is) => (is.load = "14.2")],
    ["tester is running", (is) => (is.testing = true)],
  ];
  for (const [says, set] of waits) {
    const { is, did, go } = mac();
    is.newer = [];
    set(is);
    expect(await go()).toMatch(new RegExp(`speed check: waiting: .*${says}`));
    expect(did).toEqual([]);
  }
  const { is, did, warned, go } = mac();
  is.newer = [];
  await go();
  expect(await go()).not.toContain("speed");
  expect([did, warned]).toEqual([["speed"], []]);
});

test("speed check: a second miss warns him once, says so until the next build, and holds no update back", async () => {
  const { is, did, warned, sha, go } = mac();
  is.newer = [];
  // Coming back covers the window it times: that says nothing about the build.
  is.speed = () => { is.idle = 1; throw new Error("hidden"); };
  for (let i = 0; i < 3; i++) { is.idle = 600; expect(await go()).toContain("interrupted"); }
  is.idle = 600;
  is.speed = () => { throw Object.assign(new Error("slow"), { status: 75 }); };
  expect(await go()).toContain("timed once more");
  expect(warned).toEqual([]);
  expect(await go()).toContain("twice: see the log");
  expect(await go()).toContain("twice: see the log");
  expect(warned.length).toBe(1);
  expect(did.length).toBe(5);
  is.newer = [sha];
  is.red = [sha]; // the warning stays while the next build waits
  expect(await go()).toMatch(/Mac: waiting: .*twice: see the log/);
  is.red = [];
  expect(await go()).toStartWith("Mac: installed");
});

test("speed check: one that breaks off isn't called slow, and isn't tried all night", async () => {
  const { is, did, warned, go } = mac();
  is.newer = [];
  is.speed = () => { throw new Error("the build failed"); };
  for (let i = 0; i < 4; i++) expect(await go()).toContain("couldn't be timed");
  expect([did.length, warned.length]).toEqual([2, 0]);
});

test("speed check: a build is timed while a newer one waits for its checks", async () => {
  const { is, did, sha, go } = mac();
  is.red = [sha];
  await go();
  expect(did).toEqual(["speed"]);
});

test("automatic installs: an Ore he opens as an install starts stays open", async () => {
  const { is, did, go } = mac();
  Object.assign(is, { open: false, idle: 0, opening: true });
  expect(await go()).toContain("Ore was just opened");
  expect(did).toEqual([]);
});

test("automatic installs: a build that failed on a busy Mac gets one more try once it is quiet", async () => {
  const { is, did, go } = mac();
  Object.assign(is, { open: false, load: "14.2" });
  is.promote = () => { throw new Error("timed out"); };
  await go(); await go();
  expect(await go()).toContain("waits for the next merge");
  is.load = "2.0";
  await go();
  expect(await go()).toContain("waits for the next merge");
  expect(did.filter((d) => d.startsWith("promote")).length).toBe(3);
});

test("automatic installs: an Ore that won't close is left alone", async () => {
  const { is, did, go } = mac();
  is.closes = false;
  expect(await go()).toContain("didn't close");
  expect(did).toEqual(["quit", "open"]);
});

test("automatic installs: a rollback pauses them, so the build he removed doesn't come back", async () => {
  const { did, releases, go } = mac();
  writeFileSync(join(releases, "paused"), "x");
  expect(await go()).toContain("paused");
  expect(did).toEqual([]);
});

const BEHIND = "The phone runs build 1122, 3 commits behind this checkout (1125).";

test("automatic installs: his keyboard sounds (Klack) hold the speakers open all day, and don't count as something playing", async () => {
  const { is, did, go } = mac();
  is.playing = `${SOUND}2070. \n\tResources: audio-out BuiltInSpeakerDevice `;
  expect(await go()).toStartWith("Mac: installed");
  expect(did).toContain("open");
});

test("automatic installs: the iPhone gets it too, also while he uses the Mac with Ore open", async () => {
  const { is, did, sha, go } = mac();
  is.idle = 0;
  is.phone = BEHIND;
  expect(await go()).toBe(`Mac: waiting: Ore is open; iPhone: installed ${sha.slice(0, 9)}`);
  expect(did).toEqual(["phone"]);
});

test("automatic installs: the iPhone waits while Ore is open there, and while newer app changes are unchecked", async () => {
  const waits: [string, (is: ReturnType<typeof mac>["is"]) => void][] = [
    ["Ore is open there", (is) => (is.phone += "\nOre is open on the iPhone.")],
    ["still being checked", (is) => (is.unchecked = "apps/phone/ios/Hear.swift")],
    ["has not passed", (is) => (is.red = is.phoneNewer)],
    ["up to date", (is) => (is.phoneNewer = [])],
    ["up to date", (is) => (is.phone = "The phone runs build 1125, the same number as this checkout.")],
    ["ahead of this checkout", (is) => (is.phone = "The phone runs build 1130, ahead of this checkout (1125).")],
  ];
  for (const [says, set] of waits) {
    const { is, did, go } = mac();
    is.newer = [];
    is.locked = true; // no speed check
    is.phone = BEHIND;
    set(is);
    expect(await go()).toContain(says);
    expect(did).toEqual([]);
  }
});

test("automatic installs: a broken Ore on the Mac doesn't hold up the iPhone", async () => {
  const { is, applications, sha, go } = mac();
  is.phone = BEHIND;
  rmSync(join(applications, "Ore.app"), { recursive: true });
  const said = await go();
  expect(said).toStartWith("Mac: stopped: ");
  expect(said).toEndWith(`iPhone: installed ${sha.slice(0, 9)}`);
});

test("automatic installs: a phone build that fails twice waits for the next merge; opening Ore there meanwhile, taking the phone away or a busy Mac doesn't count", async () => {
  const { is, did, go } = mac();
  is.newer = [];
  is.phoneInstall = () => { is.phone += "\nOre is open on the iPhone."; throw new Error("open"); };
  for (let i = 0; i < 3; i++) { is.phone = BEHIND; await go(); }
  is.phoneInstall = () => { is.phone = ""; throw new Error("gone"); };
  for (let i = 0; i < 3; i++) { is.phone = BEHIND; await go(); }
  is.phoneInstall = () => { is.crowded = true; throw new Error("crowded"); };
  for (let i = 0; i < 3; i++) { is.phone = BEHIND; await go(); is.crowded = false; }
  const builds = () => did.filter((d) => d === "phone").length;
  expect(builds()).toBe(9);
  is.phoneInstall = () => { throw new Error("signing"); };
  expect(await go()).toContain("signing");
  await go();
  expect(await go()).toContain("iPhone: bbbbbbbbb failed 2 times");
  expect(builds()).toBe(11);
});

test("a failed Nightly build on master cannot retry the everyday install", () => {
  const repo = join(home, "repo");
  const scripts = join(repo, "apps/desktop/scripts");
  mkdirSync(join(scripts, "mock"), { recursive: true });
  for (const f of ["nightly.ts", "nightly-walk.ts", "mock/sync-env.ts", "mac-load.ts", "build-mac.sh"])
    copyFileSync(resolve(import.meta.dir, "../scripts", f), join(scripts, f));
  for (const dir of ["node_modules", "packages"]) symlinkSync(resolve(import.meta.dir, "../../..", dir), join(repo, dir), "dir");
  mkdirSync(join(repo, ".githooks"));
  writeFileSync(join(repo, ".githooks/post-commit"), 'echo retried > "$HOME/retry"');
  const tools = join(home, "nightly");
  mkdirSync(tools);
  for (const [name, action] of Object.entries({
    memory_pressure: 'echo "System-wide memory free percentage: 80%"', ps: "exit 0", osascript: "exit 0",
    git: 'case "$*" in *--abbrev-ref*) echo master ;; *) echo new ;; esac',
    bun: 'case "$*" in *"tauri build"*) echo "$CARGO_TARGET_DIR $*" > "$HOME/nightly-build"; exit 1 ;; esac',
  })) writeFileSync(join(tools, name), `#!/bin/sh\n${action}\n`, { mode: 0o755 });
  const nightly = () => Bun.spawnSync([process.execPath, join(scripts, "nightly.ts"), "--mac"], {
    cwd: repo, env: { HOME: home, PATH: tools, ORE_LIBRARY: join(home, "lib"), ORE_SYNC_HOME: join(home, "sync"), ORE_CLOUD_URL: "http://127.0.0.1:9" },
  });
  expect(nightly().exitCode).toBe(0);
  expect(readFileSync(join(home, "nightly-build"), "utf8")).toContain("target-nightly run tauri build --features webdriver");
  expect(existsSync(join(home, "retry"))).toBe(false);

  // The build checks both signed executables before the first window. Keep their times in the
  // report even though this test deliberately supplies no actual Mac app to launch.
  writeFileSync(join(tools, "codesign"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  writeFileSync(join(tools, "bun"), '#!/bin/sh\nif [ "$1" = scripts/check-bundle.ts ]; then echo "Checked bundled helper in 1247 ms."; echo "Checked bundled app in 877 ms."; fi\n');
  const report = nightly().stdout.toString();
  expect(report).toContain("Checked bundled helper in 1247 ms.");
  expect(report).toContain("Checked bundled app in 877 ms.");
  expect(existsSync(join(home, "retry"))).toBe(false);
});

test("the phone installer run bare refuses before reaching any device", () => {
  const result = run("../../phone/scripts/install.ts");
  expect(result.exitCode).not.toBe(0);
  expect(result.stderr.toString()).toContain("--install");
  expect(existsSync(attempts)).toBe(false);
});
