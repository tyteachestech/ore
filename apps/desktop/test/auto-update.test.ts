// Never let these tests talk to launchd, GitHub or a phone, even if the old updater returns.
import { afterAll, expect, test } from "bun:test";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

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

// F1610
test("the old updater never pulls, retries a failed install, contacts a phone or advances a build marker", () => {
  const job = "../scripts/auto-update.ts";
  expect(run(job, "run").exitCode).toBe(0);
  expect(run(job, "install").exitCode).not.toBe(0);
  expect(existsSync(attempts)).toBe(false);
  for (const file of ["app-built", "phone-built"]) expect(readFileSync(join(cache, file), "utf8")).toBe("old");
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
  // F-new-nightly-stub-time: first launch of each fresh script can take seconds on Mac.
  // Exercise every PATH lookup and child process with one executable under all six names.
  const stub = join(home, "nightly-tool");
  writeFileSync(stub, `#!/bin/sh
case "\${0##*/}" in
  memory_pressure) echo "System-wide memory free percentage: 80%" ;;
  ps|osascript|codesign) exit 0 ;;
  git) case "$*" in *--abbrev-ref*) echo master ;; *) echo new ;; esac ;;
  bun)
    if [ "$1 $2 $3" = "run tauri build" ] && [ "$TEST_BUILD" = fail ]; then
      echo "$CARGO_TARGET_DIR $*" > "$HOME/nightly-build"
      exit 1
    fi
    if [ "$1" = scripts/check-bundle.ts ]; then
      echo "Checked bundled helper in 1247 ms."
      echo "Checked bundled app in 877 ms."
    fi ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  for (const name of ["memory_pressure", "ps", "osascript", "git", "bun", "codesign"]) linkSync(stub, join(tools, name));
  const nightly = (build: "fail" | "check") => {
    const start = performance.now();
    const result = Bun.spawnSync([process.execPath, join(scripts, "nightly.ts"), "--mac"], {
      cwd: repo, env: { HOME: home, PATH: tools, TEST_BUILD: build, ORE_LIBRARY: join(home, "lib"), ORE_SYNC_HOME: join(home, "sync"), ORE_CLOUD_URL: "http://127.0.0.1:9" },
    });
    expect(result.exitCode, `Nightly ${build} after ${Math.round(performance.now() - start)} ms: ${result.signalCode ?? result.stderr.toString()}`).toBe(0);
    return result.stdout.toString();
  };
  // F-new-nightly-failure-message
  expect(nightly("fail")).toContain("the build failed:");
  expect(readFileSync(join(home, "nightly-build"), "utf8")).toContain("target-nightly run tauri build --features webdriver");
  expect(existsSync(join(home, "retry"))).toBe(false);

  // The build checks both signed executables before the first window. Keep their times in the
  // report even though this test deliberately supplies no actual Mac app to launch.
  const report = nightly("check");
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
