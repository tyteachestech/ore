// `bun run phone:install` (apps/phone/scripts/install.ts). Retro 2026-11-15: a stale Xcode project broke a phone
// build, and version 0.1.0 never said which build the phone ran.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearProject, describe as say, inputsStamp, mode, pickIphone, runsThere } from "../../phone/scripts/install";

test("the Xcode project is rewritten when a Swift file is added or what ios:init reads changes", () => {
  const files: Record<string, string> = { "scripts/share-target.ts": "a", "src-tauri/Entitlements.ios.plist": "b", "src-tauri/tauri.conf.json": "c", "src-tauri/Cargo.toml": "d", "package.json": "e" };
  const dirs: Record<string, string[]> = { ios: ["Hear.swift"], share: ["ShareViewController.swift"] };
  const stamp = () => inputsStamp((f) => files[f]!, (d) => dirs[d]!);
  const first = stamp();
  expect(stamp()).toBe(first);
  dirs.ios = ["Hear.swift", "Undo.swift"];
  const second = stamp();
  expect(second).not.toBe(first);
  files["scripts/share-target.ts"] = "a2";
  expect(stamp()).not.toBe(second);
});

test("reads status from the paired iPhone", () => {
  const dev = (type: string, reality: string, udid: string, pairingState = "paired") => ({
    identifier: udid, hardwareProperties: { reality, platform: type === "iPhone" ? "iOS" : "watchOS", deviceType: type, udid },
    deviceProperties: { name: udid }, connectionProperties: { pairingState },
  });
  const json = { result: { devices: [dev("appleWatch", "physical", "w"), dev("iPhone", "simulated", "s"), dev("iPhone", "physical", "old", "unpaired"), dev("iPhone", "physical", "p")] } };
  expect(pickIphone(json)?.udid).toBe("p");
  expect(pickIphone({ result: { devices: [] } })).toBeUndefined();
});

test("says which build the phone runs and how far behind it is", () => {
  expect(say("0.1.0.2500", 2510)).toContain("10 commits behind");
  expect(say("0.1.0.2510", 2510)).toContain("does not verify the commit");
  expect(say("0.1.0", 2510)).toContain("assume it's old");
  expect(say(undefined, 2510)).toContain("isn't on the phone");
});

test("an install is asked for by name, and the bare command still refuses", () => {
  expect(mode(["--status"])).toBe("status");
  expect(mode(["--build-only"])).toBe("build");
  expect(mode(["--install"])).toBe("install");
  expect(mode(["--install-if-closed"])).toBe("install-if-closed");
  expect(() => mode([])).toThrow("--install");
  expect(() => mode(["--install", "--status"])).toThrow();
});

test("Ore running on the iPhone is seen, and another app isn't taken for it", () => {
  const on = (...apps: string[]) => runsThere({ result: { runningProcesses: [{}, { executable: "file:///sbin/launchd" }, ...apps.map((a) => ({ executable: `file:///private/var/containers/Bundle/Application/DBB3/${a}` }))] } });
  expect(on("Ore.app/Ore")).toBe(true);
  expect(on("Camera.app/Camera", "Core.app/Core")).toBe(false);
});

test("a rewritten Xcode project leaves no old copy behind, and takes the ones earlier installs left", () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-gen-"));
  const gen = join(dir, "apple");
  for (const d of ["apple", "apple-old-1794958562116", "apple-old-1797882163617", "schemas"]) {
    mkdirSync(join(dir, d, "build"), { recursive: true });
    writeFileSync(join(dir, d, "build/x"), "x");
  }
  clearProject(gen);
  expect(readdirSync(dir)).toEqual(["schemas"]);
  expect(existsSync(join(dir, "schemas/build/x"))).toBe(true);
  clearProject(gen); // the next run finds nothing to clear
  expect(readdirSync(dir)).toEqual(["schemas"]);
});
