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

# Tauri applies a single entitlements file to every executable. Only the Bun
# helper needs JIT. Keep the hardened runtime on both and sign from inside out.
bun run tauri build "$@" --bundles app --no-sign
identity="${APPLE_SIGNING_IDENTITY:--}"
set -- --force --sign "$identity" --options runtime
if [ "$identity" != "-" ]; then set -- "$@" --timestamp; fi
sign() {
  if [ "$identity" = "-" ] || [ -z "${ORE_SIGNING_KEYCHAIN:-}" ]; then codesign "$@"; return; fi
  # A keychain that locks during the build would hold a background job on a question nobody sees.
  perl -e 'alarm 120; exec @ARGV' codesign --keychain "$ORE_SIGNING_KEYCHAIN" "$@"
}
sign "$@" --entitlements src-tauri/ore-cli.entitlements.plist "$bundle/Contents/MacOS/ore-cli"
sign "$@" "$bundle"
codesign --verify --deep --strict "$bundle"
# Verify the installed layout and runtime permissions, including the CLI's Mac file policy.
bun scripts/check-bundle.ts "$bundle"
