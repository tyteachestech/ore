#!/usr/bin/env bun
// Only this command can replace Ore.app: run by hand, or by auto-update.ts once master is green and Ore can close (D433).
import { checkMaster, execute, isSlow, masterFrom, SLOW, type Run } from "./master-checks";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { withLock } from "../../../packages/core/src/lock";
import { testSyncEnv } from "./mock/sync-env";
import { signer } from "./signing";

export type { Run } from "./master-checks";
type Machine = { repo: string; applications: string; state: string; work: string; run: Run };

const git = (repo: string, run: Run, ...args: string[]) => run(["git", ...args], { cwd: repo });

function clean(repo: string, run: Run) {
  if (git(repo, run, "status", "--porcelain")) throw new Error("The checkout must be clean.");
}

// The checkout may have pulled newer merges since: the candidate only has to be one of master's own commits.
function checkout(sha: string, { repo, run }: Machine) {
  if (git(repo, run, "branch", "--show-current") !== "master") throw new Error("Run it from a checkout on master.");
  if (!git(repo, run, "rev-list", "--first-parent", "HEAD").split("\n").includes(sha)) throw new Error(`${sha} is not on this checkout's master.`);
  clean(repo, run);
}

// The build's own copy must be exactly the candidate, before and after building.
function exact(sha: string, cwd: string, run: Run) {
  if (git(cwd, run, "rev-parse", "HEAD") !== sha) throw new Error(`The build copy is not at ${sha}.`);
  clean(cwd, run);
}

/** The installed app's hashes, and the commit it was built from when this command put it there. */
export function installedBuild(applications: string, state: string, run: Run) {
  const hashes = verify(join(applications, "Ore.app"), run);
  const sha = readdirSync(state).find((name) => {
    const receipt = join(state, name, "receipt.json");
    return /^[a-f0-9]{40}$/.test(name) && existsSync(receipt) && JSON.parse(readFileSync(receipt, "utf8")).after === hashes;
  });
  return { hashes, sha };
}

// An older build could open a library the installed one has already written to. Going back is app:rollback's job.
// Returns the installed build's hashes: it must still be that build when the new one takes its place.
function notOlder(sha: string, { repo, applications, state, run }: Machine) {
  const { hashes: installed, sha: from } = installedBuild(applications, state, run);
  // A build this command didn't install (a downloaded one) doesn't say its age, so only master's newest is surely not older.
  if (!from && masterFrom(sha, run) !== "identical")
    throw new Error("app:promote didn't install the current build, so it can't tell which is newer. Pull, and use the HEAD of master.");
  if (from && !git(repo, run, "rev-list", "--first-parent", sha).split("\n").includes(from))
    throw new Error(`The installed build, ${from}, is newer than ${sha}. To go back, use bun run app:rollback ${from}.`);
  return installed;
}

/** `signed`: by an Apple certificate too, as every new build is. The one it replaces may be from before that. */
function verify(app: string, run: Run, signed = false) {
  const hashes: string[] = [];
  for (const name of ["ore", "ore-cli"]) {
    const bin = join(app, "Contents/MacOS", name);
    const st = lstatSync(bin);
    if (realpathSync(bin) !== bin || !st.isFile() || !(st.mode & 0o111))
      throw new Error(`Expected an executable inside the Ore bundle: ${bin}.`);
    hashes.push(createHash("sha256").update(readFileSync(bin)).digest("hex"));
  }
  run(["codesign", "--verify", "--deep", "--strict", "-R", `=identifier "com.tylerpoelking.ore"${signed ? " and anchor apple generic" : ""}`, app]);
  return hashes.join(".");
}

// Fetch just this revision. A normal checkout's ignored .env files, previous
// dist, device fixtures and cached Nightly must not supply candidate evidence.
function copy(sha: string, scratch: string, { repo, run }: Machine) {
  const at = place(scratch), { cwd } = at;
  mkdirSync(at.env.HOME);
  mkdirSync(cwd);
  git(cwd, run, "init", "--quiet", "--initial-branch=master");
  git(cwd, run, "fetch", "--quiet", "--no-tags", "--depth=1", "--", repo, sha);
  git(cwd, run, "reset", "--quiet", "--hard", "FETCH_HEAD");
  exact(sha, cwd, run);
  run(["bun", "install", "--frozen-lockfile", "--ignore-scripts"], at.opts);
  return at;
}

/** Where a build's copy lives in its folder, and what its steps run with. */
function place(scratch: string) {
  const cwd = join(scratch, "source"), home = join(scratch, "home");
  const lib = join(home, "library"), target = join(scratch, "target");
  // Only carry the toolchain, browser location and app sounds across the boundary.
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: home, CI: "true", CARGO_TARGET_DIR: target,
    CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"),
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
    PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), "Library/Caches/ms-playwright"),
    ORE_SOUNDS: join(homedir(), "Library/Application Support/Ore/sounds"),
    ORE_LIBRARY: lib, ...testSyncEnv(lib, {}), ORE_NO_ENRICH: "1",
  };
  const opts = { cwd, env, live: true };
  return { cwd, env, target, opts };
}

const audit = (run: Run, opts: Parameters<Run>[1]) => run(["bun", "audit", "--audit-level=high"], opts);

function build(sha: string, scratch: string, machine: Machine) {
  const { run } = machine;
  const signing = signer(run);
  const { cwd, env, target, opts } = copy(sha, scratch, machine);
  audit(run, opts);
  run(["bun", "run", "app:build"], { ...opts, env: { ...env, ...signing } });
  const app = join(target, "release/bundle/macos/Ore.app");
  const fingerprint = verify(app, run, true);
  const cli = join(app, "Contents/MacOS/ore-cli");
  run(["bun", "run", "release:check"], { ...opts, env: { ...env, ORE_BRIDGE_BIN: cli } });
  exact(sha, cwd, run);
  return { app, fingerprint, checkStaged: staged(run, opts) };
}

// A copy has its own filesystem identity. Its signed helper must start from that exact location.
const staged = (run: Run, opts: Parameters<Run>[1]) => (copy: string) => run(["bun", "apps/desktop/scripts/check-bundle.ts", copy], opts);

/** The folder a build made ahead waits in, with its source for the last checks: only the newest is kept. */
export const readyAt = (work: string, sha: string) => join(`${work}-prepare`, sha);
export const isReady = (work: string, sha: string) => existsSync(join(readyAt(work, sha), "built"));

/** Builds and checks a commit ahead of its install, so Ore closes for seconds and the build runs beside GitHub's checks
 *  instead of after them. It installs nothing, and app:promote asks GitHub, the audit and the hashes again. */
function prepare(sha: string, scratch: string, machine: Machine) {
  const { app, fingerprint } = build(sha, scratch, machine);
  const at = readyAt(machine.work, sha);
  renameSync(app, join(scratch, "Ore.app"));
  rmSync(place(scratch).target, { recursive: true });
  writeFileSync(join(scratch, "built"), fingerprint);
  renameSync(scratch, at);
}

/** Runs `work` on the build waiting for this commit, or on a new one when there is none or it changed. It is taken out of
 *  the shared folder meanwhile, so a build ahead that starts can't clear it, and put back if it wasn't installed. */
function withCandidate(sha: string, scratch: string, machine: Machine, work: (candidate: ReturnType<typeof build>) => void) {
  const { run } = machine, at = readyAt(machine.work, sha), mine = join(scratch, "ready");
  if (!isReady(machine.work, sha)) return work(build(sha, scratch, machine));
  renameSync(at, mine);
  const { cwd, opts } = place(mine), app = join(mine, "Ore.app"), fingerprint = readFileSync(join(mine, "built"), "utf8");
  try {
    if (verify(app, run, true) !== fingerprint) throw new Error("The build made ahead changed.");
    exact(sha, cwd, run);
  } catch (e) {
    console.log(`${(e as Error).message} Building it again.`);
    return work(build(sha, scratch, machine));
  }
  try {
    audit(run, opts); // days may have passed
    work({ app, fingerprint, checkStaged: staged(run, opts) });
  } catch (e) {
    if (!existsSync(at)) renameSync(mine, at);
    throw e;
  }
}

/** Times the installed build: a Nightly of the same commit, on the installed app's own CLI. It needs a quiet Mac, so it
 *  runs after an install and warns, where it used to refuse the install (Tyler, 2026-12-30, D433). */
function speed(scratch: string, machine: Machine) {
  const { applications, state, run } = machine;
  const { sha } = installedBuild(applications, state, run);
  if (!sha) throw new Error("app:promote didn't install the current build, so its commit isn't known.");
  const { cwd, env, opts } = copy(sha, scratch, machine);
  const cli = join(applications, "Ore.app/Contents/MacOS/ore-cli");
  run(["bun", "run", "bench:ux", "--rounds", "5"], { ...opts, env: { ...env, ORE_BIN: cli, ORE_NIGHTLY_ON_TOP: "1" } });
  exact(sha, cwd, run);
}

// The receipt and both complete bundles exist before the single atomic exchange.
// After a crash the hashes tell us which side won. Never use a receipt to name a path.
function exchange(sha: string, scratch: string, machine: Machine, candidate?: ReturnType<typeof build>, installed?: string) {
  const { applications, state, run } = machine;
  const active = join(applications, "Ore.app"), dir = join(state, sha);
  const other = join(dir, "Ore.app"), receipt = join(dir, "receipt.json");
  const swap = join(scratch, "swap");
  const inode = (path: string) => lstatSync(path, { bigint: true }).ino;
  const original = inode(active);
  const current = verify(active, run);
  if (candidate && current !== installed) throw new Error("The installed app changed while the new build was checked. Start again.");
  if (!candidate || existsSync(dir)) {
    if (realpathSync(dir) !== dir || !lstatSync(receipt).isFile()) throw new Error(`Invalid rollback folder at ${dir}.`);
    const proof = JSON.parse(readFileSync(receipt, "utf8"));
    const saved = verify(other, run);
    if (!candidate) {
      if (proof.sha !== sha || current !== proof.after || saved !== proof.before)
        throw new Error("This rollback does not match the installed build or its saved predecessor.");
    } else {
      // Interrupted before promotion or after rollback. Only a staged candidate
      // with the original still active may be cleared for another attempt.
      if (proof.sha !== sha || current !== proof.before || saved !== proof.after)
        throw new Error(`A rollback already exists for ${sha}. Keep it intact.`);
      rmSync(dir, { recursive: true });
    }
  }
  if (candidate) {
    const stage = mkdtempSync(join(state, ".stage-"));
    try {
      const copy = join(stage, "Ore.app");
      run(["ditto", candidate.app, copy]);
      const verifyCopy = () => {
        if (verify(copy, run) !== candidate.fingerprint) throw new Error("The staged build changed after local checks.");
      };
      verifyCopy();
      candidate.checkStaged(copy);
      checkMaster(sha, run);
      verifyCopy();
      writeFileSync(join(stage, "receipt.json"), JSON.stringify({ sha, before: current, after: candidate.fingerprint }), { flag: "wx" });
      renameSync(stage, dir);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
  if (inode(active) !== original) throw new Error("The installed app changed during staging.");
  if (run(["lsappinfo", "find", "bundleid=com.tylerpoelking.ore"])) throw new Error("Quit Ore before changing builds.");
  const replacement = inode(other);
  run([swap, active, other]);
  if (inode(active) !== replacement || inode(other) !== original) throw new Error("Unable to verify the exchange. Preserve both copies.");
  if (!candidate) rmSync(dir, { recursive: true });
}

export async function promote(args: string[], machine: Machine) {
  const [action, sha, flag] = args;
  const timing = action === "speed" && args.length === 1, ahead = action === "prepare";
  const valid = args.length === 2 || (action === "promote" && flag === "--check" && args.length === 3);
  if (!timing && (!valid || (action !== "promote" && !ahead && action !== "rollback") || !sha || !/^[a-f0-9]{40}$/.test(sha)))
    throw new Error("Use bun run app:promote <full master SHA> [--check], bun run app:rollback <full promoted SHA> or bun run app:speed.");
  // A build needs memory, and the timing a Mac to itself. Going back must work when the Mac is at its worst.
  if (action !== "rollback") machine.run(["bun", "apps/desktop/scripts/mac-load.ts", "check", ...(timing ? ["--alone"] : [])], { cwd: machine.repo, live: true });
  // The timing and a build ahead take minutes and change nothing, so each has its own lock and folder: going back never
  // waits for them.
  const { state } = machine, aside = timing || ahead, work = aside ? `${machine.work}-${action}` : machine.work;
  mkdirSync(state, { recursive: true, mode: 0o700 });
  if (realpathSync(state) !== state || lstatSync(state).uid !== process.getuid?.() || (lstatSync(state).mode & 0o077))
    throw new Error(`Expected a private release folder at ${state}.`);
  await withLock(join(state, aside ? `${action}.lock` : "promotion.lock"), () => {
    // Its own folder, not the Mac's temporary one. Each start of ore-cli reads the folders above the one it starts in,
    // so 69,000 entries left there by other programs failed the speed check of a build that was no slower (F3251).
    // A killed run leaves its build, which may still be going: clear it, and never build at the same path.
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true, mode: 0o700 });
    const scratch = realpathSync(mkdtempSync(join(work, "run-")));
    try {
      if (timing) return speed(scratch, machine);
      if (!sha) return; // refused above
      if (ahead) {
        checkout(sha, machine);
        return prepare(sha, scratch, machine);
      }
      // Compiled before the long build: a merge pulled into this checkout meanwhile must not change what runs.
      machine.run(["swiftc", join(import.meta.dir, "swap.swift"), "-o", join(scratch, "swap")]);
      if (action === "rollback") {
        exchange(sha, scratch, machine);
        // Or the next pass of auto-update.ts would put back the build he just removed.
        return writeFileSync(join(state, "paused"), `${sha}\n`);
      }
      checkout(sha, machine);
      const installed = flag === "--check" ? undefined : notOlder(sha, machine);
      checkMaster(sha, machine.run);
      if (flag === "--check") {
        build(sha, scratch, machine);
        checkMaster(sha, machine.run);
      } else withCandidate(sha, scratch, machine, (candidate) => exchange(sha, scratch, machine, candidate, installed));
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }, 0);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    await promote(args, {
      repo: join(import.meta.dir, "../../.."), applications: "/Applications",
      state: join(homedir(), "Library/Application Support/Ore/releases"),
      work: join(homedir(), "Library/Caches/ore/promote"), run: execute,
    });
    const [action, sha, flag] = args;
    if (action === "speed") console.log("The installed build is within its speed limits.");
    else if (action === "prepare") console.log(`Built ${sha} ahead. bun run app:promote ${sha} installs it.`);
    else if (action === "rollback") console.log(`Restored the Ore build before ${sha}. Automatic installs are paused until bun run auto-update install.`);
    else if (flag === "--check") console.log(`Checked ${sha}. Everyday builds are unchanged.`);
    else console.log(`Installed ${sha}. To undo, quit Ore and run bun run app:rollback ${sha}`);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = isSlow(e) ? SLOW : 1;
  }
}
