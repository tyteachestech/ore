#!/bin/sh
set -eu

app="/Applications/Ore.app"
bundle="${CARGO_TARGET_DIR:-$HOME/Library/Caches/ore/target}/release/bundle/macos/Ore.app"
# Match the ad hoc signing used by PR builds unless the developer provided an identity.
APPLE_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:--}" bun run tauri build --config src-tauri/tauri.release.json --bundles app
codesign --verify --deep --strict "$bundle"
if [ -e "$app" ]; then trash "$app"; fi
ditto "$bundle" "$app"
