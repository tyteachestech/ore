#!/bin/sh
set -eu

app="/Applications/Ore.app"
bundle="${CARGO_TARGET_DIR:-$HOME/Library/Caches/ore/target}/release/bundle/macos/Ore.app"
build_app() {
  bun run tauri build --config src-tauri/tauri.release.json --bundles app "$@"
}

if [ "${APPLE_SIGNING_IDENTITY:--}" = "-" ]; then
  # Tauri shares one entitlements file across the app and its helpers. Only Bun needs JIT.
  # Sign the local copy from the inside out, keeping the hardened runtime on both executables.
  build_app --no-sign
  codesign --force --sign - --options runtime --entitlements src-tauri/ore-cli.entitlements.plist "$bundle/Contents/MacOS/ore-cli"
  codesign --force --sign - --options runtime "$bundle"
else
  build_app
fi
codesign --verify --deep --strict "$bundle"
if [ -e "$app" ]; then trash "$app"; fi
ditto "$bundle" "$app"
