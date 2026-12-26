#!/usr/bin/env bun
// Reads the paired iPhone's build, builds locally, or installs that build when Tyler asks for one (D433, amended).
// A build number can match another branch's commit count. It cannot prove what's safe to restore, and no way back is kept.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { check } from "../../desktop/scripts/mac-load";

const phone = resolve(import.meta.dir, "..");
const gen = join(phone, "src-tauri/gen/apple");
const BUNDLE = "com.tylerpoelking.ore.phone";

/** What shapes the generated Xcode project: the files ios:init reads, and the names of the Swift files it adds. */
export function inputsStamp(read: (path: string) => string, list: (dir: string) => string[]): string {
  const h = createHash("sha256");
  for (const f of ["scripts/share-target.ts", "scripts/launch-screen.ts", "src-tauri/Entitlements.ios.plist", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "package.json"])
    h.update(`${f}\n${read(f)}\n`);
  for (const d of ["ios", "share"]) h.update(`${d}: ${list(d).sort().join(",")}\n`);
  return h.digest("hex");
}

/** Removes the generated Xcode project and the old copies earlier installs kept beside it: 0.5 GB each, used by nothing. */
export function clearProject(gen: string) {
  const dir = dirname(gen), name = basename(gen);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (f === name || f.startsWith(`${name}-old-`)) rmSync(join(dir, f), { recursive: true, force: true });
}

type Device = { identifier: string; hardwareProperties: { reality: string; platform: string; deviceType: string; udid: string }; deviceProperties: { name: string }; connectionProperties: { pairingState: string } };

/** The paired physical iPhone in `devicectl list devices --json-output`. */
export function pickIphone(json: { result: { devices: Device[] } }): { udid: string; name: string } | undefined {
  const d = json.result.devices.find((d) => d.hardwareProperties.reality === "physical" && d.hardwareProperties.deviceType === "iPhone" && d.connectionProperties.pairingState === "paired");
  return d && { udid: d.hardwareProperties.udid, name: d.deviceProperties.name };
}

export function describe(installed: string | undefined, here: number): string {
  if (!installed) return "Ore isn't on the phone.";
  // Tauri writes the build number after the version: 0.1.0.614. A plain 0.1.0 predates numbered builds.
  const m = installed.match(/^\d+\.\d+\.\d+\.(\d+)$/);
  const n = Number(m?.[1]);
  if (!m) return `The phone runs build ${installed}, from before builds were numbered by commit: assume it's old.`;
  return n === here ? `The phone runs build ${n}, the same number as this checkout. This does not verify the commit.` : n < here ? `The phone runs build ${n}, ${here - n} commits behind this checkout (${here}).` : `The phone runs build ${n}, ahead of this checkout (${here}).`;
}

function sh(cmd: string[], cwd = phone, live = false) {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", stdio: live ? "inherit" : "pipe" });
  if (r.status !== 0) throw new Error(`${cmd.join(" ")} failed${live ? "" : `:\n${r.stdout}${r.stderr}`}`);
  return (r.stdout ?? "").trim();
}

function devicectl<T>(args: string[]): T {
  const out = join(mkdtempSync(join(tmpdir(), "ore-phone-")), "out.json");
  sh(["xcrun", "devicectl", ...args, "--json-output", out]);
  return JSON.parse(readFileSync(out, "utf8"));
}

function installedVersion(udid: string): string | undefined {
  const r = devicectl<{ result: { apps: { bundleVersion?: string }[] } }>(["device", "info", "apps", "--device", udid, "--bundle-id", BUNDLE]);
  return r.result.apps[0]?.bundleVersion;
}

/** What one run does. An install is never the default: it replaces the app on his phone, so it is asked for by name. */
export function mode(args: string[]): "status" | "build" | "install" {
  const m = args.length === 1 ? ({ "--status": "status", "--build-only": "build", "--install": "install" } as const)[args[0]!] : undefined;
  if (!m) throw new Error("Say which: --status reads the phone's build, --build-only builds locally, --install builds and puts it on the paired iPhone (only when Tyler asks for it).");
  return m;
}

function main() {
  const what = mode(process.argv.slice(2));
  if (what === "status") {
    const iphone = pickIphone(devicectl(["list", "devices"]));
    if (!iphone) throw new Error("No paired iPhone: pair it once in Xcode › Devices and Simulators.");
    console.log(describe(installedVersion(iphone.udid), Number(sh(["git", "rev-list", "--count", "HEAD"]))));
    return;
  }
  // Found before the build, so a missing phone costs seconds and not a whole build.
  const iphone = what === "install" ? pickIphone(devicectl(["list", "devices"])) : undefined;
  if (what === "install" && !iphone) throw new Error("No paired iPhone: pair it once in Xcode › Devices and Simulators.");

  const why = check(true);
  if (why) throw new Error(why);
  const build = Number(sh(["git", "rev-list", "--count", "HEAD"]));
  // A development fixture must never be baked into a signed archive.
  delete process.env.ORE_PHONE_LIBRARY;
  const stamp = inputsStamp((f) => readFileSync(join(phone, f), "utf8"), (d) => readdirSync(join(phone, d)));
  const stampFile = join(gen, ".ore-inputs");
  if (!existsSync(stampFile) || readFileSync(stampFile, "utf8") !== stamp) {
    if (existsSync(gen)) console.log("The Xcode project was older than what shapes it: writing a new one.");
    clearProject(gen);
    sh(["env", "CI=true", "bun", "run", "ios:init"], phone, true);
    writeFileSync(stampFile, stamp);
  }
  sh(["bun", "run", "tauri", "ios", "build", "--debug", "--build-number", String(build)], phone, true);
  if (!iphone) return console.log(`Built ${build} locally. The iPhone has not changed.`);
  sh(["xcrun", "devicectl", "device", "install", "app", "--device", iphone.udid, join(gen, "build/arm64/Ore.ipa")], phone, true);
  console.log(describe(installedVersion(iphone.udid), build));
}

if (import.meta.main) {
  try { main(); }
  catch (e) { console.error((e as Error).message); process.exitCode = 1; }
}
