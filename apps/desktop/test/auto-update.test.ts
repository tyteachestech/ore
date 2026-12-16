// Never let these tests talk to launchd, GitHub or a phone, even if the old updater returns.
import { afterAll, expect, test } from "bun:test";
import { copyFileSync, symlinkSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// F-new-automatic-installs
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

test("the legacy phone installer refuses before reaching any device", () => {
  const result = run("../../phone/scripts/install.ts");
  expect(result.exitCode).not.toBe(0);
  expect(result.stderr.toString()).toContain("paused");
  expect(existsSync(attempts)).toBe(false);
});
