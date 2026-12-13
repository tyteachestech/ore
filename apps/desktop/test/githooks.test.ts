// The app reinstall hooks (.githooks): only master's changes to apps/desktop/, or to what its compiled
// `ore` is built from (packages/, the root package files; D30), reinstall Ore.app.
// Every worktree shares core.hooksPath, so a commit on a thread's branch must not install that branch.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const hooks = resolve(import.meta.dir, "../../../.githooks");
const tmp = mkdtempSync(join(tmpdir(), "ore-hooks-"));
const marker = join(tmp, "installed");
const lock = join(tmp, "Library/Caches/ore/app-install.lock");
const bin = join(tmp, "bin");
mkdirSync(bin);
// A fake bun: `bun install` notes that dependencies came first; `bun run app:install` records the branch built.
writeFileSync(join(bin, "bun"), `#!/bin/sh\nif [ "$1" = install ]; then touch "${marker}.deps"; else [ -e "${marker}.deps" ] && echo "$(git rev-parse --abbrev-ref HEAD)" >> "${marker}"; fi\n`);
chmodSync(join(bin, "bun"), 0o755);
// As in update-retry.ts, the test installer must never find or relaunch the real Mac app.
writeFileSync(join(bin, "lsappinfo"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
const env = { ...process.env, HOME: tmp, PATH: `${bin}:${process.env.PATH}`, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };

function git(cwd: string, ...args: string[]) {
  const r = Bun.spawnSync(["git", ...args], { cwd, env });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
}
function commit(cwd: string, file: string) {
  mkdirSync(join(cwd, file, ".."), { recursive: true });
  writeFileSync(join(cwd, file), String(Math.random()));
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", file);
}
async function installs(): Promise<string> {
  // Some commits start no install. Once one starts, let it release its lock before the next
  // commit moves HEAD, or the background loop can build that commit too (F1293).
  const started = `${marker}.deps`;
  for (let i = 0; i < 30 && !existsSync(started); i++) await Bun.sleep(50);
  if (!existsSync(started)) return "";
  while (existsSync(lock)) await Bun.sleep(25);
  const out = existsSync(marker) ? (await Bun.file(marker).text()).trim() : "";
  rmSync(marker, { force: true });
  rmSync(started, { force: true });
  return out;
}

const repo = join(tmp, "ore");
mkdirSync(repo);
git(repo, "init", "-q", "-b", "master");
writeFileSync(join(repo, "README"), "ore");
git(repo, "add", "-A");
git(repo, "commit", "-qm", "root");
git(repo, "config", "core.hooksPath", hooks);

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("the local installer signs and verifies the Mac bundle before moving the current app and grants JIT only to the local CLI (F1333, F1335)", () => {
  const tools = join(tmp, "signing");
  const target = join(tmp, "Mac builds");
  const bundle = join(target, "release/bundle/macos/Ore.app");
  const installed = join(tmp, "existing.app");
  mkdirSync(tools);
  mkdirSync(installed);
  // No real build, signing identity or access to the installed app. Only these four commands are available.
  for (const [name, command] of Object.entries({
    bun: 'echo "bun $* identity=$APPLE_SIGNING_IDENTITY"',
    codesign: 'echo "codesign $*"; if [ "$1" = --verify ]; then exit "$VERIFY_STATUS"; fi',
    trash: 'echo "trash $1"',
    ditto: 'echo "copy $1 to $2"',
  })) writeFileSync(join(tools, name), `#!/bin/sh\n${command}\n`, { mode: 0o755 });
  const desktop = join(import.meta.dir, "..");
  const entry = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8")).scripts["app:install"];
  expect(entry).toBe("sh scripts/install-mac.sh");
  const script = readFileSync(join(desktop, "scripts/install-mac.sh"), "utf8").replaceAll("/Applications/Ore.app", "$INSTALLED");
  const run = (verify: number, identity = "") => {
    const r = Bun.spawnSync(["/bin/sh", "-c", script], {
      env: { PATH: tools, CARGO_TARGET_DIR: target, INSTALLED: installed, APPLE_SIGNING_IDENTITY: identity, VERIFY_STATUS: String(verify) },
    });
    return { exit: r.exitCode, calls: r.stdout.toString().trim().split("\n") };
  };
  const build = "bun run tauri build --config src-tauri/tauri.release.json --bundles app";
  const sign = "codesign --force --sign - --options runtime";
  const plist = "src-tauri/ore-cli.entitlements.plist";
  const check = `codesign --verify --deep --strict ${bundle}`;
  const local = [
    `${build} --no-sign identity=`,
    `${sign} --entitlements ${plist} ${bundle}/Contents/MacOS/ore-cli`,
    `${sign} ${bundle}`,
    check,
  ];
  const replace = [`trash ${installed}`, `copy ${bundle} to ${installed}`];
  expect(run(0)).toEqual({ exit: 0, calls: [...local, ...replace] });
  expect(run(0, "-").calls).toEqual([`${local[0]}-`, ...local.slice(1), ...replace]);
  expect(run(1)).toEqual({ exit: 1, calls: local });
  expect(run(0, "Other identity")).toEqual({ exit: 0, calls: [`${build} identity=Other identity`, check, ...replace] });
  expect(run(1, "Other identity")).toEqual({ exit: 1, calls: [`${build} identity=Other identity`, check] });
  const contents = readFileSync(join(desktop, plist), "utf8");
  expect(contents.match(/<dict>([\s\S]*)<\/dict>/)?.[1]?.replace(/\s/g, "")).toBe("<key>com.apple.security.cs.allow-jit</key><true/>");
});

describe("app reinstall hooks", () => {
  test("a commit on master touching apps/desktop installs dependencies, then reinstalls", async () => {
    commit(repo, "apps/desktop/a.ts");
    expect(await installs()).toBe("master");
  });

  test("a commit to the CLI's code or the lockfile reinstalls too, since the app carries a compiled ore", async () => {
    commit(repo, "packages/core/a.ts");
    expect(await installs()).toBe("master");
    commit(repo, "bun.lock");
    expect(await installs()).toBe("master");
  });

  test("a commit elsewhere on master does not inherit the preceding install (F1293)", async () => {
    commit(repo, "apps/desktop/before-docs.ts");
    expect(await installs()).toBe("master");
    commit(repo, "docs/a.md");
    expect(await installs()).toBe("");
  });

  test("a commit on a branch worktree never installs the branch", async () => {
    const wt = join(tmp, "ore-topic");
    git(repo, "worktree", "add", "-q", "-b", "topic", wt);
    commit(wt, "apps/desktop/b.ts");
    expect(await installs()).toBe("");
  });

  test("pulling desktop changes into master reinstalls after the original commit finishes (F-new-install-pull-guard)", async () => {
    const clone = join(tmp, "clone");
    git(tmp, "clone", "-q", repo, clone);
    git(clone, "config", "core.hooksPath", hooks);
    commit(repo, "apps/desktop/c.ts");
    expect(await installs()).toBe("master");
    git(clone, "pull", "-q", "--ff-only");
    expect(await installs()).toBe("master");
    // A clone, a commit, a pull and two waits for the installer can exceed bun's 5 s on a busy runner (F855).
  }, 20_000);
});

// F662: an installer killed mid-run left its lock behind, and every later pass skipped until it was removed by hand.
describe("the installer's lock", () => {
  const started = (pid: number) => Bun.spawnSync(["ps", "-o", "lstart=", "-p", String(pid)]).stdout.toString().replace(/\n$/, "");
  const hold = (owner?: string, minutesAgo = 0) => {
    rmSync(lock, { recursive: true, force: true });
    mkdirSync(lock, { recursive: true });
    if (owner !== undefined) writeFileSync(join(lock, "owner"), owner);
    const t = new Date(Date.now() - minutesAgo * 60_000);
    utimesSync(lock, t, t);
  };
  afterAll(() => rmSync(lock, { recursive: true, force: true }));

  test("a lock whose owner is gone is taken over, and the install runs", async () => {
    const dead = Bun.spawnSync(["sh", "-c", "echo $$"]).stdout.toString().trim();
    hold(`${dead} Mon Jan  1 00:00:00 2024`);
    commit(repo, "apps/desktop/d.ts");
    expect(await installs()).toBe("master");
    expect(existsSync(lock)).toBe(false);
  });

  test("a live owner keeps its lock: the pid alone is not enough, its start time must match too", async () => {
    hold(`${process.pid} ${started(process.pid)}`);
    commit(repo, "apps/desktop/e.ts");
    expect(await installs()).toBe("");
    expect(existsSync(join(lock, "owner"))).toBe(true);
    // The same pid with another start time is a reused pid: its owner is gone.
    hold(`${process.pid} Mon Jan  1 00:00:00 2024`);
    commit(repo, "apps/desktop/f.ts");
    expect(await installs()).toBe("master");
  });

  test("a lock with no owner (an older hook's, or Ore Nightly's) is kept while young and taken over when old", async () => {
    hold(undefined, 5);
    commit(repo, "apps/desktop/g.ts");
    expect(await installs()).toBe("");
    hold(undefined, 3 * 60);
    commit(repo, "apps/desktop/h.ts");
    expect(await installs()).toBe("master");
  });
});
