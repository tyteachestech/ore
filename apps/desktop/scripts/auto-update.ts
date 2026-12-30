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
import { checkMaster, execute, type Run } from "./master-checks";
import { installedBuild } from "./promote";

const LABEL = "com.tylerpoelking.ore.auto-update";
const APP_ID = "com.tylerpoelking.ore";
/** He has stepped away: nobody touched the Mac for three minutes. */
const AWAY_S = 180;
/** A version that failed twice waits for the next merge, instead of closing Ore every five minutes. */
const TRIES = 2;
/** How many of its own installs can be undone. Each keeps the app it replaced, about 134 MB, and it installs every day. */
const KEEP = 3;

export type Machine = { repo: string; cache: string; applications: string; releases: string; run: Run; sleep: (ms: number) => Promise<void> };
type Memory = { said?: string; failed?: Partial<Record<Device, { sha: string; times: number }>> };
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

/** Why the Mac can't take a build now, or null. The speed check needs a lit, quiet screen, and Ore has to close. */
function macWaits(run: Run): string | null {
  if (/<key>CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(run(["ioreg", "-n", "Root", "-d1", "-a"]))) return "the Mac is locked";
  // A dark display gives the speed check no frames, and lighting it could wake him.
  if (run(["osascript", "-l", "JavaScript", "-e", DARK]) !== "0") return "the display is off";
  // A lecture playing leaves the keyboard alone too. Klack, his keyboard sounds, holds the speakers open all day;
  // another app that plays gets a line of its own (tried on his Mac, 2026-12-29).
  const awake = run(["pmset", "-g", "assertions"]);
  const sounds = [...awake.matchAll(/\(coreaudiod\).*(?:\n\s*Created for PID: (\d+))?/g)];
  if (/PreventUserIdleDisplaySleep +[1-9]/.test(awake) || sounds.some(([, pid]) => !pid || !answers(run, ["ps", "-o", "comm=", "-p", pid])?.includes("/Klack.app/"))) return "something is playing";
  if (Number(run(["sysctl", "-n", "vm.loadavg"]).match(/[\d.]+/)?.[0] ?? 99) >= 6) return "the Mac is busy";
  return null;
}

async function install(sha: string, m: Machine) {
  const { repo, run } = m;
  const open = () => run(["lsappinfo", "find", `bundleid=${APP_ID}`]) !== "";
  const wasOpen = open();
  if (wasOpen) run(["osascript", "-l", "JavaScript", "-e", QUIT, APP_ID]);
  try {
    for (let i = 0; i < 30 && open(); i++) await m.sleep(1000);
    if (open()) throw new Error("Ore didn't close.");
    // The display stays lit until the check is over.
    run(["caffeinate", "-di", "bun", "run", "app:promote", sha], { cwd: repo, live: true });
  } finally {
    if (wasOpen) run(["open", "-g", join(m.applications, "Ore.app")]);
  }
}

/** One pass. Returns what it did or what it waits for, for each device. */
export async function pass(m: Machine): Promise<string> {
  const { repo, cache, run } = m;
  const git = (...args: string[]) => run(["git", ...args], { cwd: repo });
  const commits = (...args: string[]) => git("rev-list", "--first-parent", ...args).split("\n").filter(Boolean);
  if (existsSync(join(m.releases, "paused"))) return "paused: a build was rolled back. `bun run auto-update install` starts it again";
  // The iPhone's too: its build takes the whole Mac for minutes.
  if (untouched(run) < AWAY_S) return "waiting: the Mac is in use";
  if (git("branch", "--show-current") !== "master" || git("status", "--porcelain")) return "waiting: ~/Developer/ore isn't a clean master";
  const crowded = () => answers(run, ["bun", "apps/desktop/scripts/mac-load.ts", "check", "--alone"], repo) === undefined && "waiting: a tester is running, or memory is low";
  const full = crowded();
  if (full) return full;
  if (answers(run, ["git", "pull", "--ff-only", "--quiet", "origin", "master"], repo) === undefined) return "waiting: couldn't pull master";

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
    return { sha, why: `waiting: ${why}` };
  };
  /** Installs it, unless it failed too often. `inTheWay`: he, or the Mac, had other things to do, which says nothing
   *  about the build. */
  const attempt = async (device: Device, sha: string, work: () => unknown, inTheWay: () => boolean) => {
    const file = join(cache, "auto-update.json");
    const memory: Memory = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    const short = sha.slice(0, 9), was = memory.failed?.[device], times = was?.sha === sha ? was.times : 0;
    if (times >= TRIES) return `${short} failed ${times} times, so it waits for the next merge: see the log`;
    // The checks above took a while: he may be back.
    if (untouched(run) < AWAY_S) return "waiting: the Mac is in use";
    try {
      await work();
      return `installed ${short}`;
    } catch (e) {
      if (!inTheWay()) writeFileSync(file, JSON.stringify({ ...memory, failed: { ...memory.failed, [device]: { sha, times: times + 1 } } }));
      return `${short} was not installed. ${(e as Error).message}`;
    }
  };

  const mac = async () => {
    const { sha: installed } = installedBuild(m.applications, m.releases, run);
    // A build app:promote didn't install doesn't say its age, so only master's newest is surely not older.
    const next = installed ? due(installed, APP) : green([git("rev-parse", "HEAD")]);
    if (!next) return "up to date";
    const { sha } = next, busy = macWaits(run);
    if (!sha) return next.why;
    if (busy) return `waiting: ${busy}`;
    const said = await attempt("Mac", sha, () => install(sha, m), () => untouched(run) < AWAY_S);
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
    const head = git("rev-parse", "HEAD"), full = crowded(); // the Mac's own install may just have ended
    if (full) return full;
    return attempt("iPhone", next.sha, () => {
      run(["bun", "install", "--frozen-lockfile"], { cwd: repo });
      run(["bun", "run", "phone:install", "--install-if-closed"], { cwd: repo, live: true });
    }, () => status() === undefined || isOpen() || git("rev-parse", "HEAD") !== head || !!crowded());
  };
  // One that can't be read (a broken Ore.app) doesn't hold up the other.
  const say = (work: () => Promise<string>) => work().catch((e) => `stopped: ${(e as Error).message}`);
  return `Mac: ${await say(mac)}; iPhone: ${await say(phone)}`;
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
    const said = await pass({ repo, cache, applications: "/Applications", releases, run: execute, sleep: (ms) => Bun.sleep(ms) })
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
