#!/usr/bin/env bun
// LaunchAgents already point here. Do not fetch, run a hook, change an install marker or touch a phone.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

if (import.meta.main) {
  const label = "com.tylerpoelking.ore.auto-update";
  const cmd = process.argv[2];
  if (cmd === "run") console.log("Automatic Ore installs are paused.");
  else if (cmd === "uninstall") {
    spawnSync("launchctl", ["bootout", `gui/${process.getuid?.()}/${label}`]);
    rmSync(join(homedir(), "Library/LaunchAgents", `${label}.plist`), { force: true });
    console.log(`removed ${label}`);
  } else {
    console.error("Automatic Ore installs are paused. See docs/WORKFLOW.md for promotion or run bun run auto-update uninstall.");
    process.exitCode = 1;
  }
}
