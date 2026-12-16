#!/bin/sh
set -eu

# Build and verify only. Promotion runs this in its private target before any swap.
if [ "${1:-}" = "--nightly" ]; then
  # Measure the same local signature as the candidate. Never request an Apple identity.
  export APPLE_SIGNING_IDENTITY=-
  export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/Library/Caches/ore/target-nightly}"
  bundle="$CARGO_TARGET_DIR/release/bundle/macos/Ore Nightly.app"
  set -- --features webdriver --config src-tauri/tauri.release.json --config src-tauri/tauri.nightly.json
else
  bundle="${CARGO_TARGET_DIR:-$HOME/Library/Caches/ore/target}/release/bundle/macos/Ore.app"
  set -- --config src-tauri/tauri.release.json
fi

if [ "${APPLE_SIGNING_IDENTITY:--}" = "-" ]; then
  # Tauri shares one entitlements file across the app and its helpers. Only Bun needs JIT.
  # Sign the local copy from the inside out, keeping the hardened runtime on both executables.
  bun run tauri build "$@" --bundles app --no-sign
  codesign --force --sign - --options runtime --entitlements src-tauri/ore-cli.entitlements.plist "$bundle/Contents/MacOS/ore-cli"
  codesign --force --sign - --options runtime "$bundle"
else
  bun run tauri build "$@" --bundles app
fi
codesign --verify --deep --strict "$bundle"
# Verify the installed layout and runtime permissions, including the CLI's Mac file policy.
bun scripts/check-bundle.ts "$bundle"
