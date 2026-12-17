// `bun run phone:install` (apps/phone/scripts/install.ts). Retro 2026-11-15: a stale Xcode project broke a phone
// build, and version 0.1.0 never said which build the phone ran.
import { expect, test } from "bun:test";
import { describe as say, inputsStamp, mode, pickIphone } from "../../phone/scripts/install";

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
  expect(() => mode([])).toThrow("--install");
  expect(() => mode(["--install", "--status"])).toThrow();
});
