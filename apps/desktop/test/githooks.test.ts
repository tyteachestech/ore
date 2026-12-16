// Git may still have core.hooksPath set. Run real commits and a pull in a disposable
// checkout with no access to the installed apps, even if an old hook runs.
import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const hooks = resolve(import.meta.dir, "../../../.githooks");
const tmp = mkdtempSync(join(tmpdir(), "ore-hooks-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("committing and pulling desktop or CLI changes into master never starts an install", () => {
  const bin = join(tmp, "bin");
  mkdirSync(bin);
  for (const name of ["bun", "lsappinfo", "open", "osascript"])
    writeFileSync(join(bin, name), '#!/bin/sh\ntouch "$HOME/attempt"\nexit 1\n', { mode: 0o755 });
  const env = {
    HOME: tmp, PATH: `${bin}:${process.env.PATH}`, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t",
    GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ORE_INSTALL_RETRY: "1",
  };
  function git(cwd: string, ...args: string[]) {
    const r = Bun.spawnSync(["git", "-c", `core.hooksPath=${hooks}`, ...args], { cwd, env });
    if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  }
  const origin = join(tmp, "origin"), local = join(tmp, "local");
  git(tmp, "init", "-q", "-b", "master", origin);
  git(origin, "commit", "--allow-empty", "-qm", "root");
  git(tmp, "clone", "-q", origin, local);
  for (const file of ["apps/desktop/a.ts", "packages/cli/b.ts", "bun.lock"]) {
    mkdirSync(join(origin, file, ".."), { recursive: true });
    writeFileSync(join(origin, file), "changed");
    git(origin, "add", file);
    git(origin, "commit", "-qm", file);
  }
  git(local, "pull", "-q", "--ff-only");
  expect(readFileSync(join(local, "packages/cli/b.ts"), "utf8")).toBe("changed");
  expect(existsSync(join(tmp, "Library/Caches/ore"))).toBe(false);
  expect(existsSync(join(tmp, "attempt"))).toBe(false);
});

test("the local builder signs and verifies the Mac bundle without installing it and grants JIT only to the local CLI (F1333, F1335)", () => {
  const tools = join(tmp, "signing");
  const target = join(tmp, "Mac builds");
  const bundle = join(target, "release/bundle/macos/Ore.app");
  mkdirSync(tools);
  // No real build, signing identity or access to the installed app. Only these four commands are available.
  for (const [name, command] of Object.entries({
    bun: 'echo "bun $* identity=$APPLE_SIGNING_IDENTITY"; if [ "$1" = scripts/check-bundle.ts ]; then exit "$HELPER_STATUS"; fi',
    codesign: 'echo "codesign $*"; if [ "$1" = --verify ]; then exit "$VERIFY_STATUS"; fi',
    trash: 'echo "trash $1"',
    ditto: 'echo "copy $1 to $2"',
  })) writeFileSync(join(tools, name), `#!/bin/sh\n${command}\n`, { mode: 0o755 });
  const desktop = join(import.meta.dir, "..");
  const entry = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8")).scripts["app:build"];
  expect(entry).toBe("sh scripts/build-mac.sh");
  const script = join(desktop, "scripts/build-mac.sh");
  let helperStatus = 0;
  const run = (verify: number, identity = "", ...args: string[]) => {
    const r = Bun.spawnSync(["/bin/sh", script, ...args], {
      env: { PATH: tools, CARGO_TARGET_DIR: target, HOME: tmp, APPLE_SIGNING_IDENTITY: identity, VERIFY_STATUS: String(verify), HELPER_STATUS: String(helperStatus) },
    });
    return { exit: r.exitCode, calls: r.stdout.toString().trim().split("\n") };
  };
  const build = "bun run tauri build --config src-tauri/tauri.release.json --bundles app";
  const sign = "codesign --force --sign - --options runtime";
  const plist = "src-tauri/ore-cli.entitlements.plist";
  const check = `codesign --verify --deep --strict ${bundle}`;
  const smoke = (app: string, identity: string) => `bun scripts/check-bundle.ts ${app} identity=${identity}`;
  const local = [
    `${build} --no-sign identity=`,
    `${sign} --entitlements ${plist} ${bundle}/Contents/MacOS/ore-cli`,
    `${sign} ${bundle}`,
    check,
  ];
  expect(run(0)).toEqual({ exit: 0, calls: [...local, smoke(bundle, "")] });
  expect(run(0, "-").calls).toEqual([`${local[0]}-`, ...local.slice(1), smoke(bundle, "-")]);
  expect(run(1)).toEqual({ exit: 1, calls: local });
  expect(run(0, "Other identity")).toEqual({ exit: 0, calls: [`${build} identity=Other identity`, check, smoke(bundle, "Other identity")] });
  expect(run(1, "Other identity")).toEqual({ exit: 1, calls: [`${build} identity=Other identity`, check] });
  // A launch measurement must include the same local signing as the release build,
  // without using an Apple identity or ever targeting the everyday app.
  const nightly = join(target, "release/bundle/macos/Ore Nightly.app");
  const probe = [
    "bun run tauri build --features webdriver --config src-tauri/tauri.release.json --config src-tauri/tauri.nightly.json --bundles app --no-sign identity=-",
    `${sign} --entitlements ${plist} ${nightly}/Contents/MacOS/ore-cli`,
    `${sign} ${nightly}`,
    `codesign --verify --deep --strict ${nightly}`,
  ];
  expect(run(0, "Other identity", "--nightly")).toEqual({ exit: 0, calls: [...probe, smoke(nightly, "-")] });
  helperStatus = 23;
  expect(run(0).exit).toBe(23);
  expect(run(0, "", "--nightly").exit).toBe(23);
  expect(run(1, "", "--nightly")).toEqual({ exit: 1, calls: probe });
  const contents = readFileSync(join(desktop, plist), "utf8");
  expect(contents.match(/<dict>([\s\S]*)<\/dict>/)?.[1]?.replace(/\s/g, "")).toBe("<key>com.apple.security.cs.allow-jit</key><true/>");
});

test("the Mac packaging job checks the helper inside the finished app", () => {
  const action = readFileSync(join(import.meta.dir, "../../../.github/workflows/release.yml"), "utf8");
  expect(action).toContain("bun apps/desktop/scripts/check-bundle.ts target/release/bundle/macos/Ore.app");
  expect(action).not.toContain("ls apps/desktop/src-tauri/binaries/");
});
