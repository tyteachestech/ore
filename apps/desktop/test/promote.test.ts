// The public promotion command on a disposable install. Git, the filesystem and the
// candidate's CLI are real. GitHub, the heavy builds and system tools stay offline.
import { afterAll, afterEach, expect, test } from "bun:test";
import { cpSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { promote, type Run } from "../scripts/promote";

// F-new-promote-stub-time: execute the helper at every candidate path, but pay for the first
// launch of one generated script. Staging still makes an independent copy for every attempt.
const tools = mkdtempSync(join(tmpdir(), "ore-promotion-helper-"));
const helper = join(tools, "ore-cli");
writeFileSync(helper, "#!/bin/sh\necho new\n", { mode: 0o755 });
afterAll(() => rmSync(tools, { recursive: true, force: true }));

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixtureGitOutput(step: string, result: Bun.SyncSubprocess<"pipe", "pipe">) {
  // A killed process has a null exit code. Its empty output is not a commit or a clean status.
  if (!result.success) throw new Error(`Fixture git ${step} failed (${result.signalCode ?? result.exitCode}). ${result.stderr.toString()}`.trim());
  return result.stdout.toString().trim();
}

test("the promotion fixture reports a stopped Git command at its own step", () => {
  const stopped = Bun.spawnSync(["/bin/sh", "-c", "kill -TERM $$"]);
  expect(() => fixtureGitOutput("rev-parse", stopped)).toThrow("Fixture git rev-parse failed (SIGTERM)");
});

function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "ore install test-")));
  dirs.push(root);
  const repo = join(root, "repo"), applications = join(root, "Applications"), state = join(root, "releases");
  const app = join(applications, "Ore.app"), cli = join(app, "Contents/MacOS/ore-cli");
  mkdirSync(repo);
  mkdirSync(join(app, "Contents/MacOS"), { recursive: true });
  writeFileSync(cli, "old", { mode: 0o755 });
  writeFileSync(join(app, "Contents/MacOS/ore"), "old shell", { mode: 0o755 });
  const env = { HOME: root, PATH: process.env.PATH, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
  function localGit(cmd: string[], cwd?: string) {
    return fixtureGitOutput(cmd[1]!, Bun.spawnSync(cmd, { cwd, env }));
  }
  const git = (...args: string[]) => localGit(["git", ...args], repo);
  git("init", "-q", "-b", "master");
  writeFileSync(join(repo, "version"), "new");
  git("add", "version");
  git("commit", "-qm", "candidate");
  const sha = git("rev-parse", "HEAD");
  const result = (names: string[]) => ({
    headSha: sha, headBranch: "master", event: "push", status: "completed", conclusion: "success",
    jobs: names.map((name) => ({ name, status: "completed", conclusion: "success" })),
  });
  const ci = {
    master: sha,
    test: result(["test", "test-tz", ...Array.from({ length: 16 }, (_, i) => `e2e (${i + 1}/16)`)]),
    bench: result(["bench", "stress"]),
    cloud: result(["image"]),
    missing: "",
  };
  const local = { fail: "", moved: false, running: false, busy: false, checks: [] as string[] };
  const run: Run = (cmd, opts = {}) => {
    if (cmd[0] === "git") return localGit(cmd, opts.cwd);
    if (cmd[0] === "gh") {
      if (cmd[1] === "api" && cmd.includes("repos/tyteachestech/ore/commits/master")) return ci.master;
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
    if (cmd[0] === "swiftc") return "";
    if (cmd[0] === "ditto") {
      if (local.fail === "copy") throw new Error("copy failed");
      cpSync(cmd[1]!, cmd[2]!, { recursive: true });
      if (local.fail === "stale") ci.master = "b".repeat(40);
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
    if (cmd[0] === "codesign") {
      expect(cmd).toContain("--strict");
      expect(cmd).toContain('=identifier "com.tylerpoelking.ore"');
      return "";
    }
    if (cmd[0] === "bun" && cmd[1] === "apps/desktop/scripts/mac-load.ts") {
      if (local.busy) throw new Error("The Mac is busy: wait for the testers to finish.");
      return "";
    }
    if (cmd[0] === "bun") {
      const { cwd, env: build } = opts;
      expect(cwd).not.toBe(repo);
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
        if (local.fail === "moved during check") ci.master = "b".repeat(40);
        if (local.fail === "changed during check") writeFileSync(join(cmd[2]!, "Contents/MacOS/ore-cli"), "changed");
        local.checks.push("staged helper");
        return "";
      }
      if (step === "run app:build") {
        const bin = join(build!.CARGO_TARGET_DIR!, "release/bundle/macos/Ore.app/Contents/MacOS");
        mkdirSync(bin, { recursive: true });
        writeFileSync(join(bin, "ore"), "new shell", { mode: 0o755 });
        linkSync(helper, join(bin, "ore-cli"));
        return "";
      }
      if (step === "run release:check" || step === "run bench:ux --rounds 5") {
        const bin = step === "run release:check" ? build!.ORE_BRIDGE_BIN! : build!.ORE_BIN!;
        // F-new-promote-candidate-exit
        expect(bin).toBe(join(build!.CARGO_TARGET_DIR!, "release/bundle/macos/Ore.app/Contents/MacOS/ore-cli"));
        const start = performance.now();
        const result = Bun.spawnSync([bin], { cwd, env: build });
        expect(result.exitCode, `${step} helper after ${Math.round(performance.now() - start)} ms: ${result.signalCode ?? result.stderr.toString()}`).toBe(0);
        expect(result.stdout.toString().trim()).toBe("new");
        local.checks.push(step);
        if (local.moved) ci.master = "a".repeat(40);
        return "";
      }
    }
    throw new Error(`unexpected ${cmd.join(" ")}`);
  };
  return { sha, ci, run, local, state, app, repo, read: () => readFileSync(cli, "utf8"), go: (...args: string[]) => promote(args, { repo, applications, state, run }) };
}

test("promotion requires an explicit full SHA and refuses a stale commit before building", async () => {
  const f = fixture();
  await expect(f.go("promote")).rejects.toThrow("full");
  await expect(f.go("promote", f.sha.slice(0, 8))).rejects.toThrow("full");
  await expect(f.go("promote", "0".repeat(40))).rejects.toThrow("HEAD");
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
  await expect(go("promote", sha)).rejects.toThrow("e2e (16/16)");
  expect(read()).toBe("old");
});

// F1860. Each independent candidate builds and checks a real Git checkout. Only the
// successful install and its rollback need to share a fixture and a test deadline.
for (const [failure, reason] of [
  ["staged start", "helper failed"],
  ["moved during check", "Master moved"],
  ["changed during check", "staged build changed"],
] as const) {
  test(`a signed helper must leave the current app intact on failure (${failure})`, async () => {
    const { sha, go, local, read } = fixture();
    local.fail = failure;
    await expect(go("promote", sha)).rejects.toThrow(reason);
    expect(read()).toBe("old");
  });
}

test("a signed helper must work in the staged app before it can replace the current one", async () => {
  const { sha, go, local } = fixture();
  await go("promote", sha);
  await go("rollback", sha);
  expect(local.checks).toEqual(["run release:check", "run bench:ux --rounds 5", "staged helper"]);
});

test("a WebKit smoke failure or a missed native timing leaves the working app alone", async () => {
  const { sha, local, go, read } = fixture();
  local.fail = "run release:check";
  await expect(go("promote", sha)).rejects.toThrow("failed run release:check");
  local.fail = "run bench:ux --rounds 5";
  await expect(go("promote", sha)).rejects.toThrow("failed run bench:ux");
  expect(read()).toBe("old");
});

// F1719
test("check-only runs both local checks without installing, and movement during a build invalidates the result", async () => {
  const { sha, local, go, read } = fixture();
  await go("promote", sha, "--check");
  expect(local.checks).toEqual(["run release:check", "run bench:ux --rounds 5"]);
  expect(read()).toBe("old");
  local.moved = true;
  await expect(go("promote", sha)).rejects.toThrow("Master moved");
  expect(read()).toBe("old");
});

test("promotion and offline rollback exchange the entire app and CLI together", async () => {
  const { sha, ci, app, go, read } = fixture();
  const shell = () => readFileSync(join(app, "Contents/MacOS/ore"), "utf8");
  await go("promote", sha);
  expect([shell(), read()]).toEqual(["new shell", "#!/bin/sh\necho new\n"]);
  ci.missing = "test.yml";
  await go("rollback", sha);
  expect([shell(), read()]).toEqual(["old shell", "old"]);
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

test("the final check refuses a changed CLI or a different master even during staging", async () => {
  const { sha, go, local, read } = fixture();
  local.fail = "tamper";
  await expect(go("promote", sha)).rejects.toThrow("staged build changed");
  expect(read()).toBe("old");
  local.fail = "stale";
  await expect(go("promote", sha)).rejects.toThrow("Master moved");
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
  ci.master = "b".repeat(40);
  expect(() => checkCloud(sha, sha, run)).toThrow("moved");
  ci.master = sha;
  checkCloud(sha, sha, run);
});

test("a busy Mac holds a promotion and never the way back", async () => {
  const { sha, local, go, read } = fixture();
  await go("promote", sha);
  // The load check keeps the timing honest. A rollback times nothing, and a build gone wrong is when the Mac is busiest.
  local.busy = true;
  await go("rollback", sha);
  expect(read()).toBe("old");
  await expect(go("promote", sha)).rejects.toThrow("busy");
  expect(read()).toBe("old");
});
