#!/usr/bin/env bun
// Keeps Ore on Tyler's Mac at the newest master, once every check on it is green (D433, amended 2026-12-29).
//   bun run auto-update install    writes and loads the launchd job (a pass every 5 minutes), and ends a pause
//   bun run auto-update uninstall  stops and removes it
//   bun run auto-update status     what the last pass said
//   bun run auto-update run        one pass: what the job runs
// It decides only when: app:promote does the work, with all of its own checks.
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
type Memory = { said?: string; failed?: { sha: string; times: number } };

/** What the Mac app is built from. A merge of docs or tests alone installs nothing, and has no bench run to go by. */
const APP = ["apps/desktop", "packages/core", "packages/cli", "package.json", "bun.lock", ":!apps/desktop/test", ":!apps/desktop/e2e", ":!packages/*/test"];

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
  // A lecture playing leaves the keyboard alone too.
  if (/PreventUserIdleDisplaySleep +[1-9]|\(coreaudiod\)/.test(run(["pmset", "-g", "assertions"]))) return "something is playing";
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

/** One pass. Returns what it did or what it waits for. */
export async function pass(m: Machine): Promise<string> {
  const { repo, cache, run } = m;
  const git = (...args: string[]) => run(["git", ...args], { cwd: repo });
  const file = join(cache, "auto-update.json");
  const memory: Memory = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  if (existsSync(join(m.releases, "paused"))) return "paused: a build was rolled back. `bun run auto-update install` starts it again";
  if (untouched(run) < AWAY_S) return "waiting: the Mac is in use";
  if (git("branch", "--show-current") !== "master" || git("status", "--porcelain")) return "waiting: ~/Developer/ore isn't a clean master";
  if (answers(run, ["bun", "apps/desktop/scripts/mac-load.ts", "check", "--alone"], repo) === undefined) return "waiting: a tester is running, or memory is low";
  if (answers(run, ["git", "pull", "--ff-only", "--quiet", "origin", "master"], repo) === undefined) return "waiting: couldn't pull master";

  const { sha: installed } = installedBuild(m.applications, m.releases, run);
  const commits = (...args: string[]) => git("rev-list", "--first-parent", ...args).split("\n").filter(Boolean);
  // A build app:promote didn't install doesn't say its age, so only master's newest is surely not older.
  let newer = [git("rev-parse", "HEAD")];
  if (installed) {
    const work = commits(`${installed}..HEAD`, "--", ...APP);
    if (!work.length) return "up to date";
    // A docs merge after the app's counts too: it holds the change, and GitHub may have tested only it.
    newer = commits(`${work.at(-1)}^..HEAD`);
  }
  // The newest whose checks are green: the newest of all may still be running, or red.
  let why = "";
  const sha = newer.slice(0, 10).find((c) => {
    try { checkMaster(c, run); return true; } catch (e) { why ||= (e as Error).message; }
  });
  if (!sha) return `waiting: ${why}`;
  const short = sha.slice(0, 9), times = memory.failed?.sha === sha ? memory.failed.times : 0;
  if (times >= TRIES) return `${short} failed ${times} times, so it waits for the next merge: see the log`;
  const busy = macWaits(run);
  if (busy) return `waiting: ${busy}`;
  // The checks above took a while: he may be back.
  if (untouched(run) < AWAY_S) return "waiting: the Mac is in use";
  try {
    await install(sha, m);
  } catch (e) {
    // He came back while it ran, and may have opened Ore: that says nothing about the build.
    if (untouched(run) >= AWAY_S) writeFileSync(file, JSON.stringify({ ...memory, failed: { sha, times: times + 1 } }));
    return `${short} was not installed. ${(e as Error).message}`;
  }
  tidy(m.releases, sha);
  return `installed ${short}`;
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
