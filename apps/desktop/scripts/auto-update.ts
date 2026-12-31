#!/usr/bin/env bun
// Keeps Ore on Tyler's Mac and iPhone at the newest master, once every check on it is green (D433, amended 2026-12-29).
//   bun run auto-update install    writes and loads the launchd job (a pass every 5 minutes), and ends a pause
//   bun run auto-update uninstall  stops and removes it
//   bun run auto-update status     what the last pass said
//   bun run auto-update run        one pass: what the job runs
// It decides only when: app:promote and phone:install do the work, with all of their own checks.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { checkMaster, execute, isSlow, masterFrom, underway, type Run } from "./master-checks";
import { installedBuild, isReady } from "./promote";
import { signer } from "./signing";

const LABEL = "com.tylerpoelking.ore.auto-update";
const APP_ID = "com.tylerpoelking.ore";
/** He has stepped away: nobody touched the Mac for three minutes. */
const AWAY_S = 180;
/** A version that failed twice waits for the next merge, instead of closing Ore every five minutes. If the Mac was busy the
 *  last time, which can fail a good one, it gets one more try once the Mac is quiet. */
const TRIES = 2;
/** How many of its own installs can be undone. Each keeps the app it replaced, about 134 MB, and it installs every day. */
const KEEP = 3;

export type Machine = { repo: string; cache: string; applications: string; releases: string; run: Run; sleep: (ms: number) => Promise<void>; now: () => number };
type Memory = { said?: string; unsigned?: { why: string; at: number }; speed?: { sha: string; missed: number; broke: number; ok?: boolean }; failed?: Partial<Record<Device, Record<string, { times: number; busy?: boolean }>>> };
type Device = "Mac" | "iPhone";

/** What each app is built from. A merge of docs or tests alone installs nothing, and has no bench run to go by. */
const APP = ["apps/desktop", "packages/core", "packages/cli", "package.json", "bun.lock", ":!apps/desktop/test", ":!apps/desktop/e2e", ":!packages/*/test"];
const PHONE_APP = [...APP, "apps/phone"];

// Asks an app to quit as its Dock menu does, without the permission prompt an AppleScript "quit" from a background job
// would raise. Ore's pages aren't told, as they are on ⌘Q (F15), but what he types is saved within a second, and he
// has been away for AWAY_S.
const QUIT = `ObjC.import("AppKit"); function run([id]) { const a = $.NSRunningApplication.runningApplicationsWithBundleIdentifier(id); for (let i = 0; i < a.count; i++) a.objectAtIndex(i).terminate; }`;

const DARK = `ObjC.import("CoreGraphics"); $.CGDisplayIsAsleep($.CGMainDisplayID())`;

const answers = (run: Run, cmd: string[], cwd?: string) => {
  try { return run(cmd, { cwd }); } catch { return undefined; }
};

/** Seconds since anyone touched the Mac's keyboard, mouse or trackpad. */
function untouched(run: Run) {
  const ns = run(["ioreg", "-c", "IOHIDSystem", "-r", "-d1"]).match(/"HIDIdleTime" = (\d+)/)?.[1];
  return ns ? Number(ns) / 1e9 : 0;
}

const oreOpen = (run: Run) => run(["lsappinfo", "find", `bundleid=${APP_ID}`]) !== "";

/** Whether an app plays sound or holds the display lit: a lecture leaves the keyboard alone too. Klack, his keyboard
 *  sounds, holds the speakers open all day; another app that plays gets a line of its own (tried on his Mac, 2026-12-29). */
function playing(run: Run) {
  const awake = run(["pmset", "-g", "assertions"]);
  const sounds = [...awake.matchAll(/\(coreaudiod\).*(?:\n\s*Created for PID: (\d+))?/g)];
  return /PreventUserIdleDisplaySleep +[1-9]/.test(awake) || sounds.some(([, pid]) => !pid || !answers(run, ["ps", "-o", "comm=", "-p", pid])?.includes("/Klack.app/"));
}

/** Why Ore can't be replaced now, or null. He can be using the Mac: only an open Ore waits, until he has left it
 *  (Tyler, 2026-12-30: "why cant i be using my mac?"). */
function installWaits(open: boolean, run: Run): string | null {
  if (!open) return null;
  if (untouched(run) < AWAY_S) return "Ore is open";
  return playing(run) ? "Ore is open and something is playing" : null;
}

/** Why the speed check can't run now, or null. It needs a lit, silent Mac with nobody at it (and one that isn't `loaded`). */
function speedWaits(run: Run): string | null {
  if (untouched(run) < AWAY_S) return "the Mac is in use";
  if (/<key>CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(run(["ioreg", "-n", "Root", "-d1", "-a"]))) return "the Mac is locked";
  // A dark display gives the speed check no frames, and lighting it could wake him.
  if (run(["osascript", "-l", "JavaScript", "-e", DARK]) !== "0") return "the display is off";
  if (playing(run)) return "something is playing";
  return null;
}

const loaded = (run: Run) => Number(run(["sysctl", "-n", "vm.loadavg"]).match(/[\d.]+/)?.[0] ?? 99) >= 6;

/** `wasOpen`: Ore was open and he had left it. One he opened since stays open, and the build waits. */
async function install(sha: string, wasOpen: boolean, m: Machine) {
  const { repo, run } = m;
  const open = () => oreOpen(run);
  if (wasOpen) run(["osascript", "-l", "JavaScript", "-e", QUIT, APP_ID]);
  try {
    for (let i = 0; wasOpen && i < 30 && open(); i++) await m.sleep(1000);
    if (open()) throw new Error(wasOpen ? "Ore didn't close." : "Ore was just opened.");
    run(["caffeinate", "-i", "bun", "run", "app:promote", sha], { cwd: repo, live: true });
  } finally {
    if (wasOpen) run(["open", "-g", join(m.applications, "Ore.app")]);
  }
}

/** One pass. Returns what it did or what it waits for, for each device. */
export async function pass(m: Machine): Promise<string> {
  const { repo, cache, run } = m;
  const git = (...args: string[]) => run(["git", ...args], { cwd: repo });
  const commits = (...args: string[]) => git("rev-list", "--first-parent", ...args).split("\n").filter(Boolean);
  const crowded = (...alone: string[]) => answers(run, ["bun", "apps/desktop/scripts/mac-load.ts", "check", ...alone], repo) === undefined && `waiting: ${alone.length ? "a tester is" : "three testers are"} running, or memory is low`;
  /** Why nothing may go on at all. Asked again after a build: he may have rolled back, or begun to use the checkout. */
  const halted = () => {
    if (existsSync(join(m.releases, "paused"))) return "paused: a build was rolled back. `bun run auto-update install` starts it again";
    if (git("branch", "--show-current") !== "master" || git("status", "--porcelain")) return "waiting: ~/Developer/ore isn't a clean master";
    return crowded();
  };
  const no = halted();
  if (no) return no;
  if (answers(run, ["git", "pull", "--ff-only", "--quiet", "origin", "master"], repo) === undefined) return "waiting: couldn't pull master";

  const file = join(cache, "auto-update.json");
  const recall = (): Memory => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});

  /** The newest green commit with an app change this device lacks; nothing when it lacks none. */
  const due = (installed: string, app: string[]) => {
    const work = commits(`${installed}..HEAD`, "--", ...app);
    // A docs merge after the app's counts too: it holds the change, and GitHub may have tested only it.
    return work.length ? green(commits(`${work.at(-1)}^..HEAD`)) : undefined;
  };
  // The newest of all may still be running, or red.
  const green = (newest: string[]) => {
    let why = "";
    const sha = newest.slice(0, 10).find((c) => {
      try { checkMaster(c, run); return true; } catch (e) { why ||= (e as Error).message; }
    });
    return { sha, why: `waiting: ${why}`, newest };
  };
  /** Installs it, unless it failed too often. `inTheWay`: he, or the Mac, had other things to do, which says nothing
   *  about the build. */
  const attempt = async (device: Device, sha: string, work: () => unknown, inTheWay: () => boolean, done = "installed") => {
    const memory = recall();
    const short = sha.slice(0, 9), failed = memory.failed?.[device] ?? {}, was = failed[sha], times = was?.times ?? 0;
    const busy = !!speedWaits(run) || loaded(run);
    if (times - (was?.busy && !busy ? 1 : 0) >= TRIES) return `${short} failed ${times} times, so it waits for the next merge: see the log`;
    try {
      await work();
      return `${done} ${short}`;
    } catch (e) {
      // By commit: one pass can try two. Only the last few can still be due.
      if (!inTheWay()) writeFileSync(file, JSON.stringify({ ...memory, failed: { ...memory.failed, [device]: Object.fromEntries(Object.entries({ ...failed, [sha]: { times: times + 1, busy } }).slice(-10)) } }));
      return `${short} was not ${done}. ${(e as Error).message}`;
    }
  };

  /** Why a build can't be signed now, or nothing. It says nothing about the build, so it waits and doesn't count. */
  const unsigned = () => { try { signer(run); } catch (e) { return (e as Error).message; } };

  let tried = false; // to build or install one, in this pass
  const mac = async () => {
    const { sha: installed } = installedBuild(m.applications, m.releases, run);
    // A build app:promote didn't install doesn't say its age, so only master's newest is surely not older.
    const next = installed ? due(installed, APP) : green([git("rev-parse", "HEAD")]);
    if (!next) return "up to date";
    /** Undefined when GitHub doesn't answer. */
    const going = (c: string) => { try { return underway(c, run); } catch { return undefined; } };
    const ready = (c: string) => isReady(join(cache, "promote"), c);
    // A newer one whose checks are going will be green in minutes: build that, beside them. One already built goes on now.
    const newer = next.newest.slice(0, next.sha ? next.newest.indexOf(next.sha) : 10);
    const soon = next.sha && ready(next.sha) ? undefined : newer.find(going);
    const first = soon ?? next.sha;
    // A locked keychain can put a question on his screen, so it is tried again hourly, not every five minutes.
    const last = recall().unsigned, lately = !!last && m.now() - last.at < 3_600_000;
    const cant = first && !ready(first) ? (lately ? last.why : unsigned()) : undefined;
    if (!lately) writeFileSync(file, JSON.stringify({ ...recall(), unsigned: cant ? { why: cant, at: m.now() } : undefined }));
    if (cant) {
      // Nothing installs until he acts, and he wouldn't look here. Once, not every five minutes.
      if (last?.why !== cant) answers(run, ["osascript", "-e", `display notification "Updates are waiting: Ore couldn't be signed with your Apple certificate. Ask Claude to look." with title "Ore"`]);
      return `waiting: ${cant}`;
    }
    /** Builds it, and waits for checks still going. Returns why it can't go on, or nothing. */
    const holds = async (c: string) => {
      if (!ready(c)) {
        tried = true;
        // Behind whatever he is doing, and Ore can stay open.
        const said = await attempt("Mac", c, () => run(["caffeinate", "-i", "nice", "-n", "10", "bun", "run", "app:prepare", c], { cwd: repo, live: true }), () => !!halted() || !!unsigned(), "built");
        if (!said.startsWith("built")) return said;
      }
      if (c !== soon) return;
      tried = true; // the speed check would hold this one up
      for (let i = 0; i < 60 && going(c) !== false; i++) await m.sleep(20_000);
      try { checkMaster(c, run); } catch (e) { return `waiting: ${(e as Error).message}`; }
    };
    let sha: string | undefined, why = next.why;
    for (const c of [soon, next.sha]) {
      if (!c) continue;
      const no = halted();
      if (no) return no;
      const held = await holds(c);
      if (!held) { sha = c; break; }
      if (ready(c) && going(c) !== false) return held; // building another would throw this one away
      why = held; // the green one before it can still go on
    }
    if (!sha) return why;
    const no = halted();
    if (no) return no;
    if (!installed && masterFrom(sha, run) !== "identical") return "waiting: master moved on, and only its newest can replace a build of unknown age";
    // Asked last: he may have opened Ore, or come back to it.
    const wasOpen = oreOpen(run), busy = installWaits(wasOpen, run);
    if (busy) return `waiting: ${busy}`;
    // An Ore this closed is open again by the time it is asked; one he opened himself refuses the exchange.
    tried = true;
    const said = await attempt("Mac", sha, () => install(sha, wasOpen, m), () => (wasOpen ? untouched(run) < AWAY_S : oreOpen(run)) || !!crowded() || !!unsigned());
    if (said.startsWith("installed")) tidy(m.releases, sha);
    return said;
  };
  const phone = async () => {
    const status = () => answers(run, ["bun", "run", "phone:install", "--status"], repo);
    const isOpen = () => !!status()?.includes("Ore is open on the iPhone");
    const now = status();
    if (!now) return "waiting: it can't be reached";
    if (now.includes("the same number as this checkout")) return "up to date";
    const behind = now.match(/, (\d+) commits behind this checkout/)?.[1];
    if (!behind) return now.split("\n").find((l) => / the phone|The phone/.test(l)) ?? now; // not there, or of some other branch: his to sort out
    const next = due(git("rev-parse", `HEAD~${behind}`), PHONE_APP);
    if (!next) return "up to date";
    if (!next.sha) return next.why;
    // It is built from the checkout as it stands, so nothing unchecked may have come after the green commit.
    if (git("diff", "--name-only", next.sha, "HEAD", "--", ...PHONE_APP)) return "waiting: master's newest is still being checked";
    if (now.includes("Ore is open on the iPhone")) return "waiting: Ore is open there";
    const head = git("rev-parse", "HEAD"), no = halted(); // the Mac's turn may have taken half an hour
    if (no) return no;
    return attempt("iPhone", next.sha, () => {
      run(["bun", "install", "--frozen-lockfile"], { cwd: repo });
      run(["nice", "-n", "10", "bun", "run", "phone:install", "--install-if-closed"], { cwd: repo, live: true });
    }, () => status() === undefined || isOpen() || git("rev-parse", "HEAD") !== head || !!halted());
  };
  /** Times the build now installed, once, when the Mac is quiet. It holds nothing up: a miss is timed again, since a
   *  busy moment can cause one, and the second is a warning that stays until the next build. */
  const speed = async () => {
    const { sha } = installedBuild(m.applications, m.releases, run);
    if (!sha) return;
    const last = recall().speed, seen = last?.sha === sha ? last : { sha, missed: 0, broke: 0 };
    const short = sha.slice(0, 9), slow = `${short} was too slow, twice: see the log`;
    if (seen.missed >= TRIES) return slow;
    if (seen.broke >= TRIES) return `${short} couldn't be timed, twice: see the log`;
    if (seen.ok || tried) return;
    const busy = speedWaits(run) ?? (loaded(run) ? "the Mac is busy" : null);
    if (busy) return `waiting: ${busy}`;
    const full = crowded("--alone");
    if (full) return full;
    const keep = (now: Partial<typeof seen>) => writeFileSync(file, JSON.stringify({ ...recall(), speed: { ...seen, ...now } }));
    try {
      // The display stays lit until the check is over.
      run(["caffeinate", "-di", "bun", "run", "app:speed"], { cwd: repo, live: true });
      keep({ ok: true });
    } catch (e) {
      // Not the load: the check itself leaves some behind.
      if (speedWaits(run) || crowded("--alone")) return "waiting: something interrupted it";
      if (!isSlow(e)) { keep({ broke: seen.broke + 1 }); return `${short} couldn't be timed. ${(e as Error).message}`; }
      keep({ missed: seen.missed + 1 });
      if (seen.missed + 1 < TRIES) return `${short} was too slow, so it is timed once more`;
      answers(run, ["osascript", "-e", `display notification "The newest version missed its speed check twice, so it may feel slower. Ask Claude to look, or to put the last one back." with title "Ore"`]);
      return slow;
    }
  };
  // One that can't be read (a broken Ore.app) doesn't hold up the other.
  const say = <T>(work: () => Promise<T>) => work().catch((e) => `stopped: ${(e as Error).message}`);
  const onMac = await say(mac), onPhone = await say(phone);
  const timed = onMac.startsWith("stopped: ") ? undefined : await say(speed);
  return `Mac: ${onMac}; iPhone: ${onPhone}${timed ? `; speed check: ${timed}` : ""}`;
}

/** Marks this install's way back as the job's own and removes the job's oldest. One from an install by hand has no mark,
 *  and stays until he says otherwise. The mark goes with its folder when a rollback removes it. */
function tidy(releases: string, sha: string) {
  const mark = (name: string) => join(releases, name, "automatic");
  writeFileSync(mark(sha), "");
  const own = readdirSync(releases).filter((name) => existsSync(mark(name))).sort((a, b) => statSync(mark(b)).mtimeMs - statSync(mark(a)).mtimeMs);
  for (const old of own.slice(KEEP)) rmSync(join(releases, old), { recursive: true });
}

if (import.meta.main) {
  const home = homedir(), cache = join(home, "Library/Caches/ore"), releases = join(home, "Library/Application Support/Ore/releases");
  const repo = resolve(import.meta.dir, "../../.."), log = join(cache, "auto-update.log"), file = join(cache, "auto-update.json");
  const plist = join(home, "Library/LaunchAgents", `${LABEL}.plist`), domain = `gui/${process.getuid?.()}`;
  const memory = (): Memory => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
  mkdirSync(cache, { recursive: true });
  const cmd = process.argv[2];
  if (cmd === "run") {
    const said = await pass({ repo, cache, applications: "/Applications", releases, run: execute, sleep: (ms) => Bun.sleep(ms), now: Date.now })
      .catch((e) => `stopped: ${(e as Error).message}`);
    // Only what changed: 288 passes a day would bury the one that failed.
    if (memory().said !== said) console.log(`${new Date().toISOString()} ${said}`);
    writeFileSync(file, JSON.stringify({ ...memory(), said }));
  } else if (cmd === "status") console.log(memory().said ?? "No pass has run yet.");
  else if (cmd === "install") {
    const path = [".bun/bin", ".cargo/bin"].map((d) => join(home, d)).join(":") + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
    writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${process.execPath}</string><string>${join(repo, "apps/desktop/scripts/auto-update.ts")}</string><string>run</string></array>
  <key>WorkingDirectory</key><string>${repo}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${path}</string></dict>
  <key>StartInterval</key><integer>300</integer>
  <key>StandardOutPath</key><string>${log}</string>
  <key>StandardErrorPath</key><string>${log}</string>
</dict>
</plist>
`);
    rmSync(join(releases, "paused"), { force: true });
    answers(execute, ["launchctl", "bootout", `${domain}/${LABEL}`]);
    execute(["launchctl", "enable", `${domain}/${LABEL}`]);
    execute(["launchctl", "bootstrap", domain, plist]);
    console.log(`Automatic installs are on: a pass every 5 minutes, log ${log}`);
  } else if (cmd === "uninstall") {
    answers(execute, ["launchctl", "bootout", `${domain}/${LABEL}`]);
    rmSync(plist, { force: true });
    console.log("Automatic installs are off.");
  } else {
    console.error("Use bun run auto-update install, uninstall, status or run.");
    process.exitCode = 1;
  }
}
