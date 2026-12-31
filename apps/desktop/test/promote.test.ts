// The public promotion command on a disposable install. Git, the filesystem and the
// candidate's CLI are real. GitHub, the heavy builds and system tools stay offline.
import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, renameSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { promote, type Run } from "../scripts/promote";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "ore install test-")));
  dirs.push(root);
  const repo = join(root, "repo"), applications = join(root, "Applications"), state = join(root, "releases"), work = join(root, "work");
  const app = join(applications, "Ore.app"), cli = join(app, "Contents/MacOS/ore-cli");
  mkdirSync(repo);
  mkdirSync(join(app, "Contents/MacOS"), { recursive: true });
  writeFileSync(cli, "old", { mode: 0o755 });
  writeFileSync(join(app, "Contents/MacOS/ore"), "old shell", { mode: 0o755 });
  const env = { HOME: root, PATH: process.env.PATH, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
  function git(...args: string[]) {
    const r = Bun.spawnSync(["git", ...args], { cwd: repo, env });
    if (r.exitCode) throw new Error(r.stderr.toString());
    return r.stdout.toString().trim();
  }
  git("init", "-q", "-b", "master");
  git("commit", "-qm", "before", "--allow-empty");
  writeFileSync(join(repo, "version"), "new");
  git("add", "version");
  git("commit", "-qm", "candidate");
  const sha = git("rev-parse", "HEAD");
  const result = (names: string[]) => ({
    headSha: sha, headBranch: "master", event: "push", status: "completed", conclusion: "success",
    jobs: names.map((name) => ({ name, status: "completed", conclusion: "success" })),
  });
  const ci = {
    master: "identical", // how master compares with the candidate, in GitHub's words
    test: result(["test", "test (another day)", ...Array.from({ length: 10 }, (_, i) => `e2e (${i + 1}/10)`)]),
    bench: result(["bench", "stress (mac)", "stress (phone)"]),
    cloud: result(["image"]),
    missing: "",
  };
  const local = { certificates: `  1) ${"C".repeat(40)} "Apple Configurator: x"\n  2) ${"A".repeat(40)} "Apple Development: x (Y)"\n     2 valid identities found`, locked: false, adhoc: false, fail: "", rewritten: false, running: false, busy: false, alone: false, checks: [] as string[], steps: [] as string[], swaps: 0, pull: () => {} };
  const run: Run = (cmd, opts = {}) => {
    if (cmd[0] === "git") {
      const r = Bun.spawnSync(cmd, { cwd: opts.cwd, env });
      if (r.exitCode) throw new Error(r.stderr.toString());
      return r.stdout.toString().trim();
    }
    if (cmd[0] === "gh") {
      if (cmd[1] === "api" && cmd.includes(`repos/tyteachestech/ore/compare/${sha}...master`)) return ci.master;
      expect(cmd).toContain("github.com/tyteachestech/ore");
      if (cmd[2] === "list") {
        const workflow = cmd[cmd.indexOf("--workflow") + 1];
        expect(cmd[cmd.indexOf("--commit") + 1]).toBe(sha);
        expect(cmd[cmd.indexOf("--branch") + 1]).toBe("master");
        expect(["test.yml", "bench.yml", "cloud.yml"]).toContain(workflow!);
        return JSON.stringify(workflow === ci.missing ? [] : [{ databaseId: workflow === "test.yml" ? 1 : workflow === "bench.yml" ? 2 : 3 }]);
      }
      if (cmd[2] === "view") return JSON.stringify(cmd[3] === "1" ? ci.test : cmd[3] === "2" ? ci.bench : ci.cloud);
    }
    if (cmd[0] === "lsappinfo") return local.running ? "open" : "";
    if (cmd[0] === "swiftc") {
      if (!local.swaps++ && !existsSync(`${work}-prepare`)) expect(local.checks).toEqual([]); // before the build, not after it
      return "";
    }
    if (cmd[0] === "ditto") {
      if (local.fail === "copy") throw new Error("copy failed");
      cpSync(cmd[1]!, cmd[2]!, { recursive: true });
      if (local.fail === "stale") ci.master = "diverged";
      if (local.fail === "tamper") writeFileSync(join(cmd[2]!, "Contents/MacOS/ore-cli"), "changed");
      return "";
    }
    if (cmd[0]?.endsWith("/swap")) {
      if (local.fail === "swap") throw new Error("swap failed");
      if (local.fail === "unchanged") return "";
      const [, active, saved] = cmd;
      expect(active).toBe(app);
      expect(saved).toStartWith(state + "/");
      renameSync(active!, join(root, "temp"));
      renameSync(saved!, active!);
      renameSync(join(root, "temp"), saved!);
      if (local.fail === "interrupted") throw new Error("interrupted");
      return "";
    }
    if (cmd[0] === "security") {
      expect(cmd).toContain("-v"); // valid ones only
      expect(opts.env).toBeUndefined(); // his own home, where his keychain is
      return local.certificates;
    }
    if (cmd[0] === "codesign" && cmd.includes("--sign")) {
      expect(opts.timeout).toBeGreaterThan(0);
      if (local.locked) throw new Error("ETIMEDOUT");
      return "";
    }
    if (cmd[0] === "codesign") {
      expect(cmd).toContain("--strict");
      const rule = cmd[cmd.indexOf("-R") + 1]!;
      expect(rule).toStartWith('=identifier "com.tylerpoelking.ore"');
      if (rule.includes("anchor apple generic")) {
        expect(cmd.at(-1)).not.toStartWith(applications); // the one it replaces may be from before
        if (local.adhoc) { local.adhoc = false; throw new Error("no certificate"); }
      }
      return "";
    }
    if (cmd[0] === "bun" && cmd[1] === "apps/desktop/scripts/mac-load.ts") {
      local.alone = cmd.includes("--alone");
      if (local.busy) throw new Error("The Mac is busy: wait for the testers to finish.");
      return "";
    }
    if (cmd[0] === "bun") {
      const { cwd, env: build } = opts;
      expect(cwd).not.toBe(repo);
      expect(cwd).toStartWith(work);
      local.steps.push(cmd[1] === "run" ? cmd[2]! : cmd[1]!);
      expect(readFileSync(join(cwd!, "version"), "utf8")).toBe("new");
      expect(build?.ORE_CLOUD_URL).toBe("http://127.0.0.1:9");
      expect(build?.ORE_SYNC_HOME).toStartWith(build!.HOME!);
      expect(build?.ORE_LIBRARY).toStartWith(build!.HOME!);
      // Tauri interprets CI as its --ci boolean, including when building Nightly under bench:ux.
      expect(build!.CI).toBe("true");
      const step = cmd.slice(1).join(" ");
      if (step === local.fail) throw new Error(`failed ${step}`);
      if (cmd[1] === "install" || cmd[1] === "audit") return "";
      if (cmd[1] === "apps/desktop/scripts/check-bundle.ts") {
        expect(cmd[2]).toStartWith(state + "/.stage-");
        expect(readFileSync(join(cmd[2]!, "Contents/MacOS/ore-cli"), "utf8")).toContain("echo new");
        expect(readFileSync(cli, "utf8")).toBe("old");
        if (local.fail === "staged start") throw new Error("the helper failed in the staged copy");
        if (local.fail === "rewritten during check") ci.master = "diverged";
        if (local.fail === "changed during check") writeFileSync(join(cmd[2]!, "Contents/MacOS/ore-cli"), "changed");
        local.checks.push("staged helper");
        return "";
      }
      if (step === "run app:build") {
        expect(build!.APPLE_SIGNING_IDENTITY).toBe("A".repeat(40));
        expect(build!.ORE_SIGNING_KEYCHAIN).toBe(join(homedir(), "Library/Keychains/login.keychain-db"));
        const bin = join(build!.CARGO_TARGET_DIR!, "release/bundle/macos/Ore.app/Contents/MacOS");
        mkdirSync(bin, { recursive: true });
        writeFileSync(join(bin, "ore"), "new shell", { mode: 0o755 });
        writeFileSync(join(bin, "ore-cli"), "#!/bin/sh\necho new\n", { mode: 0o755 });
        return "";
      }
      if (step === "run release:check" || step === "run bench:ux --rounds 5") {
        const bin = step === "run release:check" ? build!.ORE_BRIDGE_BIN! : build!.ORE_BIN!;
        expect(Bun.spawnSync([bin], { cwd, env: build }).stdout.toString().trim()).toBe("new");
        local.checks.push(step);
        local.pull();
        if (local.rewritten) ci.master = "diverged";
        return "";
      }
    }
    throw new Error(`unexpected ${cmd.join(" ")}`);
  };
  return { sha, ci, run, local, state, work, app, repo, git, read: () => readFileSync(cli, "utf8"), go: (...args: string[]) => promote(args, { repo, applications, state, work, run }) };
}

test("promotion requires an explicit full SHA and refuses a stale commit before building", async () => {
  const f = fixture();
  await expect(f.go("promote")).rejects.toThrow("full");
  await expect(f.go("promote", f.sha.slice(0, 8))).rejects.toThrow("full");
  await expect(f.go("promote", "0".repeat(40))).rejects.toThrow("not on this checkout's master");
  expect(f.read()).toBe("old");
});

test("a green PR, old run, missing shard or unfinished stress job cannot qualify a candidate", async () => {
  const { sha, ci, go, read } = fixture();
  ci.missing = "test.yml";
  await expect(go("promote", sha)).rejects.toThrow("test.yml");
  ci.missing = "";
  ci.test.event = "pull_request";
  await expect(go("promote", sha)).rejects.toThrow("test.yml");
  ci.test.event = "push";
  ci.bench.headSha = "b".repeat(40);
  await expect(go("promote", sha)).rejects.toThrow("bench.yml");
  ci.bench.headSha = sha;
  ci.bench.jobs[1]!.status = "in_progress";
  await expect(go("promote", sha)).rejects.toThrow("stress");
  ci.bench.jobs[1]!.status = "completed";
  ci.bench.jobs[1]!.conclusion = "skipped";
  await expect(go("promote", sha)).rejects.toThrow("stress");
  ci.bench.jobs[1]!.conclusion = "success";
  ci.test.jobs.pop();
  await expect(go("promote", sha)).rejects.toThrow("e2e (10/10)");
  expect(read()).toBe("old");
});

// F1860
test("a signed helper must work in the staged app before it can replace the current one", async () => {
  for (const [failure, reason] of [
    ["staged start", "helper failed"],
    ["rewritten during check", "not in master's history"],
    ["changed during check", "staged build changed"],
  ] as const) {
    const { sha, go, local, read } = fixture();
    local.fail = failure;
    await expect(go("promote", sha)).rejects.toThrow(reason);
    expect(read()).toBe("old");
  }
  const { sha, go, local } = fixture();
  await go("promote", sha);
  await go("rollback", sha);
  expect(local.checks).toEqual(["run release:check", "staged helper"]);
});

test("a build made ahead without the certificate is made again, signed", async () => {
  const { sha, go, local, read } = fixture();
  await go("prepare", sha);
  local.adhoc = true;
  await go("promote", sha);
  expect(local.steps.filter((s) => s === "app:build").length).toBe(2);
  expect(read()).toContain("echo new");
});

test("a Mac that can't sign with its certificate builds and installs nothing, and says why", async () => {
  const { sha, go, local, read } = fixture();
  local.locked = true;
  await expect(go("promote", sha)).rejects.toThrow("keychain may be locked");
  local.certificates = `  1) ${"C".repeat(40)} "Apple Configurator: x"\n     1 valid identities found`;
  await expect(go("prepare", sha)).rejects.toThrow("no valid Apple Development certificate");
  expect(local.steps).toEqual([]);
  expect(read()).toBe("old");
});

// F3251
test("the build and its checks run in the installer's own folder, cleared of a killed run and removed after", async () => {
  const { sha, go, work } = fixture();
  mkdirSync(join(work, "run-killed/source"), { recursive: true });
  await go("promote", sha, "--check"); // every build step checks that it starts in a run's folder in `work`
  expect(readdirSync(work)).toEqual([]);
});

test("a WebKit smoke failure leaves the working app alone", async () => {
  const { sha, local, go, read } = fixture();
  local.fail = "run release:check";
  await expect(go("promote", sha)).rejects.toThrow("failed run release:check");
  expect(read()).toBe("old");
});

test("a build made ahead needs no green checks, installs nothing, and goes on later without building again", async () => {
  const { sha, ci, local, go, read, work } = fixture();
  ci.test.status = "in_progress";
  await go("prepare", sha);
  expect(read()).toBe("old");
  await expect(go("promote", sha)).rejects.toThrow("test.yml");
  expect(read()).toBe("old");
  ci.test.status = "completed";
  local.steps = [];
  await go("promote", sha);
  expect(read()).toContain("new");
  expect(local.steps).toEqual(["audit", "apps/desktop/scripts/check-bundle.ts"]);
  expect(readdirSync(`${work}-prepare`)).toEqual([]);
  await go("rollback", sha);
});

test("a build made ahead with a new advisory is refused, and one that changed since is made again", async () => {
  const { sha, local, go, read, work } = fixture();
  await go("prepare", sha);
  local.fail = "audit --audit-level=high";
  await expect(go("promote", sha)).rejects.toThrow("failed audit");
  local.fail = "";
  writeFileSync(join(`${work}-prepare`, sha, "Ore.app/Contents/MacOS/ore-cli"), "changed");
  local.steps = [];
  await go("promote", sha);
  expect(local.steps).toContain("app:build");
  expect(read()).toContain("new");
});

test("app:speed times the installed build, on its own CLI, and changes nothing; it won't guess a build it didn't install", async () => {
  const { sha, local, go, read, state, work } = fixture();
  await expect(go("speed")).rejects.toThrow("didn't install the current build");
  await go("promote", sha);
  expect(local.checks).not.toContain("run bench:ux --rounds 5");
  expect(local.alone).toBe(false); // only a timing needs the Mac to itself
  await go("speed");
  expect(local.checks.at(-1)).toBe("run bench:ux --rounds 5");
  expect(local.alone).toBe(true);
  local.fail = "run bench:ux --rounds 5";
  await expect(go("speed")).rejects.toThrow("failed run bench:ux");
  expect(read()).toContain("new");
  expect([readdirSync(state), readdirSync(work)]).toEqual([[sha], []]);
  // He can go back while it is being timed.
  local.fail = "";
  let back: Promise<void> | undefined;
  local.pull = () => { back = go("rollback", sha); };
  await go("speed");
  await back;
  expect(read()).toBe("old");
});

// F1719
test("check-only runs the local checks without installing, and a commit no longer in master's history invalidates the result", async () => {
  const { sha, local, go, read } = fixture();
  await go("promote", sha, "--check");
  expect(local.checks).toEqual(["run release:check"]);
  expect(read()).toBe("old");
  local.rewritten = true;
  await expect(go("promote", sha)).rejects.toThrow("not in master's history");
  expect(read()).toBe("old");
});

// The receipt the running app would have left, had this command installed it from `sha`.
function receiptFor(state: string, app: string, sha: string) {
  const hash = (name: string) => createHash("sha256").update(readFileSync(join(app, "Contents/MacOS", name))).digest("hex");
  mkdirSync(join(state, sha), { recursive: true, mode: 0o700 });
  chmodSync(state, 0o700);
  writeFileSync(join(state, sha, "receipt.json"), JSON.stringify({ sha, before: "", after: `${hash("ore")}.${hash("ore-cli")}` }));
}

test("merges go on while a tested build is promoted: newer commits on master neither stop it nor get into the build (#860)", async () => {
  const { sha, ci, local, app, state, repo, git, go, read } = fixture();
  receiptFor(state, app, git("rev-parse", "HEAD~1"));
  writeFileSync(join(repo, "version"), "newer");
  git("commit", "-qam", "a merge that landed since");
  ci.master = "ahead";
  // Another merge is being pulled into the checkout while the build is checked: its files are there, its commit not yet.
  local.pull = () => writeFileSync(join(repo, "version"), "newest");
  await go("promote", sha); // each build step in the fixture expects the candidate's own "new"
  expect(local.checks).toEqual(["run release:check", "staged helper"]);
  expect(read()).toContain("new");
  await go("rollback", sha);
});

test("a build this command didn't install may be the newer one: only master's newest can replace it, and --check still checks any", async () => {
  const { sha, ci, app, go, read } = fixture();
  ci.master = "ahead"; // master has moved on at GitHub; this checkout hasn't pulled it, so its HEAD is still the candidate
  await expect(go("promote", sha)).rejects.toThrow("use the HEAD of master");
  expect(read()).toBe("old");
  rmSync(app, { recursive: true }); // nothing installed at all
  await go("promote", sha, "--check");
});

test("an older tested build cannot replace the newer one installed: going back is the rollback's job", async () => {
  const { sha, ci, repo, state, git, go, read } = fixture();
  await go("promote", sha);
  // The installed build's receipt, as if it had been promoted from the commit after this one.
  writeFileSync(join(repo, "version"), "newer");
  git("commit", "-qam", "a later merge");
  const newer = git("rev-parse", "HEAD");
  renameSync(join(state, sha), join(state, newer));
  const receipt = join(state, newer, "receipt.json");
  writeFileSync(receipt, JSON.stringify({ ...JSON.parse(readFileSync(receipt, "utf8")), sha: newer }));
  ci.master = "ahead";
  await expect(go("promote", sha)).rejects.toThrow(`app:rollback ${newer}`);
  expect(read()).toContain("new");
  await go("rollback", newer);
  expect(read()).toBe("old");
});

test("an app put in place while the candidate was being checked is not overwritten", async () => {
  const { sha, local, app, go, read } = fixture();
  local.pull = () => writeFileSync(join(app, "Contents/MacOS/ore-cli"), "a newer download");
  await expect(go("promote", sha)).rejects.toThrow("installed app changed");
  expect(read()).toBe("a newer download");
});

test("a commit that reached master only inside a merged branch was never tested as master, and is refused", async () => {
  const { ci, repo, git, go, read } = fixture();
  git("checkout", "-qb", "side");
  writeFileSync(join(repo, "side"), "x");
  git("add", "side");
  git("commit", "-qm", "side");
  const side = git("rev-parse", "HEAD");
  git("checkout", "-q", "master");
  git("merge", "-q", "--no-ff", "--no-edit", "side");
  ci.master = "ahead";
  await expect(go("promote", side)).rejects.toThrow("not on this checkout's master");
  expect(read()).toBe("old");
});

test("promotion and offline rollback exchange the entire app and CLI together", async () => {
  const { sha, ci, app, state, go, read } = fixture();
  const shell = () => readFileSync(join(app, "Contents/MacOS/ore"), "utf8");
  await go("promote", sha);
  expect([shell(), read()]).toEqual(["new shell", "#!/bin/sh\necho new\n"]);
  ci.missing = "test.yml";
  await go("rollback", sha);
  expect([shell(), read()]).toEqual(["old shell", "old"]);
  // Automatic installs hold off, or they would put back the build just removed (D433).
  expect(readFileSync(join(state, "paused"), "utf8").trim()).toBe(sha);
  await expect(go("rollback", sha)).rejects.toThrow();
  expect(read()).toBe("old");
});

// F1611
test("a failed copy, open app or failed exchange leaves the app and rollback intact and permits another deliberate attempt", async () => {
  const { sha, go, local, read } = fixture();
  local.fail = "copy";
  await expect(go("promote", sha)).rejects.toThrow("copy failed");
  expect(read()).toBe("old");
  local.fail = "";
  local.running = true;
  await expect(go("promote", sha)).rejects.toThrow("Quit Ore");
  expect(read()).toBe("old");
  local.running = false;
  local.fail = "swap";
  await expect(go("promote", sha)).rejects.toThrow("swap failed");
  expect(read()).toBe("old");
  local.fail = "";
  await go("promote", sha);
  local.fail = "swap";
  await expect(go("rollback", sha)).rejects.toThrow("swap failed");
  expect(read()).toContain("new");
  local.fail = "";
  await go("rollback", sha);
  expect(read()).toBe("old");
});

test("the command line cannot infer a build to install or to restore", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "ore-promote-command-")));
  dirs.push(root);
  const env = { PATH: process.env.PATH, HOME: root, TMPDIR: root, ORE_LIBRARY: join(root, "lib"), ORE_SYNC_HOME: join(root, "sync"), ORE_CLOUD_URL: "http://127.0.0.1:9" };
  for (const cmd of ["app:promote", "app:rollback"]) {
    const r = Bun.spawnSync([process.execPath, "run", cmd], { cwd: join(import.meta.dir, "../../.."), env });
    expect(r.exitCode).not.toBe(0);
    expect(r.stderr.toString()).toContain("full master SHA");
  }
});

test("the final check refuses a changed CLI or a commit gone from master's history even during staging", async () => {
  const { sha, go, local, read } = fixture();
  local.fail = "tamper";
  await expect(go("promote", sha)).rejects.toThrow("staged build changed");
  expect(read()).toBe("old");
  local.fail = "stale";
  await expect(go("promote", sha)).rejects.toThrow("not in master's history");
  expect(read()).toBe("old");
});

test("an interruption after exchange preserves the rollback, which rejects a substituted backup", async () => {
  const { sha, go, state, local, read } = fixture();
  local.fail = "interrupted";
  await expect(go("promote", sha)).rejects.toThrow("interrupted");
  expect(read()).toContain("new");
  local.fail = "";
  const saved = join(state, sha, "Ore.app/Contents/MacOS/ore-cli");
  expect(readFileSync(saved, "utf8")).toBe("old");
  writeFileSync(saved, "substituted");
  await expect(go("rollback", sha)).rejects.toThrow("does not match");
  expect(read()).toContain("new");
  writeFileSync(saved, "old");
  await go("rollback", sha);
  expect(read()).toBe("old");
});

test("a local edit cannot pass as the integrated revision", async () => {
  const { sha, go, repo, read } = fixture();
  writeFileSync(join(repo, "version"), "changed");
  await expect(go("promote", sha)).rejects.toThrow("clean");
  expect(read()).toBe("old");
});

test("a completed rollback interrupted before cleanup can be followed by another checked promotion", async () => {
  const { sha, go, local, read } = fixture();
  await go("promote", sha);
  local.fail = "interrupted";
  await expect(go("rollback", sha)).rejects.toThrow("interrupted");
  expect(read()).toBe("old");
  local.fail = "";
  await go("promote", sha);
  expect(read()).toContain("new");
});

test("an unchanged destination cannot be reported as a successful rollback or lose its backup", async () => {
  const { sha, go, local, read } = fixture();
  await go("promote", sha);
  local.fail = "unchanged";
  await expect(go("rollback", sha)).rejects.toThrow("exchange");
  expect(read()).toContain("new");
  local.fail = "";
  await go("rollback", sha);
  expect(read()).toBe("old");
});

test("a merge cannot publish Ore Cloud and a manual run checks the selected master revision first", () => {
  const source = readFileSync(join(import.meta.dir, "../../../.github/workflows/cloud-deploy.yml"), "utf8");
  const workflow = Bun.YAML.parse(source) as {
    on: Record<string, unknown>; jobs: { deploy: { if: string; steps: { run?: string; env?: Record<string, string> }[] } };
  };
  expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
  expect(workflow.jobs.deploy.if).toContain("github.ref == 'refs/heads/master'");
  const steps = workflow.jobs.deploy.steps;
  const check = steps.findIndex((s) => s.run?.includes("master-checks.ts"));
  const deploy = steps.findIndex((s) => s.run?.includes("wrangler deploy"));
  expect(check).toBeGreaterThan(-1);
  expect(deploy).toBeGreaterThan(check);
  expect(steps[check]?.env?.CANDIDATE).toContain("inputs.revision");
  expect(steps[check]?.env?.CLOUDFLARE_API_TOKEN).toBeUndefined();
});

test("a cloud release needs the tested image, a current master and the full matching revision", async () => {
  const { checkCloud } = await import("../scripts/master-checks");
  const { sha, ci, run } = fixture();
  expect(() => checkCloud(sha.slice(0, 8), sha, run)).toThrow("revision");
  expect(() => checkCloud(sha, "a".repeat(40), run)).toThrow("revision");
  ci.missing = "cloud.yml";
  expect(() => checkCloud(sha, sha, run)).toThrow("cloud.yml");
  ci.missing = "";
  ci.cloud.jobs[0]!.conclusion = "skipped";
  expect(() => checkCloud(sha, sha, run)).toThrow("image");
  ci.cloud.jobs[0]!.conclusion = "success";
  ci.bench.jobs[1]!.conclusion = "failure";
  expect(() => checkCloud(sha, sha, run)).toThrow("stress");
  ci.bench.jobs[1]!.conclusion = "success";
  ci.master = "diverged";
  expect(() => checkCloud(sha, sha, run)).toThrow("moved");
  ci.master = "ahead";
  expect(() => checkCloud(sha, sha, run)).toThrow("moved");
  ci.master = "identical";
  checkCloud(sha, sha, run);
});

test("a busy Mac holds a promotion and never the way back", async () => {
  const { sha, local, go, read } = fixture();
  await go("promote", sha);
  // A build needs free memory. A rollback builds nothing, and a build gone wrong is when the Mac is busiest.
  local.busy = true;
  await go("rollback", sha);
  expect(read()).toBe("old");
  await expect(go("promote", sha)).rejects.toThrow("busy");
  expect(read()).toBe("old");
});
