#!/usr/bin/env bun
// Only the explicit command can replace Ore.app. No build, hook or updater invokes it.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { withLock } from "../../../packages/core/src/lock";
import { testSyncEnv } from "./mock/sync-env";

export type Run = (cmd: string[], opts?: { cwd?: string; env?: NodeJS.ProcessEnv; live?: boolean }) => string;
type Machine = { repo: string; applications: string; state: string; run: Run };

function checkout(sha: string, { repo, run }: Machine) {
  const git = (...args: string[]) => run(["git", ...args], { cwd: repo });
  if (git("branch", "--show-current") !== "master" || git("rev-parse", "HEAD") !== sha)
    throw new Error("Use the exact HEAD of master.");
  if (git("status", "--porcelain")) throw new Error("The checkout must be clean.");
}

// The PR and the last green run on a moving branch say nothing about this merge.
// Request the latest attempt, including pending or cancelled ones. A successful
// workflow can still contain skipped jobs, so require the jobs themselves.
function evidence(sha: string, machine: Machine) {
  const { run } = machine;
  const repo = "tyteachestech/ore";
  const gh = (...args: string[]) => JSON.parse(run(["gh", "run", ...args, "--repo", `github.com/${repo}`]));
  const complete = (r?: { status: string; conclusion: string }) => r?.status === "completed" && r.conclusion === "success";
  const checks = {
    "test.yml": ["test", "test-tz", ...Array.from({ length: 16 }, (_, i) => `e2e (${i + 1}/16)`)],
    "bench.yml": ["bench", "stress"],
  };
  for (const [workflow, names] of Object.entries(checks)) {
    const runs = gh("list", "--workflow", workflow, "--branch", "master", "--commit", sha, "--limit", "1", "--json", "databaseId");
    const id = runs?.[0]?.databaseId;
    if (!Number.isSafeInteger(id) || id < 1) throw new Error(`Missing ${workflow} for ${sha}.`);
    const result = gh("view", String(id), "--json", "headSha,headBranch,event,status,conclusion,jobs");
    const events = workflow === "test.yml" ? ["push"] : ["push", "schedule", "workflow_dispatch"];
    if (result?.headSha !== sha || result.headBranch !== "master" || !events.includes(result.event) || !complete(result) || !Array.isArray(result.jobs))
      throw new Error(`${workflow} has not passed on master at ${sha}.`);
    for (const name of names) {
      const jobs = result.jobs.filter((job: { name: string }) => job?.name === name);
      if (jobs.length !== 1 || !complete(jobs[0])) throw new Error(`${workflow} needs a successful ${name} at ${sha}.`);
    }
  }
  if (run(["gh", "api", "--hostname", "github.com", `repos/${repo}/commits/master`, "--jq", ".sha"]) !== sha)
    throw new Error("Master moved. Check the new candidate before promoting it.");
  checkout(sha, machine);
}

function verify(app: string, run: Run) {
  const hashes: string[] = [];
  for (const name of ["ore", "ore-cli"]) {
    const bin = join(app, "Contents/MacOS", name);
    const st = lstatSync(bin);
    if (realpathSync(bin) !== bin || !st.isFile() || !(st.mode & 0o111))
      throw new Error(`Expected an executable inside the Ore bundle: ${bin}.`);
    hashes.push(createHash("sha256").update(readFileSync(bin)).digest("hex"));
  }
  run(["codesign", "--verify", "--deep", "--strict", "-R", '=identifier "com.tylerpoelking.ore"', app]);
  return hashes.join(".");
}

// Clone just this revision. A normal checkout's ignored .env files, previous
// dist, device fixtures and cached Nightly must not supply candidate evidence.
function build(sha: string, scratch: string, machine: Machine) {
  const { repo, run } = machine;
  const cwd = join(scratch, "source"), home = join(scratch, "home");
  const lib = join(home, "library"), target = join(scratch, "target");
  mkdirSync(home);
  run(["git", "clone", "--quiet", "--no-local", "--no-tags", "--depth=1", "--branch=master", "--", repo, cwd]);
  checkout(sha, { ...machine, repo: cwd });
  // Only carry the toolchain, browser location and app sounds across the boundary.
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: home, CI: "1", CARGO_TARGET_DIR: target,
    CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"),
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
    PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), "Library/Caches/ms-playwright"),
    ORE_SOUNDS: join(homedir(), "Library/Application Support/Ore/sounds"),
    ORE_LIBRARY: lib, ...testSyncEnv(lib, {}), ORE_NO_ENRICH: "1",
  };
  const opts = { cwd, env, live: true };
  run(["bun", "install", "--frozen-lockfile", "--ignore-scripts"], opts);
  run(["bun", "audit", "--audit-level=high"], opts);
  run(["bun", "run", "app:build"], opts);
  const app = join(target, "release/bundle/macos/Ore.app");
  const fingerprint = verify(app, run);
  const cli = join(app, "Contents/MacOS/ore-cli");
  // Check the release front-end before Nightly builds its own. Both use this exact CLI.
  run(["bun", "run", "release:check"], { ...opts, env: { ...env, ORE_BRIDGE_BIN: cli } });
  run(["bun", "run", "bench:ux", "--rounds", "5"], { ...opts, env: { ...env, ORE_BIN: cli } });
  checkout(sha, { ...machine, repo: cwd });
  return { app, fingerprint };
}

// The receipt and both complete bundles exist before the single atomic exchange.
// After a crash the hashes tell us which side won. Never use a receipt to name a path.
function exchange(sha: string, scratch: string, machine: Machine, candidate?: ReturnType<typeof build>) {
  const { applications, state, run } = machine;
  const active = join(applications, "Ore.app"), dir = join(state, sha);
  const other = join(dir, "Ore.app"), receipt = join(dir, "receipt.json");
  const swap = join(scratch, "swap");
  run(["swiftc", join(import.meta.dir, "swap.swift"), "-o", swap]);
  const inode = (path: string) => lstatSync(path, { bigint: true }).ino;
  const original = inode(active);
  const current = verify(active, run);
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
      evidence(sha, machine);
      if (verify(copy, run) !== candidate.fingerprint) throw new Error("The staged build changed after local checks.");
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
  const valid = args.length === 2 || (action === "promote" && flag === "--check" && args.length === 3);
  if (!valid || (action !== "promote" && action !== "rollback") || !sha || !/^[a-f0-9]{40}$/.test(sha))
    throw new Error("Use bun run app:promote <full master SHA> [--check] or bun run app:rollback <full promoted SHA>.");
  machine.run(["bun", "apps/desktop/scripts/mac-load.ts", "check", "--alone"], { cwd: machine.repo, live: true });
  const { state } = machine;
  mkdirSync(state, { recursive: true, mode: 0o700 });
  if (realpathSync(state) !== state || lstatSync(state).uid !== process.getuid?.() || (lstatSync(state).mode & 0o077))
    throw new Error(`Expected a private release folder at ${state}.`);
  await withLock(join(state, "promotion.lock"), () => {
    const scratch = realpathSync(mkdtempSync(join(tmpdir(), "ore-promote-")));
    try {
      if (action === "rollback") return exchange(sha, scratch, machine);
      checkout(sha, machine);
      evidence(sha, machine);
      const candidate = build(sha, scratch, machine);
      if (flag === "--check") evidence(sha, machine);
      else exchange(sha, scratch, machine, candidate);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }, 0);
}

const execute: Run = (cmd, { cwd, env, live } = {}) => {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, env, encoding: "utf8", stdio: live ? "inherit" : "pipe" });
  if (r.status !== 0) throw new Error(`${cmd.join(" ")} failed. ${r.error?.message ?? r.stderr ?? ""}`.trim());
  return (r.stdout ?? "").trim();
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    await promote(args, {
      repo: join(import.meta.dir, "../../.."), applications: "/Applications",
      state: join(homedir(), "Library/Application Support/Ore/releases"), run: execute,
    });
    const [action, sha, flag] = args;
    if (action === "rollback") console.log(`Restored the Ore build before ${sha}.`);
    else if (flag === "--check") console.log(`Checked ${sha}. Everyday builds are unchanged.`);
    else console.log(`Installed ${sha}. To undo, quit Ore and run bun run app:rollback ${sha}`);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
